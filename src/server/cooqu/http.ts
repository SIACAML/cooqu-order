import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { CooquApiError } from "./client";

/** Rough box around India. */
const latitude = z.coerce.number().min(6).max(38);
const longitude = z.coerce.number().min(68).max(98);

export const pointSchema = z.object({ lat: latitude, lng: longitude });
export const idSchema = z.coerce.number().int().positive();

export const badRequest = () => NextResponse.json({ error: "bad_request" }, { status: 400 });

/** The browser gets a fixed code. The API's own message stays in the server log. */
export function apiFailure(error: unknown) {
    console.error("[cooqu-api]", error);
    return error instanceof CooquApiError
        ? NextResponse.json({ error: "not_available" }, { status: 404 })
        : NextResponse.json({ error: "try_again" }, { status: 502 });
}
