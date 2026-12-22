import "server-only";
import { createClient } from "redis";
import { PublicError } from "./security";
/** Shared persistence is mandatory: process memory cannot prevent duplicate orders on Vercel. */
const unavailable=()=>new PublicError("Checkout is temporarily unavailable. Your cart is saved.",503);
type Client=ReturnType<typeof createClient>;
const shared=globalThis as typeof globalThis&{cooquRedis?:Promise<Client>};
/** COOQU_REDIS_URL (redis:// or rediss://, e.g. Redis Cloud): one connection per server instance, reused. */
function tcp(url:string){
 shared.cooquRedis??=(async()=>{const client=createClient({url,socket:{connectTimeout:5000,reconnectStrategy:tries=>tries>3?false:200*tries}});client.on("error",()=>{});await client.connect();return client;})().catch(e=>{shared.cooquRedis=undefined;throw e;});
 return shared.cooquRedis;
}
export async function command(...args:(string|number)[]):Promise<unknown>{
 const tcpUrl=process.env.COOQU_REDIS_URL;
 if(tcpUrl){
  try{const client=await tcp(tcpUrl);return await Promise.race([client.sendCommand(args.map(String)),new Promise((_,reject)=>setTimeout(()=>reject(Error("timeout")),8000))]);}
  catch{shared.cooquRedis=undefined;throw unavailable();}
 }
 // Otherwise an Upstash-style REST endpoint.
 const url=process.env.COOQU_REDIS_REST_URL,token=process.env.COOQU_REDIS_REST_TOKEN;
 if(!url||!token)throw unavailable();
 const response=await fetch(url,{method:"POST",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:JSON.stringify(args),cache:"no-store",signal:AbortSignal.timeout(8000)});
 const data=await response.json();if(!response.ok||data.error)throw unavailable();return data.result;
}
export async function read<T>(key:string):Promise<T|null>{const value=await command("GET",`cooqu:web:${key}`);return typeof value==="string"?JSON.parse(value) as T:null;}
export async function save(key:string,value:unknown,seconds=172800){await command("SET",`cooqu:web:${key}`,JSON.stringify(value),"EX",seconds);}
export async function claim(key:string,value:unknown,seconds=172800){return await command("SET",`cooqu:web:${key}`,JSON.stringify(value),"NX","EX",seconds)==="OK";}
export async function rate(key:string,seconds:number){if(!await claim(`rate:${key}`,true,seconds))throw new PublicError("Please wait a moment before trying again.",429);}
