import { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { privateApi,number,text } from "@/server/cooqu/private-api";
import { sameOrigin,enabled,session,setSession,clearSession,seal,unseal,cookieOptions,privateJson,failure,PublicError,opaque } from "@/server/cooqu/security";
import { rate,command } from "@/server/cooqu/durable";
const phoneSchema=z.string().regex(/^[6-9]\d{9}$/);
type Challenge={phone:string;expires:number;id:string};
export async function GET(){const s=await session();return privateJson({user:s?{name:s.name}:null,orderingEnabled:process.env.COOQU_ORDERING_ENABLED==="true"});}
export async function POST(req:NextRequest,{params}:{params:Promise<{action:string}>}){
 try{
  sameOrigin(req);const {action}=await params;
  if(action==="logout"){await clearSession();return privateJson({ok:true});}
  enabled();const input=await req.json();
  if(action==="otp"){
   const phone=phoneSchema.parse(input.phone);await rate(`otp:${opaque(phone)}`,60);
   await privateApi("user/login-otp",{"LoginOTPForm[phone]":phone,"LoginOTPForm[phone_code]":99,"LoginOTPForm[login_type]":"user"});
   (await cookies()).set("cooqu-challenge",seal({phone,expires:Date.now()+60000,id:randomUUID()}),{...cookieOptions,maxAge:60});
   return privateJson({sent:true,retryAfter:60});
  }
  if(action==="verify"){
   const challenge=(await cookies()).get("cooqu-challenge")?.value,c=challenge?unseal<Challenge>(challenge):null;
   if(!c||c.expires<Date.now())throw new PublicError("This code has expired. Request a new code.");
   const otp=z.string().regex(/^\d{4,6}$/).parse(input.otp);
   const attempts=Number(await command("INCR",`cooqu:web:attempt:${c.id}`));if(attempts===1)await command("EXPIRE",`cooqu:web:attempt:${c.id}`,120);if(attempts>5)throw new PublicError("Too many attempts. Request a new code.",429);
   const data=await privateApi("user/login",{"LoginForm[phone_number]":c.phone,"LoginForm[otp]":otp,"LoginForm[is_type]":"phone","LoginForm[login_type]":"user","LoginForm[country_code]":99,"LoginForm[uuid]":c.id,"LoginForm[lat]":"","LoginForm[lng]":""});
   if(!text(data.access_token)||!number(data.id))throw new PublicError("That code did not match. Please check the SMS.",401);
   await setSession({id:number(data.id),name:text(data.firstname),token:text(data.access_token)});
   (await cookies()).set("cooqu-challenge","",{...cookieOptions,maxAge:0});return privateJson({user:{name:text(data.firstname)}});
  }
  throw new PublicError("Not found",404);
 }catch(e){if(e instanceof z.ZodError)return privateJson({message:"Please check the details and try again."},400);return failure(e);}
}
