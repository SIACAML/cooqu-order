import { NextResponse, type NextRequest } from "next/server";
import { getCooksNear } from "@/server/cooqu/catalog";
import { apiFailure, badRequest, pointSchema } from "@/server/cooqu/http";

export async function GET(request: NextRequest) {
    const point = pointSchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
    if (!point.success) return badRequest();
    try {
        return NextResponse.json({ cooks: await getCooksNear(point.data.lat, point.data.lng) });
    } catch (error) {
        return apiFailure(error);
    }
}
