import { NextRequest } from "next/server";
import { z } from "zod";
import { sameOrigin,enabled,requireSession,privateJson,failure } from "@/server/cooqu/security";
import { createRequest,requestSchema } from "@/server/cooqu/custom";
export async function POST(req:NextRequest){try{
 sameOrigin(req);enabled();const s=await requireSession();
 return privateJson(await createRequest(requestSchema.parse(await req.json()),s));
}catch(e){if(e instanceof z.ZodError)return privateJson({message:"Please check the details and try again."},400);return failure(e);}}
