import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getCook } from "@/server/cooqu/catalog";
import { CooquApiError } from "@/server/cooqu/client";
import { CookPage } from "@/modules/ordering/catalog";
const read=cache(async(id:string)=>{if(!/^\d+$/.test(id))notFound();try{return await getCook(Number(id));}catch(e){if(e instanceof CooquApiError)notFound();throw e;}});
export async function generateMetadata({params}:{params:Promise<{id:string}>}):Promise<Metadata>{const {id}=await params,c=await read(id);return {title:`${c.name} ? home-cooked food | CooQu`,description:`Explore ${c.name}'s ${c.cuisine} menu. Order home-cooked food for delivery or pickup.`,alternates:{canonical:`https://order.cooqu.co.in/cooks/${id}`}};}
export default async function Page({params}:{params:Promise<{id:string}>}){const {id}=await params,cook=await read(id);const json={"@context":"https://schema.org","@type":"Restaurant",name:cook.name,servesCuisine:cook.cuisine,url:`https://order.cooqu.co.in/cooks/${id}`,hasMenu:{"@type":"Menu",hasMenuSection:cook.menu.map(s=>({"@type":"MenuSection",name:s.name,hasMenuItem:s.dishes.map(d=>({"@type":"MenuItem",name:d.name,description:d.description,offers:{"@type":"Offer",price:d.price,priceCurrency:"INR"}}))}))}};return <><script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(json).replace(/</g,"\\u003c")}}/><CookPage cook={cook}/></>;}
