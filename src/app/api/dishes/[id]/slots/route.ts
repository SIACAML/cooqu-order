import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSlots } from "@/server/cooqu/catalog";
import { apiFailure, badRequest, idSchema } from "@/server/cooqu/http";
import { TIMEZONE } from "@/server/cooqu/client";

const querySchema = z.object({ date: z.iso.date(), mode: z.enum(["delivery", "pickup"]) });

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const id = idSchema.safeParse((await params).id);
    const query = querySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
    if (!id.success || !query.success) return badRequest();

    const { date, mode } = query.data;
    const today = new Date().toLocaleDateString("en-CA", { timeZone: TIMEZONE });
    if (date < today) return badRequest();
    const day = new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" }).toLowerCase();
    try {
        return NextResponse.json({ day: await getSlots(id.data, mode, day, date === today) });
    } catch (error) {
        return apiFailure(error);
    }
}
