"use client";
import { useEffect, useState } from "react";
import { LocateFixed, MapPin, Search } from "lucide-react";
import { request, type Area } from "./model";
type Suggestion={id:string;label:string};
/** The cart's kitchen cannot reach the new spot: the customer chooses to empty the cart or keep the old spot. */
export class FarCart extends Error{constructor(public cook:string){super(`${cook} cannot deliver to this spot.`);}}
/** The exact spot, then a confirm step: distance to each cook depends on it. */
export function AreaPicker({onChoose,onKeep}:{onChoose:(area:Area,emptyCart?:boolean)=>Promise<void>;onKeep:()=>void}) {
 const [found,setFound]=useState<Area|null>(null),[query,setQuery]=useState(""),[suggestions,setSuggestions]=useState<Suggestion[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(""),[far,setFar]=useState<string|null>(null);
 useEffect(()=>{
  if(query.trim().length<3)return;
  const controller=new AbortController();
  const timer=setTimeout(async()=>{try{const r=await fetch(`/api/places?q=${encodeURIComponent(query)}`,{signal:controller.signal});const d=await r.json();if(!r.ok)throw Error(d.message);setSuggestions(d.places);setError("");}catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:"Search is unavailable. Try your location.");}},300);
  return()=>{clearTimeout(timer);controller.abort();};
 },[query]);
 function choose(area:Area){setFound(area);setError("");setFar(null);}
 async function confirm(emptyCart=false){if(!found)return;setBusy(true);setError("");try{await onChoose(found,emptyCart);}catch(e){if(e instanceof FarCart)setFar(e.cook);else setError(e instanceof Error?e.message:"Please try again.");}finally{setBusy(false);}}
 async function select(id:string){setBusy(true);try{const d=await request<{area:Area}>(`/api/places?id=${encodeURIComponent(id)}`);choose(d.area);}catch(e){setError(e instanceof Error?e.message:"Please try again.");}finally{setBusy(false);}}
 function gps(){
  if(!navigator.geolocation){setError("Location isn't available in this browser. Search for your area below.");return;}
  setBusy(true);setError("");navigator.geolocation.getCurrentPosition(async position=>{
   const {latitude:lat,longitude:lng}=position.coords;
   try{const d=await request<{area:Area}>(`/api/places?lat=${lat}&lng=${lng}`);choose(d.area);}catch{setError("We couldn't find your address. Please search for your area below.");}finally{setBusy(false);}
  },()=>{setBusy(false);setError("Location access is off. Type your area or building below; it works the same.");},{timeout:12000,maximumAge:60000,enableHighAccuracy:true});
 }
 if(found)return <div className="confirm-spot"><p className="muted">Kitchens within 10 km of this spot can cook for you.</p><div className="spot"><MapPin size={20}/><strong>{found.label}</strong></div>{error&&<p role="alert" className="error">{error}</p>}{far?<><p role="alert" className="far-note"><strong>{far} cannot deliver here.</strong> Your cart has dishes from {far}. Empty the cart to see kitchens near this spot, or keep your current location.</p><button className="btn" disabled={busy} onClick={()=>void confirm(true)}>{busy?"Checking…":"Empty cart and use this spot"}</button><button className="btn secondary" disabled={busy} onClick={onKeep}>Keep my current location</button></>:<><button className="btn" disabled={busy} onClick={()=>void confirm()}>{busy?"Checking…":"Confirm this location"}</button><button className="btn secondary" disabled={busy} onClick={()=>{setFound(null);setError("");}}>Choose another</button></>}</div>;
 return <><p className="muted">We show kitchens that can reach you, with how far each one is. Use your location, or search your building or street.</p><button className="btn" onClick={gps} disabled={busy}><LocateFixed size={19}/>{busy?"Finding your area…":"Use my location"}</button><label className="field">Or type your area or building<div className="search"><Search size={18}/><input autoComplete="off" value={query} onChange={e=>{setQuery(e.target.value);setSuggestions([]);}} placeholder="Area, building and city"/></div></label>{error&&<p role="alert" className="error">{error}</p>}<div className="suggestions">{suggestions.map(s=><button key={s.id} disabled={busy} onClick={()=>void select(s.id)}>{s.label}</button>)}</div></>;
}
