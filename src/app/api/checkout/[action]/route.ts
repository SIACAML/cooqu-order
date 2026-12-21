import { NextRequest } from "next/server";
import { z } from "zod";
import { sameOrigin,enabled,requireSession,privateJson,failure,PublicError } from "@/server/cooqu/security";
import { checkoutSchema,quote,place } from "@/server/cooqu/checkout";
export async function POST(req:NextRequest,{params}:{params:Promise<{action:string}>}){try{sameOrigin(req);enabled();const s=await requireSession(),body=await req.json(),{action}=await params;if(action==="quote")return privateJson(await quote(checkoutSchema.parse(body),s));if(action==="place")return privateJson(await place(z.string().regex(/^[a-f0-9]{64}$/).parse(body.fingerprint),s));throw new PublicError("Not found",404);}catch(e){if(e instanceof z.ZodError)return privateJson({message:"Please check your address, dishes and time."},400);return failure(e);}}
