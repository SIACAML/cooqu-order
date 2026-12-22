"use client";
import { Check } from "lucide-react";

/** India day as YYYY-MM-DD, offset in days from today. */
export const istDay=(offset=0)=>new Date(Date.now()+offset*86400000).toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"});

/** "Today", "Tomorrow" or "Wed 24 Dec" for a YYYY-MM-DD India day. */
export function dayLabel(day:string,long=false){
 if(day===istDay())return "Today";if(day===istDay(1))return "Tomorrow";
 const d=new Date(`${day}T12:00:00+05:30`);
 return d.toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata",weekday:"short",day:"numeric",...(long?{month:"short"}:{})});
}

/** A row of days to tap, instead of the browser's calendar. */
export function DayStrip({value,onChange,from=0,days=14,label="Date"}:{value:string;onChange:(day:string)=>void;from?:number;days?:number;label?:string}){
 const list=Array.from({length:days},(_,i)=>istDay(from+i));
 return <div className="picker"><p className="picker-label">{label}</p><div className="day-strip" role="radiogroup" aria-label={label}>{list.map(day=>{const d=new Date(`${day}T12:00:00+05:30`),on=day===value,special=day===istDay()||day===istDay(1);
  return <button key={day} type="button" role="radio" aria-checked={on} className={on?"on":""} onClick={()=>onChange(day)}>
   <span className="dow">{special?dayLabel(day):d.toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata",weekday:"short"})}</span>
   <strong>{d.toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata",day:"numeric"})}</strong>
   <span className="mon">{d.toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata",month:"short"})}</span>
  </button>;})}</div></div>;
}

type Choice={value:string;label:string;disabled?:boolean};
/** Hour (0-23) of "12:30 PM" or "13:30". */
function hourOf(text:string){const m=/^(\d{1,2}):(\d{2})\s*([AaPp][Mm])?/.exec(text.trim());if(!m)return 12;let h=Number(m[1]);const ap=m[3]?.toLowerCase();if(ap==="pm"&&h<12)h+=12;if(ap==="am"&&h===12)h=0;return h;}

/** Times grouped into morning, afternoon and evening; the chosen one is filled and ticked. */
export function TimeGroups({choices,value,onChange,label="Time"}:{choices:Choice[];value:string;onChange:(value:string)=>void;label?:string}){
 const parts:[string,(h:number)=>boolean][]=[["Morning",h=>h<12],["Afternoon",h=>h>=12&&h<17],["Evening",h=>h>=17]];
 return <div className="picker"><p className="picker-label">{label}</p>{parts.map(([name,test])=>{const group=choices.filter(c=>test(hourOf(c.label)));if(!group.length)return null;
  return <div key={name} className="time-group"><p className="fine">{name}</p><div className="time-chips" role="radiogroup" aria-label={`${label}, ${name}`}>{group.map(c=>{const on=c.value===value;
   return <button key={c.value} type="button" role="radio" aria-checked={on} disabled={c.disabled} className={on?"on":""} onClick={()=>onChange(c.value)}>{on&&<Check size={15} strokeWidth={3}/>}{c.label}</button>;})}</div></div>;})}</div>;
}

/** "1:30 pm" from "13:30". */
export function clock(hhmm:string){const [h,m]=hhmm.split(":").map(Number);return `${(h%12)||12}:${String(m).padStart(2,"0")} ${h<12?"am":"pm"}`;}
