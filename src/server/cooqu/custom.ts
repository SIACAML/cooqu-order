import "server-only";
import { z } from "zod";
import { privateApi,privateCall,array,object,text,number,type Raw } from "./private-api";
import { PublicError,type Session } from "./security";
import { claim,read,save,command,rate } from "./durable";
import { pointSchema } from "./http";
import { photoOf,cleanText } from "./catalog";
import { ownedOrder,safeOrder,cookNote } from "./orders";
import type { Payment } from "./checkout";

/** Custom order ("tell cooks what you want, they send a price"), as the app does it. */
export const kinds=["Dish","Catering","Snack","Bakery","Sweet dish"] as const;
export const cuisines=["Indian","North Indian","South Indian","Punjabi","Gujarati Special","Chinese","Italian","Fast Food","Breakfast"] as const;
export const units=["plate","kg","pcs","dozen","gm","ltr","ml"] as const;
const diets={veg:1,nonveg:2,egg:3} as const;

export const requestSchema=z.object({
 key:z.string().uuid(),
 kind:z.enum(kinds),item:z.string().trim().min(2).max(80),details:z.string().trim().min(10).max(1000),
 cuisine:z.enum(cuisines),diet:z.enum(["veg","nonveg","egg"]),quantity:z.number().positive().max(10000),unit:z.enum(units),
 people:z.number().int().min(1).max(5000),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),time:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
 modes:z.array(z.enum(["delivery","pickup"])).min(1).max(2),budget:z.number().int().min(0).max(10000000).nullable(),
 area:pointSchema.extend({label:z.string().trim().min(2).max(500)}),flat:z.string().trim().max(160),landmark:z.string().trim().max(200),
});
export type RequestInput=z.infer<typeof requestSchema>;
const istStamp=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:false}).format(new Date());

export async function createRequest(input:RequestInput,s:Session){
 const when=new Date(`${input.date}T${input.time}:00+05:30`).getTime();
 if(!(when>Date.now()+2*3600000))throw new PublicError("Pick a time at least 2 hours from now, so cooks can reply and cook.");
 if(when>Date.now()+60*86400000)throw new PublicError("Pick a date in the next 60 days.");
 if(input.modes.includes("delivery")&&input.flat.length<2)throw new PublicError("Add your flat or house number for delivery.");
 const doneKey=`co-create:${s.id}:${input.key}`,done=await read<{id:number}>(doneKey);
 if(done)return done;
 if(!await claim(`co-create-lock:${s.id}:${input.key}`,true,60))throw new PublicError("Your request is being sent. Please wait.",409);
 try{
  await rate(`co-create:${s.id}`,10);
  const raw=await privateApi("order/form-custom-order-create",{
   "Order[created_at]":istStamp(),"Order[timezone]":"Asia/Kolkata",
   "CustomOrder[co_request_id]":kinds.indexOf(input.kind)+1,"CustomOrder[co_date]":input.date,"CustomOrder[co_time]":input.time,
   "CustomOrder[total_guest]":input.people,"CustomOrder[estimate_budget]":input.budget??"",
   "CoDeliveryAssign[order_available]":input.modes.join(","),
   "CoDetails[0][cuisine_id]":input.cuisine,"CoDetails[0][item_name]":input.item,"CoDetails[0][item_description]":input.details,
   "CoDetails[0][die_type]":diets[input.diet],"CoDetails[0][dish_qty]":`${input.quantity} ${input.unit}`,"CoDetails[0][cooking_instruction]":"","CoDetails[0][number_of_people]":input.people,
   "address[lat]":input.area.lat,"address[lng]":input.area.lng,"address[place_name]":input.area.label,
   "address[full_address]":[input.flat,input.area.label].filter(Boolean).join(", "),"address[landmark]":input.landmark,
  },s.token);
  const id=number(raw.id);if(!id)throw new PublicError("We could not send your request. Please try again.",502);
  await save(doneKey,{id},86400);
  return {id};
 }finally{await command("DEL",`cooqu:web:co-create-lock:${s.id}:${input.key}`);}
}

const round=(n:number)=>Math.round(n*100)/100;
function json(v:unknown):Raw{if(typeof v==="string"){try{return object(JSON.parse(v));}catch{return {};}}return object(v);}
/** Only what the customer needs: no cook phone, email, address or tokens. */
function safeOffer(o:Raw){
 const cook=object(array(o.gourmet_details)[0]),ls=object(o.loadshare),partner=text(o.delivery_partner).toLowerCase();
 const modes=array(o.custom_order_available).map(m=>text(m.name)).filter((m):m is "delivery"|"pickup"=>m==="delivery"||m==="pickup");
 const price=number(o.total),tax=number(o.tax);
 const delivery=partner==="loadshare"?number(ls.delivery_price)||number(o.delivery_price):number(o.delivery_price);
 const discount=partner==="loadshare"?number(ls.delivery_discount):partner==="self"?Math.min(delivery,number(json(o.delivery_discount).self)):0;
 return {id:number(o.id),
  cook:{name:cleanText(cook.gourmet_title)||cleanText(cook.firstname)||"Home cook",photo:photoOf(cook.images as Parameters<typeof photoOf>[0]),rating:number(cook.ratings)||null},
  price,tax,delivery,discount,totals:{pickup:round(price+tax),delivery:round(price+tax+delivery-discount)},modes,
  payLater:partner==="loadshare"&&array(o.payment_options).some(p=>p.id==="pay_at_delivery"),
  /** Quotes with other delivery partners are paid in the app only. */
  supported:partner==="loadshare"||partner==="self"||partner==="",
  note:cookNote(o.info_json),expiresAt:text(o.quote_exp_time),best:o.is_best_match===true};
}
export type Offer=ReturnType<typeof safeOffer>;

export async function requestView(id:number,s:Session){
 const raw=await ownedOrder(id,s);
 if(text(raw.type)!=="custom_order")throw new PublicError("Request not found.",404);
 // A new request waits for quotes as "payment"; staging (and order-data) can report it as "unpaid".
 const status=text(raw.order_status),waiting=["payment","unpaid"].includes(status);
 // No quote yet comes back as a refusal ("No cook offers yet"), not an empty list.
 let list:Raw={};
 if(waiting){const r=await privateCall("order/get-make-offer-list",{order_id:id,page:1},s.token,"GET");
  if(r.ok)list=r.data;else if(!/no cook offers/i.test(r.message)){console.warn(`[cooqu] order/get-make-offer-list refused: ${r.message.slice(0,200)}`);throw new PublicError("The kitchen could not confirm this request. Please refresh and try again.",409);}}
 const offers=array(list.rows).map(safeOffer).filter(o=>o.id>0&&o.price>0);
 const items=array(raw.order_details).map(d=>cleanText(d.item_name)||cleanText(d.dish_name)).filter(Boolean);
 return {id,status,waiting,closed:["cancel","reject","timeout","payment_fail"].includes(status),items,offers,canCancel:safeOrder(raw).canCancel};
}

/** Prices waiting across the customer's open requests, for the badge in the header (newest 10 requests). */
export async function quoteCount(s:Session){
 const raw=await privateApi("order/order-history",{page:1,timezone:"Asia/Kolkata",order_filter_type:"custom_order","OrderSearch[order_status]":"payment"},s.token,"GET");
 return array(raw.rows).filter(o=>number(o.user_id)===s.id).reduce((n,o)=>n+safeOrder(o).quotes,0);
}

export const acceptSchema=z.object({offerId:z.number().int().positive(),mode:z.enum(["delivery","pickup"]),payment:z.enum(["online","pay_at_delivery"])});
type Values={delivery_price:number;delivery_discount:number;tax:number};
type CoAttempt={offerId:number;mode:"delivery"|"pickup";state:"created"|"accepted"|"complete";payment?:Payment;values?:Values};
const lockKey=(s:Session,id:number)=>`co-lock:${s.id}:${id}`;

export async function acceptOffer(id:number,input:z.infer<typeof acceptSchema>,s:Session){
 const view=await requestView(id,s);
 if(!view.waiting)throw new PublicError("A cook already has this request.",409);
 const offer=view.offers.find(o=>o.id===input.offerId);
 if(!offer)throw new PublicError("This price is no longer available. Pick another one.",409);
 if(!offer.supported)throw new PublicError("This price can be accepted in the CooQu app.",409);
 if(!offer.modes.includes(input.mode))throw new PublicError(`This cook does not offer ${input.mode} for this price.`,409);
 if(input.payment==="pay_at_delivery"&&!(offer.payLater&&input.mode==="delivery"))throw new PublicError("Pay at delivery is only for LoadShare delivery.",409);
 if(!await claim(lockKey(s,id),true,120))throw new PublicError("Your choice is being confirmed. Please wait.",409);
 try{
  const checked=await privateCall("order/verify-offer",{offer_id:offer.id,delivery_type:input.mode,timezone:"Asia/Kolkata"},s.token,"GET");
  if(!checked.ok)throw new PublicError(/expired|no longer valid/i.test(checked.message)?"This price has expired. Pick another one, or wait for new prices.":/not available until/i.test(checked.message)?"This cook is away then. Pick another price.":"This price could not be confirmed. Please try again.",409);
  if(input.payment==="pay_at_delivery"){
   await privateApi("order/custom-order-status",{offer_id:offer.id,delivery_type:input.mode,payment_method:"pay_at_delivery",created_at:istStamp(),wallet:0},s.token);
   await save(`co:${s.id}:${id}`,{offerId:offer.id,mode:input.mode,state:"complete"} satisfies CoAttempt);
   return {done:true as const};
  }
  // Backend PR 1168: the server works out the amount and makes the Razorpay order.
  const r=await privateApi("order/create-offer-razorpay-order",{offer_id:offer.id,delivery_type:input.mode},s.token);
  const payment:Payment={key:text(r.razorpay_key_id),razorpayOrderId:text(r.razorpay_order_id),amount:number(r.amount),currency:text(r.currency)||"INR"};
  if(!payment.key||!/^order_[A-Za-z0-9]+$/.test(payment.razorpayOrderId)||payment.amount<=0)throw new PublicError("Payment could not start. Please try again.",502);
  await save(`co:${s.id}:${id}`,{offerId:offer.id,mode:input.mode,state:"created",payment,values:{delivery_price:number(r.delivery_price),delivery_discount:number(r.delivery_discount),tax:number(r.tax)}} satisfies CoAttempt);
  return {payment};
 }finally{await command("DEL",`cooqu:web:${lockKey(s,id)}`);}
}

export async function confirmOffer(id:number,receipt:{razorpay_order_id:string;razorpay_payment_id:string;razorpay_signature:string},s:Session){
 await ownedOrder(id,s);
 const key=`co:${s.id}:${id}`,saved=await read<CoAttempt>(key);
 if(!saved?.payment||!saved.values||saved.payment.razorpayOrderId!==receipt.razorpay_order_id)throw new PublicError("This payment does not match your request.",409);
 if(saved.state==="complete")return {ok:true};
 if(!await claim(lockKey(s,id),true,120))throw new PublicError("Payment is being checked. Please wait.",409);
 try{
  if(saved.state==="created"){
   const accepted=await privateCall("order/custom-order-status",{offer_id:saved.offerId,delivery_type:saved.mode,payment_method:"online",created_at:istStamp(),wallet:0,...saved.values,...receipt},s.token);
   // A lost reply: the backend may have accepted it already. The order then left "payment" (reported as "unpaid" on some servers).
   if(!accepted.ok&&["payment","unpaid"].includes(text((await ownedOrder(id,s)).order_status)))throw new PublicError("Your payment could not be confirmed yet. If money left your account, message us on WhatsApp.",409);
   await save(key,{...saved,state:"accepted"} satisfies CoAttempt);
  }
  await privateApi("order/after-purchase",{order_id:id,...receipt},s.token);
  await save(key,{...saved,state:"complete"} satisfies CoAttempt);
  return {ok:true};
 }finally{await command("DEL",`cooqu:web:${lockKey(s,id)}`);}
}
