import { NextRequest,NextResponse } from "next/server";
import { pointSchema } from "@/server/cooqu/http";
export async function GET(req:NextRequest){
 const q=req.nextUrl.searchParams, key=process.env.GOOGLE_MAPS_API_KEY||process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
 if(!key)return NextResponse.json({message:"Area search is temporarily unavailable. You can still browse by city."},{status:503});
 const id=q.get("id"), term=q.get("q"), point=pointSchema.safeParse(Object.fromEntries(q));
 let url:URL;
 if(id&&id.length<250){url=new URL("https://maps.googleapis.com/maps/api/place/details/json");url.searchParams.set("place_id",id);url.searchParams.set("fields","formatted_address,geometry,address_components");}
 else if(term&&term.trim().length>=3&&term.length<=160){url=new URL("https://maps.googleapis.com/maps/api/place/autocomplete/json");url.searchParams.set("input",term);url.searchParams.set("components","country:in");}
 else if(point.success){url=new URL("https://maps.googleapis.com/maps/api/geocode/json");url.searchParams.set("latlng",`${point.data.lat},${point.data.lng}`);}
 else return NextResponse.json({message:"Enter an area in India."},{status:400});
 url.searchParams.set("key",key);
 try{
  const response=await fetch(url,{cache:"no-store",signal:AbortSignal.timeout(8000)}), data=await response.json();
  if(data.status!=="OK"&&data.status!=="ZERO_RESULTS")throw Error("maps unavailable");
  if(term)return NextResponse.json({places:(data.predictions||[]).map((p:{place_id:string;description:string})=>({id:p.place_id,label:p.description}))});
  const place=id?data.result:data.results?.[0], loc=pointSchema.safeParse(place?.geometry?.location);
  if(!loc.success||!place?.address_components?.some((c:{types:string[];short_name:string})=>c.types.includes("country")&&c.short_name==="IN"))return NextResponse.json({message:"Please choose an address in India."},{status:400});
  return NextResponse.json({area:{...loc.data,label:place.formatted_address,exact:true}});
 }catch{return NextResponse.json({message:"We couldn't load area search. Please try again."},{status:502});}
}
