"use client";
import { useEffect, useState } from "react";
import { LocateFixed, Search } from "lucide-react";
import { cities, request, type Area } from "./model";
type Suggestion={id:string;label:string};
/** exact: ordering needs the real spot (distance to the cook decides who can deliver), so the city shortcuts are hidden. */
export function AreaPicker({onChoose,exact=false}:{onChoose:(area:Area)=>Promise<void>;exact?:boolean}) {
 const [query,setQuery]=useState(""),[suggestions,setSuggestions]=useState<Suggestion[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState("");
 useEffect(()=>{
  if(query.trim().length<3)return;
  const controller=new AbortController();
  const timer=setTimeout(async()=>{try{const r=await fetch(`/api/places?q=${encodeURIComponent(query)}`,{signal:controller.signal});const d=await r.json();if(!r.ok)throw Error(d.message);setSuggestions(d.places);setError("");}catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:"Search is unavailable. Try your location.");}},300);
  return()=>{clearTimeout(timer);controller.abort();};
 },[query]);
 async function choose(area:Area){setBusy(true);setError("");try{await onChoose(area);}catch(e){setError(e instanceof Error?e.message:"Please try again.");}finally{setBusy(false);}}
 async function select(id:string){setBusy(true);try{const d=await request<{area:Area}>(`/api/places?id=${encodeURIComponent(id)}`);await choose(d.area);}catch(e){setError(e instanceof Error?e.message:"Please try again.");}finally{setBusy(false);}}
 function gps(){
  if(!navigator.geolocation){setError("Location isn't available in this browser. Search for your area below.");return;}
  setBusy(true);setError("");navigator.geolocation.getCurrentPosition(async position=>{
   const {latitude:lat,longitude:lng}=position.coords;
   try{const d=await request<{area:Area}>(`/api/places?lat=${lat}&lng=${lng}`);await choose(d.area);}catch{setError("We couldn't find your address. Please search for your area below.");}finally{setBusy(false);}
  },()=>{setBusy(false);setError("Location access is off. Type your area or building below; it works the same.");},{timeout:12000,maximumAge:60000,enableHighAccuracy:true});
 }
 return <><p className="muted">{exact?"We check how far the kitchen is from you, so we need your exact spot. Use your location, or search your building or street.":"Find home kitchens that can reach you. Your flat number comes at checkout."}</p><button className="btn" onClick={gps} disabled={busy}><LocateFixed size={19}/>{busy?"Finding your area…":"Use my location"}</button><label className="field">Or type your area or building<div className="search"><Search size={18}/><input autoComplete="off" value={query} onChange={e=>{setQuery(e.target.value);setSuggestions([]);}} placeholder="Area, building and city"/></div></label>{error&&<p role="alert" className="error">{error}</p>}<div className="suggestions">{suggestions.map(s=><button key={s.id} disabled={busy} onClick={()=>void select(s.id)}>{s.label}</button>)}</div>{!exact&&<><p className="fine">Just browsing? Choose a city first.</p><div className="chips">{cities.map(city=><button key={city.label} disabled={busy} onClick={()=>void choose(city)}>{city.label}</button>)}</div></>}</>;
}
