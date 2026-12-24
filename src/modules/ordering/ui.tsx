"use client";
/* eslint-disable @next/next/no-img-element -- API images have arbitrary approved cook hosts; broken images are removed. */
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import { X, Minus, Plus, ArrowRight, MapPin, ChevronDown } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import type { Dish } from "@/server/cooqu/types";
import { money,request } from "./model";
import { useCart } from "./store";
import { useOrdering } from "./context";
/** fallback: shown instead when there is no picture or it fails to load (broken links happen in kitchen uploads). */
export function Plate({src,className="",alt="",fallback=null}:{src:string|null;className?:string;alt?:string;fallback?:ReactNode}) {
 const [failed,setFailed]=useState(false);
 return src&&!failed ? <span className={`plate ${className}`}><img src={src} alt={alt} onError={()=>setFailed(true)} loading={className.includes("hero")?"eager":"lazy"}/></span>:<>{fallback}</>;
}
/** On phones the sheet follows the finger from its handle; a long or fast pull closes it, as in the mockup. */
export function Sheet({title,children,onClose}:{title:string;children:ReactNode;onClose:()=>void}) {
 const sheet=useRef<HTMLDivElement>(null),drag=useRef<{start:number;last:number;at:number;speed:number}|null>(null);
 // Phones: keep the sheet above the on-screen keyboard (iOS Safari and new Android Chrome draw the keyboard over fixed elements).
 useEffect(()=>{const vv=window.visualViewport;if(!vv)return;
  const fit=()=>{const el=sheet.current;if(!el||matchMedia("(min-width: 900px)").matches)return;const kb=Math.max(0,window.innerHeight-vv.height-vv.offsetTop);el.style.bottom=kb?`${kb}px`:"";el.style.maxHeight=kb?`${Math.round(vv.height*.94)}px`:"";};
  fit();vv.addEventListener("resize",fit);vv.addEventListener("scroll",fit);return()=>{vv.removeEventListener("resize",fit);vv.removeEventListener("scroll",fit);};},[]);
 const down=(e:PointerEvent<HTMLDivElement>)=>{if(matchMedia("(min-width: 900px)").matches||!sheet.current)return;drag.current={start:e.clientY,last:e.clientY,at:e.timeStamp,speed:0};sheet.current.style.transition="none";e.currentTarget.setPointerCapture(e.pointerId);};
 const move=(e:PointerEvent<HTMLDivElement>)=>{const d=drag.current;if(!d||!sheet.current)return;d.speed=(e.clientY-d.last)/Math.max(1,e.timeStamp-d.at);d.last=e.clientY;d.at=e.timeStamp;sheet.current.style.transform=`translateY(${Math.max(0,e.clientY-d.start)}px)`;};
 const up=(e:PointerEvent<HTMLDivElement>)=>{const d=drag.current,el=sheet.current;drag.current=null;if(!d||!el)return;const moved=Math.max(0,e.clientY-d.start);el.style.transition="transform 260ms cubic-bezier(.32,.72,0,1)";if(moved>el.offsetHeight*.3||d.speed>.6){el.style.transform="translateY(102%)";setTimeout(onClose,220);}else el.style.transform="";};
 return <Dialog.Root open onOpenChange={open=>{if(!open)onClose();}}><Dialog.Portal><Dialog.Overlay className="ordering-overlay"/><Dialog.Content ref={sheet} className="ordering ordering-sheet" aria-describedby={undefined}><div className="grab-zone" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}><span className="grab"/></div><Dialog.Close className="icon close" aria-label="Close"><X size={22}/></Dialog.Close><div className="sheet-body"><Dialog.Title asChild><h2>{title}</h2></Dialog.Title>{children}</div></Dialog.Content></Dialog.Portal></Dialog.Root>;
}
/** Orders link with the number of cook prices waiting. Signed-out visitors never trigger the count. */
function OrdersLink(){
 const auth=useQuery({queryKey:["session"],queryFn:()=>request<{user:{name:string}|null}>("/api/auth/session"),staleTime:60000});
 const prices=useQuery({queryKey:["quote-count"],queryFn:()=>request<{count:number}>("/api/custom/count"),enabled:!!auth.data?.user,staleTime:30000,refetchInterval:60000,retry:false});
 const count=auth.data?.user?prices.data?.count??0:0;
 return <Link href="/orders" aria-label={count?`Orders, ${count} ${count===1?"price":"prices"} from cooks`:undefined}>Orders{count>0&&<span className="nav-count" aria-hidden="true">{count>99?"99+":count}</span>}</Link>;
}
export function Shell({children}:{children:ReactNode}) {
 const area=useCart(s=>s.area), {openArea}=useOrdering();
 return <div className="ordering"><header className="top"><div className="wrap"><Link href="/" className="logo" aria-label="CooQu home"><img src="/images/logo.png" alt="CooQu" width="104" height="30"/></Link><button className="where" onClick={()=>openArea()}><MapPin size={17}/><span>{area?.label||"Choose your area"}</span><ChevronDown size={16}/></button><nav aria-label="Main navigation"><Link href="/custom-order">Custom order</Link><OrdersLink/></nav></div></header><main id="main">{children}</main><footer className="wrap footer"><div><strong>Good food. A little closer to home.</strong><p>Home kitchens across India.</p></div><div><Link href="/help-center">Help</Link><a href="https://wa.me/916353593662">WhatsApp</a><Link href="/privacy-policy">Privacy</Link><Link href="/terms-of-service">Terms</Link><Link href="https://cooqu.co.in">About CooQu</Link></div></footer><CartBar/></div>;
}
export function Quantity({dish,onAdd}:{dish:Dish;onAdd:()=>void}) {
 const {lines,setLines}=useCart(), qty=lines.find(l=>l.dish.id===dish.id)?.quantity||0;
 return <div className="step">{qty ? <><button aria-label={`One less ${dish.name}`} onClick={()=>setLines(lines.map(l=>l.dish.id===dish.id?{...l,quantity:l.quantity-1}:l).filter(l=>l.quantity>0))}><Minus size={16}/></button><span aria-live="polite">{qty}</span><button aria-label={`One more ${dish.name}`} onClick={onAdd}><Plus size={16}/></button></>:<button className="add" onClick={onAdd} aria-label={`Add ${dish.name}`}>Add</button>}</div>;
}
export function CartSummary() {
 const {lines}=useCart(),{add}=useOrdering();
 return <><h2>Your order</h2>{!lines.length?<p className="muted">Add a dish and it shows up here.</p>:<><p className="muted">From {lines[0].cook.name}</p>{lines.map(line=><div className="cart-line" key={line.dish.id}><div className="grow"><strong>{line.dish.name}</strong><p className="muted">{money(line.dish.price*line.quantity)}</p></div><Quantity dish={line.dish} onAdd={()=>add(line.dish,line.cook)}/></div>)}<div className="sum"><span>Food subtotal</span><b>{money(lines.reduce((sum,l)=>sum+l.dish.price*l.quantity,0))}</b></div><p className="fine">Delivery and tax are confirmed at checkout.</p><Link href="/checkout" className="btn">Continue to checkout <ArrowRight size={18}/></Link></>}</>;
}
export function CartBar() {
 const lines=useCart(s=>s.lines);
 const path=usePathname(),count=lines.reduce((n,l)=>n+l.quantity,0);
 if(!count||path==="/checkout"||path.startsWith("/orders"))return null;
 return <Link className={`cart-bar btn ${path.startsWith("/cooks/")?"beside-panel":""}`} href="/checkout"><span>{count} {count===1?"item":"items"} · View order</span><span>{money(lines.reduce((n,l)=>n+l.quantity*l.dish.price,0))} <ArrowRight size={18}/></span></Link>;
}
export function LoadingCards(){return <div role="status" aria-label="Finding home cooks" className="cooks">{[1,2,3,4].map(i=><div className="skeleton" key={i}/>)}</div>}
