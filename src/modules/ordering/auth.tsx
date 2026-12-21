"use client";
import { useEffect,useState } from "react";
import { Sheet } from "./ui";
import { request,event } from "./model";
export function SignIn({onDone,onClose}:{onDone:()=>void;onClose:()=>void}){
 const [phone,setPhone]=useState(""),[otp,setOtp]=useState(""),[sent,setSent]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[seconds,setSeconds]=useState(0);
 useEffect(()=>{if(seconds<=0)return;const timer=setTimeout(()=>setSeconds(seconds-1),1000);return()=>clearTimeout(timer);},[seconds]);
 async function send(){setBusy(true);setError("");try{await request("/api/auth/otp",{phone});setSent(true);setSeconds(60);}catch(e){setError(e instanceof Error?e.message:"Please try again.");}finally{setBusy(false);}}
 async function verify(){setBusy(true);setError("");try{await request("/api/auth/verify",{otp});event("login");onDone();}catch{setError("That code could not be verified. Check the SMS, or request a new code when it expires.");}finally{setBusy(false);}}
 return <Sheet title={sent?"Enter your code":"Your mobile number"} onClose={onClose}><p className="muted">{sent?`Sent to +91 ${phone}. Your code expires in 60 seconds.`:"Your CooQu orders come back with the same mobile number."}</p><form onSubmit={e=>{e.preventDefault();void(sent?verify():send());}}>{sent?<label className="field">Code from your SMS<input autoFocus inputMode="numeric" autoComplete="one-time-code" value={otp} maxLength={6} onChange={e=>setOtp(e.target.value.replace(/\D/g,""))}/></label>:<label className="field">Mobile number<input autoFocus type="tel" inputMode="numeric" autoComplete="tel-national" value={phone} maxLength={10} onChange={e=>setPhone(e.target.value.replace(/\D/g,""))}/></label>}{error&&<p className="error" role="alert">{error}</p>}<button disabled={busy||(sent?otp.length<4:phone.length!==10)} className="btn">{busy?"Checking…":sent?"Continue":"Send code"}</button></form>{sent&&<><button className="text-button" disabled={seconds>0||busy} onClick={()=>void send()}>{seconds>0?`Resend in ${seconds}s`:"Send a new code"}</button><button className="text-button" onClick={()=>{setSent(false);setOtp("");}}>Change number</button></>}</Sheet>;
}
