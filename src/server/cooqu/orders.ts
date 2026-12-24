import "server-only";
import { privateApi,privateCall,array,object,text,number,type Raw } from "./private-api";
import { PublicError,type Session } from "./security";
import { read,save,claim,command } from "./durable";
import { paymentFor,type Attempt } from "./checkout";
export const terminal=["done","cancel","reject","timeout","payment_fail","refund_apply","refund_success","return"];
const yes=(v:unknown)=>v===true||v===1||v==="1";
const safeText=(v:unknown)=>text(v).replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi,"").replace(/(?:\+?91[\s-]?)?\b[6-9]\d{4}[\s-]?\d{5}\b/g,"").trim();
export async function ownedOrder(id:number,s:Session){
 const r=await privateCall("order/order-data",{order_id:id},s.token,"GET");
 // An unknown number answers "Invalid ID": that is a missing order, not a kitchen problem.
 if(!r.ok){if(/invalid id|not found/i.test(r.message))throw new PublicError("Order not found.",404);console.warn(`[cooqu] order/order-data refused: ${r.message.slice(0,200)}`);throw new PublicError("The kitchen could not confirm this request. Please refresh and try again.",409);}
 const raw=r.data;if(number(raw.user_id)!==s.id)throw new PublicError("Order not found.",404);return raw;}
/** Same rules as the app: normal orders while "pending"; custom orders until the cook starts (app CustomOrderDetails);
 * with a delivery partner, not once the partner says no (rider picked it up). */
const customClosed=["timeout","done","accept","ready","status_refund_success","cancel","payment_fail","reject"];
function canCancel(raw:Raw){
 const status=text(raw.order_status),partner=text(raw.delivery_partner).toLowerCase();
 const details=partner==="loadshare"?object(raw.loadshare_details):object(raw[`${partner}_details`]);
 const partnerAllows=!partner||partner==="self"||(raw.is_cancel!==false&&details.can_cancel!==false);
 if(text(raw.type)==="custom_order")return raw.is_past!==true&&!customClosed.includes(status)&&partnerAllows;
 return status==="pending"&&partnerAllows;
}
/** The cook's message. The cook app saves it as the {note} entry in the offer's list of ingredients. */
export const cookNote=(info:unknown)=>safeText(array(info).map(i=>text(i.note)).find(n=>n.trim())).slice(0,1000);
/** Prices waiting for the customer on a custom request; 0 once a cook has it or its date is over. */
const openQuotes=(raw:Raw)=>text(raw.type)==="custom_order"&&["payment","unpaid"].includes(text(raw.order_status))&&raw.is_past!==true?number(raw.offers_received):0;
export function safeOrder(raw:Raw){
 const load=object(raw.loadshare_details),status=text(raw.order_status),closed=terminal.includes(status),paid=raw.payment_status==="paid";
 let trackUrl:string|null=null;try{const u=new URL(text(load.track_url));if(u.protocol==="https:")trackUrl=u.href;}catch{}
 const details=array(raw.order_details),cook=object(raw.gourmet_data);
 return {id:number(raw.id),cookId:number(raw.gourmet_id),cookName:safeText(cook.gourmet_title)||safeText(raw.gourmet_title)||"Your home kitchen",type:text(raw.type),status,terminal:closed,mode:text(raw.delivery_type),scheduled:raw.time_type==="schedule",
 /** Chosen slot of a scheduled order: day (YYYY-MM-DD) and "2:00 AM" times, India time. */
 slot:raw.time_type==="schedule"&&text(object(raw.schedule_data).start_date)?{day:text(object(raw.schedule_data).start_date),start:text(object(raw.schedule_data).start_time),end:text(object(raw.schedule_data).end_time)}:null,createdAt:text(raw.created_at),acceptBy:text(raw.accept_time),reason:safeText(raw.reason),total:number(raw.order_total),tax:number(raw.tax),delivery:number(raw.order_delivery_price),address:typeof raw.order_address==="string"?raw.order_address:text(object(raw.order_address).full_address),paymentMethod:text(raw.payment_method),paid,partner:text(raw.delivery_partner),canCancel:canCancel(raw),quotes:openQuotes(raw),cookNote:cookNote(object(raw.offer).instruction_json),
 lines:details.map(d=>({id:number(d.dish_id),name:safeText(d.dish_name)||safeText(d.item_name)||safeText(d.name),quantity:number(d.dish_qty)||number(d.item_qty),price:number(d.dish_price_total)||number(d.total_price)})),
 deliveryStatus:safeText(load.delivery_status_label),riderName:raw.delivery_partner==="loadshare"?safeText(load.de_name):"",riderPhone:raw.delivery_partner==="loadshare"&&!closed?text(load.de_phone).replace(/[^+\d]/g,""):"",trackUrl:!closed?trackUrl:null,
 showPayment:!closed&&raw.delivery_partner==="loadshare"&&yes(load.show_payment),payAmount:number(load.pay_amount),deliveryCode:!closed&&paid&&yes(load.show_otp)?text(load.otp):null,
 /** Reopens the same Razorpay order, which can be paid only once. */
 canFinishPayment:["payment","unpaid"].includes(status)&&text(raw.payment_method)==="online"&&text(raw.type)!=="custom_order",
 refundStatus:safeText(object(raw.refund_data).status)||safeText(object(raw.refund_data).refund_status)};
}
export type SafeOrder=ReturnType<typeof safeOrder>;
export async function confirm(id:number,receipt:{razorpay_order_id:string;razorpay_payment_id:string;razorpay_signature:string},s:Session){
 await ownedOrder(id,s);const saved=await read<Attempt>(`order:${s.id}:${id}`);
 if(!saved?.payment||saved.payment.razorpayOrderId!==receipt.razorpay_order_id)throw new PublicError("This payment does not match the order.",409);
 if(!await claim(`confirm-lock:${s.id}:${id}`,true,120))throw new PublicError("Payment is being checked. Please wait.",409);
 try{
  const verified=await read<boolean>(`verified:${s.id}:${id}`);
  if(!verified){await privateApi("order/after-purchase",{order_id:id,...receipt},s.token);await save(`verified:${s.id}:${id}`,true);}
  if(!await read(`notified:${s.id}:${id}`)){await privateApi("order/after-purchase-send-notifications",{order_id:id},s.token);await save(`notified:${s.id}:${id}`,true);}
  await save(`order:${s.id}:${id}`,{...saved,state:"complete"});
  const active=await read<Attempt>(`active:${s.id}`);if(active?.id===id)await command("DEL",`cooqu:web:active:${s.id}`);
  return {ok:true};
 }finally{await command("DEL",`cooqu:web:confirm-lock:${s.id}:${id}`);}
}
export async function startLaterPayment(id:number,s:Session){const order=safeOrder(await ownedOrder(id,s));if(order.canFinishPayment){const payment=await paymentFor(id,s);await save(`order:${s.id}:${id}`,{id,state:"created",payment,method:"online"} satisfies Attempt);return {payment};}if(!order.showPayment)throw new PublicError("Payment is not due for this order.",409);const payment=await paymentFor(id,s,true);await save(`order:${s.id}:${id}`,{id,state:"created",payment,method:"pay_at_delivery"} satisfies Attempt);return {payment};}
