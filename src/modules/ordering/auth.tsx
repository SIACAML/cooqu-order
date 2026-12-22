"use client";
import { useEffect,useState } from "react";
import { Sheet } from "./ui";
import { request,event } from "./model";
type Step="phone"|"code"|"name";
const titles:Record<Step,string>={phone:"Your mobile number",code:"Enter the code",name:"What's your name?"};
/** Mobile number, SMS code and, for a new customer only, a name. Nothing else is asked. */
export function SignIn({onDone,onClose}:{onDone:()=>void;onClose:()=>void}){
 const [step,setStep]=useState<Step>("phone"),[phone,setPhone]=useState(""),[otp,setOtp]=useState(""),[name,setName]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[seconds,setSeconds]=useState(0),[life,setLife]=useState(60);
 useEffect(()=>{if(seconds<=0)return;const timer=setTimeout(()=>setSeconds(seconds-1),1000);return()=>clearTimeout(timer);},[seconds]);
 async function run(job:()=>Promise<void>){if(busy)return;setBusy(true);setError("");try{await job();}catch(e){setError(e instanceof Error?e.message:"Please try again.");}finally{setBusy(false);}}
 const send=()=>run(async()=>{const r=await request<{expiresIn:number}>("/api/auth/otp",{phone});setLife(Math.round(r.expiresIn/60)||1);setOtp("");setStep("code");setSeconds(60);});
 const verify=()=>run(async()=>{const r=await request<{needName?:boolean}>("/api/auth/verify",{otp});if(r.needName){setStep("name");return;}event("login");onDone();});
 const finish=()=>run(async()=>{await request("/api/auth/name",{firstname:name});event("login");onDone();});
 const ready=step==="phone"?phone.length===10:step==="code"?otp.length===6:name.trim().length>=2;
 const note=step==="phone"?"Used CooQu before? Your orders come back with the same number.":step==="code"?`Sent to +91 ${phone.slice(0,5)} ${phone.slice(5)}. The code works for ${life} minute${life>1?"s":""}.`:"So the cook knows who they're cooking for.";
 return <Sheet title={titles[step]} onClose={onClose}><p className="muted">{note}</p><form onSubmit={e=>{e.preventDefault();if(ready)void(step==="phone"?send():step==="code"?verify():finish());}}>
  {step==="phone"&&<label className="field">Mobile number<span className="phone-field"><span className="cc" aria-hidden="true">+91</span><input autoFocus type="tel" inputMode="numeric" autoComplete="tel-national" value={phone} maxLength={10} placeholder="98450 12345" onChange={e=>setPhone(e.target.value.replace(/\D/g,""))}/></span></label>}
  {step==="code"&&<label className="field">Code from your SMS<input autoFocus inputMode="numeric" autoComplete="one-time-code" value={otp} maxLength={6} onChange={e=>setOtp(e.target.value.replace(/\D/g,""))}/></label>}
  {step==="name"&&<label className="field">Name<input autoFocus autoComplete="given-name" value={name} maxLength={30} placeholder="Priya" onChange={e=>setName(e.target.value)}/></label>}
  {error&&<p className="error" role="alert">{error}</p>}
  <button disabled={busy||!ready} className="btn">{busy?"Checking…":step==="phone"?"Send code":"Continue"}</button></form>
  {step==="code"&&<><button className="text-button" disabled={seconds>0||busy} onClick={()=>void send()}>{seconds>0?`New code in ${seconds} s`:"Send a new code"}</button><button className="text-button" onClick={()=>{setStep("phone");setOtp("");setError("");}}>Change number</button></>}</Sheet>;
}
