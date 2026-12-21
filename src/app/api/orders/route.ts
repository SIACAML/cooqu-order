import { NextRequest } from "next/server";
import { requireSession,privateJson,failure } from "@/server/cooqu/security";
import { privateApi,array,object,number } from "@/server/cooqu/private-api";
import { safeOrder } from "@/server/cooqu/orders";
export async function GET(req:NextRequest){try{const s=await requireSession(),page=Math.max(1,Math.min(1000,Number(req.nextUrl.searchParams.get("page"))||1));const raw=await privateApi("order/order-history",{page,timezone:"Asia/Kolkata"},s.token,"GET");return privateJson({orders:array(raw.rows).filter(o=>number(o.user_id)===s.id).map(safeOrder),more:object(raw.pagination).isMore===true});}catch(e){return failure(e);}}
