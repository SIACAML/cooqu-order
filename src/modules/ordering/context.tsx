"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { CookDetail, Dish, DishHours } from "@/server/cooqu/types";
import { useCart } from "./store";
import { event, pointQuery, request, servedNow, type Area, type CartLine } from "./model";
import { Sheet } from "./ui";
import { AreaPicker, FarCart } from "./location";
type Cook=CartLine["cook"];
type Pending={dish:Dish;cook:Cook};
type Context={openArea:()=>void;add:(dish:Dish,cook:Cook)=>void};
const OrderingContext=createContext<Context|null>(null);
export const useOrdering=()=>{const value=useContext(OrderingContext);if(!value)throw Error("Ordering provider missing");return value;};
export function OrderingProvider({children}:{children:ReactNode}) {
 const [areaOpen,setAreaOpen]=useState(false),[pending,setPending]=useState<Pending|null>(null),[replacement,setReplacement]=useState<Pending|null>(null),[notice,setNotice]=useState("");
 useEffect(()=>{void useCart.persist.rehydrate();},[]);
 function insert(item:Pending,replace=false){
  const {lines,setLines,mode,setMode}=useCart.getState();
  if(!replace&&lines.length&&(lines[0].cook.id!==item.cook.id||!item.dish.modes.includes(mode))){setReplacement(item);return false;}
  const previous=replace?[]:lines,found=previous.find(l=>l.dish.id===item.dish.id);
  if(!previous.length&&!item.dish.modes.includes(mode))setMode(item.dish.modes[0]);
  setLines(found?previous.map(l=>l.dish.id===item.dish.id?{...l,quantity:Math.min(25,l.quantity+1)}:l):[...previous,{...item,quantity:1}]);
  event("add_to_cart",{item_id:item.dish.id});
  return true;
 }
 /** Puts the dish in the cart at once and checks the kitchen in the background. */
 async function add(dish:Dish,cook:Cook,checkFirst=false){
  const area=useCart.getState().area;
  if(!area?.exact){setPending({dish,cook});setAreaOpen(true);return;}
  if(!checkFirst&&!insert({dish,cook}))return;
  let current:CookDetail;
  // Serving times are a second opinion: if they cannot load, the kitchen's bill still checks the dish.
  const hoursCall=request<{hours:DishHours}>(`/api/dishes/${dish.id}/hours`).then(d=>d.hours).catch(()=>null);
  try{current=(await request<{cook:CookDetail}>(`/api/cooks/${cook.id}?${pointQuery(area)}`)).cook;}
  catch{if(checkFirst)setNotice("We couldn't check this kitchen. Please try again.");return;}
  const {lines,setLines}=useCart.getState();
  if(current.distanceKm===null||current.distanceKm>10){
   setLines(lines.filter(l=>l.cook.id!==cook.id));
   setNotice("This kitchen cannot reach your area. Choose a cook nearby or change your area.");return;
  }
  const listed=current.menu.flatMap(s=>s.dishes).find(d=>d.id===dish.id);
  if(!listed){setLines(lines.filter(l=>l.dish.id!==dish.id));setNotice(`${dish.name} is no longer on the menu. Please choose another dish.`);return;}
  // Only the ways the kitchen serves it: any day when ordering for later, right now when the kitchen is open.
  const hours=await hoursCall;let latest=listed;
  if(hours){
   const timed=listed.modes.filter(m=>Object.keys(hours[m]).length>0),modes=current.isOpen?timed.filter(m=>servedNow(hours[m])):timed;
   if(!modes.length){const now=useCart.getState().lines;setLines(now.filter(l=>l.dish.id!==dish.id));setNotice(timed.length?`${dish.name} is not served at this hour. Please choose another dish or try again later.`:`${dish.name} cannot be ordered right now. Please choose another dish.`);return;}
   latest={...listed,modes};
   const state=useCart.getState();if(state.lines.every(l=>l.dish.id===dish.id)&&!modes.includes(state.mode))state.setMode(modes[0]);
  }
  const fresh:Cook={...cook,isOpen:current.isOpen,selfDelivery:current.selfDelivery??cook.selfDelivery};
  if(checkFirst)insert({dish:latest,cook:fresh});
  else setLines(useCart.getState().lines.map(l=>l.cook.id!==cook.id?l:{...l,cook:fresh,dish:l.dish.id===latest.id?latest:l.dish}));
 }
 async function choose(area:Area,emptyCart=false){
  const {lines,setArea,setLines}=useCart.getState();
  if(emptyCart)setLines([]);
  if(!area.exact)throw Error("Please use your location or search your building, so we can check the distance.");
  if(lines.length&&!emptyCart){
   const {cook}=await request<{cook:CookDetail}>(`/api/cooks/${lines[0].cook.id}?${pointQuery(area)}`);
   if(cook.distanceKm===null||cook.distanceKm>10){throw new FarCart(lines[0].cook.name);}
  }
  setArea(area);setAreaOpen(false);event("area_selected");
  if(pending){const wanted=pending;setPending(null);await add(wanted.dish,wanted.cook,true);}
 }
 return <OrderingContext.Provider value={{openArea:()=>{setPending(null);setAreaOpen(true);},add:(d,c)=>void add(d,c)}}>{children}{areaOpen&&<Sheet title={pending?`Where should we send ${pending.dish.name}?`:"Your delivery location"} onClose={()=>{setAreaOpen(false);setPending(null);}}><AreaPicker onChoose={choose} onKeep={()=>{setAreaOpen(false);setPending(null);}}/></Sheet>}{replacement&&<Sheet title="Start a new order?" onClose={()=>setReplacement(null)}><p>One order comes from one kitchen, with one delivery method. Replace your current cart with {replacement.dish.name} from {replacement.cook.name}?</p><button className="btn" onClick={()=>{insert(replacement,true);setReplacement(null);}}>Replace cart and add dish</button><button className="btn secondary" onClick={()=>setReplacement(null)}>Keep my order</button></Sheet>}{notice&&<Sheet title="Let's check your order" onClose={()=>setNotice("")}><p role="status">{notice}</p><button className="btn" onClick={()=>setNotice("")}>Got it</button></Sheet>}</OrderingContext.Provider>;
}
