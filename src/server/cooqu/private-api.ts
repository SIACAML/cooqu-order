import "server-only";
import { PublicError,allowUpstream } from "./security";
export type Raw=Record<string,unknown>;
export const object=(v:unknown):Raw=>v&&typeof v==="object"&&!Array.isArray(v)?v as Raw:{};
export const array=(v:unknown):Raw[]=>Array.isArray(v)?v.map(object):[];
export const text=(v:unknown)=>typeof v==="string"?v:"";
export const number=(v:unknown)=>{const n=Number(String(v??0).replaceAll(",",""));return Number.isFinite(n)?n:0;};
export async function privateApi(path:string,params:Record<string,string|number>,token?:string,method:"GET"|"POST"="POST"):Promise<Raw>{
 // Even authenticated GETs can change tracking, cart totals or verify-order state upstream.
 allowUpstream();
 const body=new URLSearchParams(Object.entries(params).map(([k,v])=>[k,String(v)])),base=process.env.COOQU_API_URL||"https://app.cooqu.com.au/v1";
 const response=await fetch(`${base}/${path}${method==="GET"?`?${body}`:""}`,{method,headers:{...(token?{Authorization:`Bearer ${token}`} : {}),...(method==="POST"?{"Content-Type":"application/x-www-form-urlencoded"}:{})},body:method==="POST"?body:undefined,cache:"no-store",signal:AbortSignal.timeout(20000)});
 const result=await response.json();
 if(!response.ok||!result.success)throw new PublicError("The kitchen could not confirm this request. Please refresh and try again.",409);
 // Never propagate an upstream message or response to the browser.
 return object(result.data);
}
