import "server-only";
import { PublicError } from "./security";
/** Shared persistence is mandatory: process memory cannot prevent duplicate orders on Vercel. */
export async function command(...args:(string|number)[]):Promise<unknown>{
 const url=process.env.COOQU_REDIS_REST_URL,token=process.env.COOQU_REDIS_REST_TOKEN;
 if(!url||!token)throw new PublicError("Checkout is temporarily unavailable. Your cart is saved.",503);
 const response=await fetch(url,{method:"POST",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:JSON.stringify(args),cache:"no-store",signal:AbortSignal.timeout(8000)});
 const data=await response.json();if(!response.ok||data.error)throw new PublicError("Checkout is temporarily unavailable. Your cart is saved.",503);return data.result;
}
export async function read<T>(key:string):Promise<T|null>{const value=await command("GET",`cooqu:web:${key}`);return typeof value==="string"?JSON.parse(value) as T:null;}
export async function save(key:string,value:unknown,seconds=172800){await command("SET",`cooqu:web:${key}`,JSON.stringify(value),"EX",seconds);}
export async function claim(key:string,value:unknown,seconds=172800){return await command("SET",`cooqu:web:${key}`,JSON.stringify(value),"NX","EX",seconds)==="OK";}
export async function rate(key:string,seconds:number){if(!await claim(`rate:${key}`,true,seconds))throw new PublicError("Please wait a moment before trying again.",429);}
