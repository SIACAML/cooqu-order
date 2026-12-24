import { requireSession,privateJson,failure } from "@/server/cooqu/security";
import { quoteCount } from "@/server/cooqu/custom";
export async function GET(){try{return privateJson({count:await quoteCount(await requireSession())});}catch(e){return failure(e);}}
