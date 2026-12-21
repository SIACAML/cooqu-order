import "server-only";
import { createCipheriv, createDecipheriv, randomBytes, createHash } from "node:crypto";
import { cookies } from "next/headers";
import { NextRequest,NextResponse } from "next/server";
export class PublicError extends Error { constructor(message:string,public status=400){super(message);} }
export type Session={id:number;name:string;token:string;expires:number};
const cookieName=process.env.NODE_ENV==="production"?"__Host-cooqu-session":"cooqu-session";
function key(){const value=Buffer.from(process.env.COOQU_SESSION_KEY||"","base64");if(value.length!==32)throw new PublicError("Sign-in is temporarily unavailable.",503);return value;}
export function seal(value:unknown){const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key(),iv);const encrypted=Buffer.concat([cipher.update(JSON.stringify(value),"utf8"),cipher.final()]);return Buffer.concat([iv,cipher.getAuthTag(),encrypted]).toString("base64url");}
export function unseal<T>(value:string):T|null{try{const b=Buffer.from(value,"base64url"),decipher=createDecipheriv("aes-256-gcm",key(),b.subarray(0,12));decipher.setAuthTag(b.subarray(12,28));return JSON.parse(Buffer.concat([decipher.update(b.subarray(28)),decipher.final()]).toString("utf8")) as T;}catch{return null;}}
export const cookieOptions={httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax" as const,path:"/"};
export async function session(){const value=(await cookies()).get(cookieName)?.value,s=value?unseal<Session>(value):null;return s&&s.expires>Date.now()?s:null;}
export async function requireSession(){const s=await session();if(!s)throw new PublicError("Please sign in to continue.",401);return s;}
export async function setSession(value:Omit<Session,"expires">){(await cookies()).set(cookieName,seal({...value,expires:Date.now()+7*86400000}),{...cookieOptions,maxAge:7*86400});}
export async function clearSession(){(await cookies()).set(cookieName,"",{...cookieOptions,maxAge:0});}
export function sameOrigin(req:NextRequest){if(req.headers.get("origin")!==req.nextUrl.origin)throw new PublicError("Please reload the page and try again.",403);if(!req.headers.get("content-type")?.startsWith("application/json"))throw new PublicError("Invalid request.",415);}
export function enabled(){if(process.env.COOQU_ORDERING_ENABLED!=="true")throw new PublicError("Online ordering is taking a short break. Your cart is saved. Please contact us on WhatsApp.",503);}
export function allowUpstream(){const host=new URL(process.env.COOQU_API_URL||"https://app.cooqu.com.au/v1").hostname;if(!["localhost","127.0.0.1","[::1]"].includes(host)&&process.env.COOQU_ALLOW_LIVE_WRITES!=="true")throw new PublicError("Ordering is not enabled on this preview. Your cart is saved.",503);}
export function privateJson(data:unknown,status=200){return NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});}
export function failure(error:unknown){return error instanceof PublicError?privateJson({message:error.message},error.status):privateJson({message:"We could not finish that. Your cart is safe. Please try again."},502);}
export function opaque(value:string){return createHash("sha256").update(value).digest("hex");}
