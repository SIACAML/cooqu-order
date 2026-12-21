import { NextRequest } from "next/server";
import { requireSession,privateJson,failure,PublicError } from "@/server/cooqu/security";
import { ownedOrder,safeOrder } from "@/server/cooqu/orders";
export async function GET(req:NextRequest,{params}:{params:Promise<{id:string}>}){try{const id=Number((await params).id);if(!Number.isInteger(id)||id<1)throw new PublicError("Order not found",404);const s=await requireSession();return privateJson({order:safeOrder(await ownedOrder(id,s))});}catch(e){return failure(e);}}
