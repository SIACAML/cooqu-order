"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ComponentProps,MouseEvent } from "react";

type Transition={finished:Promise<void>};
type WithTransition=Document&{startViewTransition?:(update:()=>Promise<void>)=>Transition};
const calm=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
function waitFor(selector:string,ms:number){return new Promise<HTMLElement|null>(resolve=>{
 const found=document.querySelector<HTMLElement>(selector);if(found){resolve(found);return;}
 const watch=new MutationObserver(()=>{const el=document.querySelector<HTMLElement>(selector);if(el){watch.disconnect();clearTimeout(timer);resolve(el);}});
 const timer=setTimeout(()=>{watch.disconnect();resolve(null);},ms);watch.observe(document.body,{childList:true,subtree:true});});}

/** Cook card: its photo grows into the cook page's photo, as in the mockup. A normal link when the browser cannot. */
export function MorphLink({href,onClick,...props}:ComponentProps<typeof Link>&{href:string}){
 const router=useRouter();
 function click(e:MouseEvent<HTMLAnchorElement>){
  onClick?.(e);const doc=document as WithTransition,from=e.currentTarget.querySelector<HTMLElement>(".plate");
  if(e.defaultPrevented||!doc.startViewTransition||!from||calm()||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  e.preventDefault();from.style.viewTransitionName="cover";
  // The page waits at most 700 ms for the new photo; after that it simply fades.
  const t=doc.startViewTransition(async()=>{from.style.viewTransitionName="";router.push(href);const to=await waitFor(".cook-hero .plate",700);if(to)to.style.viewTransitionName="cover";});
  void t.finished.finally(()=>document.querySelectorAll<HTMLElement>(".cook-hero .plate").forEach(el=>{el.style.viewTransitionName="";}));
 }
 return <Link href={href} onClick={click} {...props}/>;
}

/** Drawn once when an order or a custom request is placed. */
export function Tick(){return <svg className="done-tick" width="56" height="56" viewBox="0 0 64 64" fill="none" stroke="#15713F" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle className="r" cx="32" cy="32" r="24" transform="rotate(-90 32 32)"/><path className="k" d="M21 33l8 8 15-17"/></svg>;}

/** Tiffin whose tiers settle while we wait for the cook. */
export function Dabba({className=""}:{className?:string}){return <svg className={`dabba ${className}`} width="88" height="112" viewBox="0 0 88 112" fill="#fff" stroke="#1D1418" strokeWidth="2.5" strokeLinejoin="round" aria-hidden="true"><g><rect x="17" y="80" width="54" height="24" rx="4"/><path d="M17 86h54"/></g><g className="t2"><rect x="17" y="55" width="54" height="24" rx="4"/><path d="M17 61h54"/><rect x="31" y="65" width="26" height="9" fill="#DF0052" stroke="none"/></g><g className="t3"><rect x="17" y="30" width="54" height="24" rx="4"/><path d="M17 36h54"/></g><g className="h" fill="none" strokeLinecap="round"><path d="M9 98V26q0-8 8-8h54q8 0 8 8v72M34 18q0-10 10-10t10 10"/></g></svg>;}
