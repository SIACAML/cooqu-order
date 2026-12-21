import { NextResponse, type NextRequest } from "next/server";
import { getCook } from "@/server/cooqu/catalog";
import { apiFailure, badRequest, idSchema, pointSchema } from "@/server/cooqu/http";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const id = idSchema.safeParse((await params).id);
    const search = request.nextUrl.searchParams;
    const hasPoint = search.has("lat") || search.has("lng");
    const point = pointSchema.safeParse(Object.fromEntries(search));
    if (!id.success || (hasPoint && !point.success)) return badRequest();
    try {
        return NextResponse.json({ cook: await getCook(id.data, point.data?.lat, point.data?.lng) });
    } catch (error) {
        return apiFailure(error);
    }
}
