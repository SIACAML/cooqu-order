import { z } from "zod";
import { requireSession,privateJson,failure } from "@/server/cooqu/security";
import { requestView } from "@/server/cooqu/custom";
export async function GET(_:Request,{params}:{params:Promise<{id:string}>}){try{
 const id=z.coerce.number().int().positive().parse((await params).id);
 return privateJson({request:await requestView(id,await requireSession())});
}catch(e){if(e instanceof z.ZodError)return privateJson({message:"Request not found."},404);return failure(e);}}
