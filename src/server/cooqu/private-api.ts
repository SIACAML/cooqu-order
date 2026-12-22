import "server-only";
import { PublicError,allowUpstream } from "./security";
export type Raw=Record<string,unknown>;
export const object=(v:unknown):Raw=>v&&typeof v==="object"&&!Array.isArray(v)?v as Raw:{};
export const array=(v:unknown):Raw[]=>Array.isArray(v)?v.map(object):[];
export const text=(v:unknown)=>typeof v==="string"?v:"";
export const number=(v:unknown)=>{const n=Number(String(v??0).replaceAll(",",""));return Number.isFinite(n)?n:0;};
/** Calls the API and reports the outcome. The message is for the server's own decisions; never show it to the browser. */
export async function privateCall(path:string,params:Record<string,string|number>,token?:string,method:"GET"|"POST"="POST"):Promise<{ok:boolean;data:Raw;message:string}>{
 allowUpstream();
 const body=new URLSearchParams(Object.entries(params).map(([k,v])=>[k,String(v)])),base=process.env.COOQU_API_URL||"https://app.cooqu.com.au/v1";
 const response=await fetch(`${base}/${path}${method==="GET"?`?${body}`:""}`,{method,headers:{...(token?{Authorization:`Bearer ${token}`} : {}),...(method==="POST"?{"Content-Type":"application/x-www-form-urlencoded"}:{})},body:method==="POST"?body:undefined,cache:"no-store",signal:AbortSignal.timeout(20000)});
 const result=await response.json().catch(()=>null);
 return {ok:response.ok&&result?.success===true,data:object(result?.data),message:text(result?.message)};
}
/** Known backend refusals mapped to our own fixed wording; anything else stays generic (upstream text never reaches the browser). */
const reasons:[RegExp,string][]=[
 [/kitchen is currently closed/i,"The kitchen is closed right now. Choose \"Schedule a meal\" to order for later."],
 [/not available to take any new orders/i,"This kitchen is not taking new orders right now. Please try another kitchen."],
 [/distance is more than 10 ?km|same area to order/i,"This kitchen cannot deliver to your address. Please choose a kitchen nearer to you."],
 // The dish exists but is not served at this hour (its own times, per delivery or pickup): a later slot works.
 [/not available at this time/i,"A dish in your cart is not served at this hour. Choose \"Schedule a meal\" to order it for a later time."],
 [/is not available on/i,"A dish in your cart is not offered for this option. Try switching between delivery and pickup."],
 [/currently unavailable|dish meal is not available|item are not found/i,"A dish in your cart is no longer on the menu. Please remove it and try another dish."],
 [/location was not found/i,"We could not save your address. Please choose your location again."],
 [/no cart found|cart is empty|cart parameter is empty/i,"Your cart has changed. Please refresh the page and try again."],
];
export function customerReason(message:string){return reasons.find(([pattern])=>pattern.test(message))?.[1]??"The kitchen could not confirm this request. Please refresh and try again.";}
export async function privateApi(path:string,params:Record<string,string|number>,token?:string,method:"GET"|"POST"="POST"):Promise<Raw>{
 // Even authenticated GETs can change tracking, cart totals or verify-order state upstream.
 const result=await privateCall(path,params,token,method);
 // Server log only (endpoint and message, never data or tokens), so a refused step can be traced.
 if(!result.ok){console.warn(`[cooqu] ${path} refused: ${result.message.slice(0,200)}`);throw new PublicError(customerReason(result.message),409);}
 // Never propagate an upstream message or response to the browser.
 return result.data;
}
