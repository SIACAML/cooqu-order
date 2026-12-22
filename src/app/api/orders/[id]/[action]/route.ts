import { NextRequest } from "next/server";
import { z } from "zod";
import { sameOrigin,enabled,requireSession,privateJson,failure,PublicError } from "@/server/cooqu/security";
import { privateApi,privateCall,number } from "@/server/cooqu/private-api";
import { ownedOrder,safeOrder,confirm,startLaterPayment } from "@/server/cooqu/orders";
import { getCook } from "@/server/cooqu/catalog";
import { pointSchema } from "@/server/cooqu/http";
export async function POST(req:NextRequest,{params}:{params:Promise<{id:string;action:string}>}){try{
 sameOrigin(req);const {id:rawId,action}=await params,id=z.coerce.number().int().positive().parse(rawId),s=await requireSession(),body=await req.json();
 const raw=await ownedOrder(id,s),order=safeOrder(raw);
 if(action==="confirm")return privateJson(await confirm(id,z.object({razorpay_order_id:z.string().regex(/^order_[A-Za-z0-9]+$/),razorpay_payment_id:z.string().regex(/^pay_[A-Za-z0-9]+$/),razorpay_signature:z.string().regex(/^[a-f0-9]{64}$/)}).parse(body),s));
 if(action==="pay")return privateJson(await startLaterPayment(id,s));
 if(action==="cancel"){
  if(!order.canCancel)throw new PublicError(order.terminal?"This order is already closed.":"The kitchen has already started. Please contact support.",409);
  const reason=z.string().trim().min(3).max(300).parse(body.reason);
  const done=await privateCall("order/order-cancellation",{"OrderCancellation[order_id]":id,"OrderCancellation[reason]":reason},s.token);
  // The backend cancels only after refunding; when that refund fails (e.g. already refunded by hand) the order stays open.
  if(!done.ok)throw new PublicError(/could not refund/i.test(done.message)?`We could not cancel this order because its refund did not go through. Please message support with order #${id}.`:"We could not cancel this order. Please refresh and try again.",409);
  return privateJson({ok:true});
 }
 if(action==="review"){
  if(order.status!=="done")throw new PublicError("You can review a meal after it is delivered.");
  const review=z.object({rating:z.number().int().min(1).max(5),description:z.string().max(1000)}).parse(body);
  await privateApi("review-rating/review-create",{"reviewdata[0][ReviewRating][order_id]":id,"reviewdata[0][ReviewRating][pre_define_id]":number(raw.gourmet_id),"reviewdata[0][ReviewRating][review_type]":"review_gourmet","reviewdata[0][ReviewRating][rating]":review.rating,"reviewdata[0][ReviewRating][description]":review.description},s.token);return privateJson({ok:true});
 }
 if(action==="repeat"){
  enabled();const point=pointSchema.parse(body),cook=await getCook(order.cookId,point.lat,point.lng);if(cook.distanceKm===null||cook.distanceKm>10)throw new PublicError("This kitchen cannot reach your area.");
  const menu=cook.menu.flatMap(m=>m.dishes),lines=order.lines.flatMap(l=>{const dish=menu.find(d=>d.id===l.id);return dish?[{dish,quantity:Math.min(25,Math.max(1,l.quantity)),cook:{id:cook.id,name:cook.name,isOpen:cook.isOpen,selfDelivery:cook.selfDelivery??true}}]:[];});
  return privateJson({lines,unavailable:order.lines.filter(l=>!menu.some(d=>d.id===l.id)).map(l=>l.name)});
 }
 throw new PublicError("Not found",404);
}catch(e){if(e instanceof z.ZodError)return privateJson({message:"Please check the details and try again."},400);return failure(e);}}
