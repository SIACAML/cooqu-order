import type { Metadata } from "next";
import { headers } from "next/headers";
import { Browse } from "@/modules/ordering/catalog";
import { cities } from "@/modules/ordering/model";
import { getCooksNear } from "@/server/cooqu/catalog";
export const metadata:Metadata={title:"Home-cooked food near you | CooQu",description:"Order from home kitchens across India. Explore real menus, schedule a meal and track your order with CooQu.",alternates:{canonical:"https://order.cooqu.co.in"}};
export default async function Home({searchParams}:{searchParams:Promise<{city?:string}>}){
 const query=await searchParams,h=await headers();
 const cityName=query.city||h.get("x-vercel-ip-city")||"";
 const area=cities.find(c=>c.label.toLowerCase()===decodeURIComponent(cityName).toLowerCase())||null;
 const cooks=area?await getCooksNear(area.lat,area.lng).catch(()=>null):null;
 return <Browse initialArea={area} initialCooks={cooks}/>;
}
