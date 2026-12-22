import "server-only";
import { z } from "zod";
import { getCook,getSlots } from "./catalog";
import { pointSchema } from "./http";
import { privateApi,privateCall,array,number,object,text,type Raw } from "./private-api";
import { PublicError,type Session,opaque } from "./security";
import { claim,read,save,command } from "./durable";
/** As the slot API sends it, e.g. "8:00 AM". The API also accepts this form back. */
const slotTime=z.string().regex(/^\d{1,2}:\d{2} (AM|PM)$/);
export const checkoutSchema=z.object({
 cookId:z.number().int().positive(),lines:z.array(z.object({id:z.number().int().positive(),quantity:z.number().int().min(1).max(25)})).min(1).max(40),
 area:pointSchema.extend({label:z.string().trim().min(5).max(500)}),flat:z.string().trim().max(160),landmark:z.string().trim().max(200),
 mode:z.enum(["delivery","pickup"]),payment:z.enum(["online","pay_at_delivery"]),note:z.string().max(500),
 schedule:z.object({date:z.iso.date(),start:slotTime,end:slotTime}).nullable(),
 // The unpaid order this one replaces: the customer closed its payment, then changed the order.
 replaces:z.number().int().positive().optional(),
});
export type CheckoutInput=z.infer<typeof checkoutSchema>;
export type Bill={food:number;tax:number;delivery:number;discount:number;rounding:number;total:number;canPayLater:boolean;cartId:number;partner:string};
type Quote={input:CheckoutInput;bill:Bill;fingerprint:string;expires:number};
export type Payment={key:string;razorpayOrderId:string;amount:number;currency:string};
export type Attempt={state:"placing"|"created"|"complete"|"uncertain";id?:number;payment?:Payment;method?:string;at?:number};
export const istNow=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:false}).format(new Date()).replace(",","");
const cartParams=(input:CheckoutInput)=>({type:"dish",is_page:"detail",wallet:0,customer_lat:input.area.lat,customer_lng:input.area.lng,payment_method:input.payment});
export function billOf(raw:Raw):Bill{
 const calc=object(raw.calculation),items=array(raw.items);
 if(!items.length||!Number.isFinite(Number(String(calc.total_pay).replaceAll(",",""))))throw new PublicError("Your cart needs to be refreshed.",409);
 return {food:number(calc.total_dish),tax:number(calc.tax),delivery:number(calc.delivery_price),discount:number(calc.delivery_discount),// rounded_price is the full total with tax, not a difference; the app does not show it.
 rounding:Math.round((number(calc.total_pay)-(number(calc.total_dish)+number(calc.tax)+number(calc.delivery_price)-number(calc.delivery_discount)))*100)/100,total:number(calc.total_pay),canPayLater:calc.delivery_partner==="loadshare"&&array(calc.payment_type).some(type=>type.id==="pay_at_delivery"),cartId:number(items[0].cart_id),partner:text(calc.delivery_partner)};
}
async function validate(input:CheckoutInput){
 if(input.mode==="delivery"&&!input.flat)throw new PublicError("Add your flat or house number.");
 if(new Set(input.lines.map(l=>l.id)).size!==input.lines.length)throw new PublicError("Please refresh your cart.");
 const cook=await getCook(input.cookId,input.area.lat,input.area.lng),menu=cook.menu.flatMap(s=>s.dishes);
 if(cook.distanceKm===null||cook.distanceKm>10)throw new PublicError("This kitchen cannot reach your area.");
 if(!cook.isOpen&&!input.schedule)throw new PublicError("The kitchen is closed. Choose an available scheduled slot.");
 for(const line of input.lines){const dish=menu.find(d=>d.id===line.id);if(!dish||!dish.modes.includes(input.mode))throw new PublicError("A dish is no longer available with this delivery method. Please refresh your cart.");}
 if(input.payment==="pay_at_delivery"&&input.mode!=="delivery")throw new PublicError("Pay at delivery is available only with LoadShare delivery.");
}
async function schedule(input:CheckoutInput,cartId:number,s:Session){
 if(!input.schedule)return;
 const chosen=input.schedule,today=istNow().slice(0,10);
 if(chosen.date<today||chosen.date>new Date(Date.now()+30*86400000).toISOString().slice(0,10))throw new PublicError("Please choose a date within the next 30 days.");
 const day=new Date(`${chosen.date}T12:00:00+05:30`).toLocaleDateString("en-US",{timeZone:"Asia/Kolkata",weekday:"long"}).toLowerCase();
 let dayId=0;
 for(const line of input.lines){const available=await getSlots(line.id,input.mode,day,chosen.date===today);if(!available?.slots.some(slot=>slot.start===chosen.start&&slot.end===chosen.end))throw new PublicError("This slot is not available for every dish. Choose another slot.");dayId=available.dayId;}
 await privateApi("dish/get-dish-time",{gourmet_id:input.cookId,day_id:dayId,today:chosen.date===today?1:0,tomorrow:chosen.date===new Date(Date.now()+86400000).toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"})?2:0,user_timezone:"Asia/Kolkata",is_exp_type:"false",cart_id:cartId},s.token,"GET");
 await privateApi("dish/check-time",{dish_ids:input.lines.map(l=>l.id).join(","),start_time:chosen.start,end_time:chosen.end,day_id:dayId,type:input.mode},s.token,"GET");
 // Legacy endpoint applies each schedule row to every dish. Different quantities need its item_id extension.
 const varied=new Set(input.lines.map(l=>l.quantity)).size>1;
 if(varied&&process.env.COOQU_SCHEDULE_ITEM_IDS_ENABLED!=="true")throw new PublicError("For this scheduled order, please use the same quantity for each dish.");
 const rows=varied?input.lines:[input.lines[0]],body:Record<string,string|number>={cart_id:cartId};
 rows.forEach((line,i)=>{for(const [key,value] of Object.entries({item_qty:line.quantity,created_at:chosen.date,start_time:chosen.start,end_time:chosen.end,type:"schedule",...(varied?{item_id:line.id}:{})}))body[`CartDetails[${i}][${key}]`]=value;});
 await privateApi("dish/add-item-cart",body,s.token);
}
const HOLD_MS=15*60000;
/**
 * One unfinished order at a time, so a retry cannot create a second one. The hold ends once the
 * order has moved on, or after 15 minutes: a closed payment must not stop the customer for days.
 */
async function releaseFinished(s:Session,replaces?:number){
 const active=await read<Attempt>(`active:${s.id}`);if(!active)return;
 let free=Date.now()-(active.at??0)>HOLD_MS;
 if(!free&&active.id){const raw=await privateApi("order/order-data",{order_id:active.id},s.token,"GET"),status=text(raw.order_status),own=number(raw.user_id)===s.id,open=["payment","unpaid"].includes(status);
  // Free once the order moved on, or when the customer replaces this still-unpaid order with a changed one.
  free=own&&(!open||replaces===active.id);}
 if(!free)throw new PublicError("Your last order is not finished. Open Orders to finish its payment, or try again in 15 minutes.",409);
 await command("DEL",`cooqu:web:active:${s.id}`);
}
export async function quote(input:CheckoutInput,s:Session){
 await validate(input);
 if(!await claim(`cart-lock:${s.id}`,true,90))throw new PublicError("Your cart is being updated. Please wait.",409);
 try{
  await releaseFinished(s,input.replaces);
  // An empty cart answers "Cart not found": nothing to clear, so that is fine.
  const cleared=await privateCall("dish/remove-full-cart",{},s.token,"GET");
  if(!cleared.ok&&!/cart not found/i.test(cleared.message)){console.warn(`[cooqu] dish/remove-full-cart refused: ${cleared.message.slice(0,200)}`);throw new PublicError("The kitchen could not confirm this request. Please refresh and try again.",409);}
  for(const line of input.lines)await privateApi("dish/add-to-cart",{item_id:line.id,item_qty:line.quantity,delivery_type:input.mode,customer_lat:input.area.lat,customer_lng:input.area.lng,payment_method:input.payment},s.token);
  const raw=await privateApi("dish/cart-list",cartParams(input),s.token,"GET"),bill=billOf(raw);
  if(input.payment==="pay_at_delivery"&&!bill.canPayLater)throw new PublicError("Pay at delivery is not available for this order. Choose pay now.");
  await schedule(input,bill.cartId,s);
  const fingerprint=opaque(JSON.stringify(input));await save(`quote:${s.id}`,{input,bill,fingerprint,expires:Date.now()+120000} satisfies Quote,300);
  return {bill,fingerprint};
 }finally{await command("DEL",`cooqu:web:cart-lock:${s.id}`);}
}
export async function paymentFor(id:number,s:Session,later=false):Promise<Payment>{
 const raw=await privateApi(later?"order/loadshare-pay":"order/create-razorpay-order",{order_id:id},s.token);
 if(raw.already_paid)throw new PublicError("This order is already paid. Refresh the order page.",409);
 const value={key:text(raw.razorpay_key_id),razorpayOrderId:text(raw.razorpay_order_id),amount:number(raw.amount),currency:text(raw.currency)};
 if(!/^rzp_(test|live)_/.test(value.key)||!value.razorpayOrderId||value.amount<=0||value.currency!=="INR")throw new PublicError("Payment could not be started. Check the order page before trying again.",502);
 return value;
}
export async function place(fingerprint:string,s:Session):Promise<Attempt>{
 const prior=await read<Attempt>(`active:${s.id}`);if(prior)return prior;
 const q=await read<Quote>(`quote:${s.id}`);
 if(!q||q.expires<Date.now()||q.fingerprint!==fingerprint)throw new PublicError("The bill has changed or expired. Review the total again.",409);
 if(!await claim(`active:${s.id}`,{state:"placing",at:Date.now()} satisfies Attempt))return (await read<Attempt>(`active:${s.id}`))!;
 let created:number|undefined,submitted=false;const at=Date.now();
 try{
  const input=q.input;await validate(input);
  const latest=billOf(await privateApi("dish/cart-list",cartParams(input),s.token,"GET"));
  if(latest.total!==q.bill.total||latest.cartId!==q.bill.cartId||latest.partner!==q.bill.partner)throw new PublicError("The bill has changed. Please review your cart.",409);
  if(input.mode==="delivery")await privateApi("general/location-create",{lat:input.area.lat,lng:input.area.lng,additional_data:JSON.stringify({full_address:[input.flat,input.area.label,input.landmark].filter(Boolean).join(", "),floor:input.flat,landmark:input.landmark})},s.token);
  await privateApi("order/verify-order",{cart_id:latest.cartId,item_id:"false",timezone:"Asia/Kolkata",wallet:0,customer_lat:input.area.lat,customer_lng:input.area.lng,payment_method:input.payment},s.token,"GET");
  const fields:Record<string,string|number>={payment_type:input.payment==="online"?"card":"cod",payment_method:input.payment,order_type:"normal",delivery_type:input.mode,time_type:input.schedule?"schedule":"standard",instruction_note:input.note,customer_lat:input.area.lat,customer_lng:input.area.lng,delivery_partner:latest.partner,delivery_discount:latest.discount,wallet:0,razorpay_order_id:"",razorpay_payment_id:"",razorpay_signature:"",created_at:istNow(),timezone:"Asia/Kolkata",...(input.schedule?{start_date:input.schedule.date,end_date:input.schedule.date}:{})};
  submitted=true;
  const raw=await privateApi(input.payment==="online"?"payment/purchase-product":"order/cod-order",fields,s.token);created=number(raw.id);
  if(!created)throw new Error("Missing order id");
  const result:Attempt={state:"created",id:created,method:input.payment,at};await save(`active:${s.id}`,result);await save(`order:${s.id}:${created}`,result);
  if(input.payment==="online")result.payment=await paymentFor(created,s);else result.state="complete";
  await save(`active:${s.id}`,result);await save(`order:${s.id}:${created}`,result);
  if(result.state==="complete")await command("DEL",`cooqu:web:active:${s.id}`);
  return result;
 }catch(error){
  // Nothing was sent to the kitchen yet: free the customer and show the real reason.
  if(!submitted){await command("DEL",`cooqu:web:active:${s.id}`);throw error;}
  const uncertain:Attempt={state:"uncertain",at,...(created?{id:created}:{})};await save(`active:${s.id}`,uncertain);return uncertain;}
}
