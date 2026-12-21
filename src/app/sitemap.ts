import type { MetadataRoute } from "next";
import { getCooksNear } from "@/server/cooqu/catalog";
import { cities } from "@/modules/ordering/model";
export const revalidate=3600;
export default async function sitemap():Promise<MetadataRoute.Sitemap>{
 const base="https://order.cooqu.co.in",ids=new Set<number>();
 for(const city of cities){const cooks=await getCooksNear(city.lat,city.lng).catch(()=>[]);cooks.forEach(c=>ids.add(c.id));}
 return [{url:base,changeFrequency:"daily",priority:1},...["custom-order","contact","help-center","privacy-policy","terms-of-service"].map(p=>({url:`${base}/${p}`})),...Array.from(ids,id=>({url:`${base}/cooks/${id}`,changeFrequency:"daily" as const,priority:.8}))];
}
