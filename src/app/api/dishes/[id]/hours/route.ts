import { NextResponse } from "next/server";
import { getDishHours } from "@/server/cooqu/catalog";
import { apiFailure, badRequest, idSchema } from "@/server/cooqu/http";

/** When a dish is served, so the cart never takes one the kitchen would refuse. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
    const id = idSchema.safeParse((await params).id);
    if (!id.success) return badRequest();
    try {
        return NextResponse.json({ hours: await getDishHours(id.data) });
    } catch (error) {
        return apiFailure(error);
    }
}
