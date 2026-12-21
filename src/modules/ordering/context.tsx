"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { CookDetail, Dish } from "@/server/cooqu/types";
import { useCart } from "./store";
import { event, pointQuery, request, type Area, type CartLine } from "./model";
import { Sheet } from "./ui";
import { AreaPicker } from "./location";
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
  if(!replace&&lines.length&&(lines[0].cook.id!==item.cook.id||!item.dish.modes.includes(mode))){setReplacement(item);return;}
  const previous=replace?[]:lines,found=previous.find(l=>l.dish.id===item.dish.id);
  if(!previous.length&&!item.dish.modes.includes(mode))setMode(item.dish.modes[0]);
  setLines(found?previous.map(l=>l.dish.id===item.dish.id?{...l,quantity:Math.min(25,l.quantity+1)}:l):[...previous,{...item,quantity:1}]);
  event("add_to_cart",{item_id:item.dish.id});
 }
 async function add(dish:Dish,cook:Cook){
  const area=useCart.getState().area;
  if(!area?.exact){setPending({dish,cook});setAreaOpen(true);return;}
  try{
   const {cook:current}=await request<{cook:CookDetail}>(`/api/cooks/${cook.id}?${pointQuery(area)}`);
   if(current.distanceKm===null||current.distanceKm>10){setNotice("This kitchen cannot reach your area. Choose a cook nearby or change your area.");return;}
   const available=current.menu.flatMap(s=>s.dishes).find(d=>d.id===dish.id);
   if(!available){setNotice("This dish is no longer on the menu. Please choose another dish.");return;}
   insert({dish:available,cook:{...cook,isOpen:current.isOpen}});
  }catch{setNotice("We couldn't check this kitchen. Your cart is safe. Please try again.");}
 }
 async function choose(area:Area){
  const {lines,setArea}=useCart.getState();
  if(lines.length){
   const {cook}=await request<{cook:CookDetail}>(`/api/cooks/${lines[0].cook.id}?${pointQuery(area)}`);
   if(cook.distanceKm===null||cook.distanceKm>10){throw Error("Your current kitchen cannot reach this area. Keep this area, or remove the dishes from your cart before changing it.");}
  }
  setArea(area);setAreaOpen(false);event("area_selected");
  if(pending){const wanted=pending;setPending(null);await add(wanted.dish,wanted.cook);}
 }
 return <OrderingContext.Provider value={{openArea:()=>{setPending(null);setAreaOpen(true);},add:(d,c)=>void add(d,c)}}>{children}{areaOpen&&<Sheet title={pending?`Where should we send ${pending.dish.name}?`:"Where are you?"} onClose={()=>{setAreaOpen(false);setPending(null);}}><AreaPicker onChoose={choose}/></Sheet>}{replacement&&<Sheet title="Start a new order?" onClose={()=>setReplacement(null)}><p>One order comes from one kitchen, with one delivery method. Replace your current cart with {replacement.dish.name} from {replacement.cook.name}?</p><button className="btn" onClick={()=>{insert(replacement,true);setReplacement(null);}}>Replace cart and add dish</button><button className="btn secondary" onClick={()=>setReplacement(null)}>Keep my order</button></Sheet>}{notice&&<Sheet title="Let's check your order" onClose={()=>setNotice("")}><p role="status">{notice}</p><button className="btn" onClick={()=>setNotice("")}>Got it</button></Sheet>}</OrderingContext.Provider>;
}
