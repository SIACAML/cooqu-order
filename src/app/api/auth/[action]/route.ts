import { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { privateCall,number,text } from "@/server/cooqu/private-api";
import { sameOrigin,enabled,session,setSession,clearSession,seal,unseal,cookieOptions,privateJson,failure,PublicError,opaque } from "@/server/cooqu/security";
import { rate,command } from "@/server/cooqu/durable";
const phoneSchema=z.string().regex(/^[6-9]\d{9}$/);
type Challenge={phone:string;expires:number;id:string;isNew?:boolean};
type Signup={ticket:string;expires:number};
const nameSchema=z.string().trim().min(2).max(30);
export async function GET(){const s=await session();return privateJson({user:s?{name:s.name}:null,orderingEnabled:process.env.COOQU_ORDERING_ENABLED==="true"});}
export async function POST(req:NextRequest,{params}:{params:Promise<{action:string}>}){
 try{
  sameOrigin(req);const {action}=await params;
  if(action==="logout"){await clearSession();return privateJson({ok:true});}
  enabled();const input=await req.json();
  if(action==="otp"){
   const phone=phoneSchema.parse(input.phone);await rate(`otp:${opaque(phone)}`,60);
   // The login reply contains the code itself: it never leaves this server.
   const login=await privateCall("user/login-otp",{"LoginOTPForm[phone]":phone,"LoginOTPForm[phone_code]":99,"LoginOTPForm[login_type]":"user"});
   let isNew=false;
   if(!login.ok){
    if(!/account yet/i.test(login.message))throw new PublicError("We could not send the code. Please try again.",502);
    // No account: the sign-up code (backend PR 1167). The account is made only after the code is right.
    const signup=await privateCall("user/web-signup-otp",{phone});
    if(!signup.ok)throw new PublicError(/contact support/i.test(signup.message)?"This number cannot be used here. Please message us on WhatsApp.":"We could not send the code. Please try again.",signup.message?409:502);
    isNew=true;
   }
   const life=isNew?300:60;
   (await cookies()).set("cooqu-challenge",seal({phone,expires:Date.now()+life*1000,id:randomUUID(),isNew} satisfies Challenge),{...cookieOptions,maxAge:life});
   return privateJson({sent:true,retryAfter:60,expiresIn:life});
  }
  if(action==="verify"){
   const challenge=(await cookies()).get("cooqu-challenge")?.value,c=challenge?unseal<Challenge>(challenge):null;
   if(!c||c.expires<Date.now())throw new PublicError("This code has expired. Request a new code.");
   const otp=z.string().regex(/^\d{4,6}$/).parse(input.otp);
   const attempts=Number(await command("INCR",`cooqu:web:attempt:${c.id}`));if(attempts===1)await command("EXPIRE",`cooqu:web:attempt:${c.id}`,Math.max(1,Math.ceil((c.expires-Date.now())/1000)));if(attempts>5)throw new PublicError("Too many attempts. Request a new code.",429);
   if(c.isNew){
    const checked=await privateCall("user/web-signup-verify",{phone:c.phone,otp});
    if(!checked.ok||!text(checked.data.ticket))throw new PublicError(/expired/i.test(checked.message)?"This code has expired. Request a new code.":"That code did not match. Please check the SMS.",401);
    const jar=await cookies();
    jar.set("cooqu-signup",seal({ticket:text(checked.data.ticket),expires:Date.now()+900000} satisfies Signup),{...cookieOptions,maxAge:900});
    jar.set("cooqu-challenge","",{...cookieOptions,maxAge:0});
    return privateJson({needName:true});
   }
   // privateCall, not privateApi: a refused code must read as a wrong code, not as a kitchen error.
   const login=await privateCall("user/login",{"LoginForm[phone_number]":c.phone,"LoginForm[otp]":otp,"LoginForm[is_type]":"phone","LoginForm[login_type]":"user","LoginForm[country_code]":99,"LoginForm[uuid]":c.id,"LoginForm[lat]":"","LoginForm[lng]":""}),data=login.data;
   if(!login.ok||!text(data.access_token)||!number(data.id))throw new PublicError(/expired/i.test(login.message)?"This code has expired. Request a new code.":"That code did not match. Please check the SMS.",401);
   await setSession({id:number(data.id),name:text(data.firstname),token:text(data.access_token)});
   (await cookies()).set("cooqu-challenge","",{...cookieOptions,maxAge:0});return privateJson({user:{name:text(data.firstname)}});
  }
  if(action==="name"){
   const raw=(await cookies()).get("cooqu-signup")?.value,signup=raw?unseal<Signup>(raw):null;
   if(!signup||signup.expires<Date.now())throw new PublicError("Please enter your number again.",401);
   const firstname=nameSchema.parse(input.firstname);
   const made=await privateCall("user/web-signup",{ticket:signup.ticket,firstname});
   if(!made.ok||!text(made.data.access_token)||!number(made.data.id))throw new PublicError(/verify your number/i.test(made.message)?"Please enter your number again.":"We could not create your account. Please try again.",made.message?409:502);
   await setSession({id:number(made.data.id),name:text(made.data.firstname)||firstname,token:text(made.data.access_token)});
   (await cookies()).set("cooqu-signup","",{...cookieOptions,maxAge:0});
   return privateJson({user:{name:text(made.data.firstname)||firstname}});
  }
  throw new PublicError("Not found",404);
 }catch(e){if(e instanceof z.ZodError)return privateJson({message:"Please check the details and try again."},400);return failure(e);}
}
