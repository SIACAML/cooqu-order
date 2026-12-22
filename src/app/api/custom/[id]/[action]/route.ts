import { NextRequest } from "next/server";
import { z } from "zod";
import { sameOrigin,enabled,requireSession,privateJson,failure,PublicError } from "@/server/cooqu/security";
import { acceptOffer,acceptSchema,confirmOffer } from "@/server/cooqu/custom";
export async function POST(req:NextRequest,{params}:{params:Promise<{id:string;action:string}>}){try{
 sameOrigin(req);const {id:rawId,action}=await params,id=z.coerce.number().int().positive().parse(rawId),s=await requireSession(),body=await req.json();
 if(action==="accept"){enabled();return privateJson(await acceptOffer(id,acceptSchema.parse(body),s));}
 if(action==="confirm")return privateJson(await confirmOffer(id,z.object({razorpay_order_id:z.string().regex(/^order_[A-Za-z0-9]+$/),razorpay_payment_id:z.string().regex(/^pay_[A-Za-z0-9]+$/),razorpay_signature:z.string().regex(/^[a-f0-9]{64}$/)}).parse(body),s));
 throw new PublicError("Not found",404);
}catch(e){if(e instanceof z.ZodError)return privateJson({message:"Please check the details and try again."},400);return failure(e);}}
