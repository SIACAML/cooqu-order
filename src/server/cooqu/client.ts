import "server-only";

const BASE_URL = process.env.COOQU_API_URL ?? "https://app.cooqu.com.au/v1";
const TIMEOUT_MS = 15_000;

export const TIMEZONE = "Asia/Kolkata";

export class CooquApiError extends Error {}

/**
 * Read-only call to the CooQu API. The API reports failures with HTTP 200 and `success: false`,
 * so both are checked. The raw reply can hold private fields (cook tokens, phones, emails):
 * never return it to the browser, pick the safe fields first.
 */
export async function cooquGet<T>(path: string, params: Record<string, string | number>): Promise<T> {
    const query = new URLSearchParams(Object.entries(params).map(([key, value]) => [key, String(value)]));
    const url = `${BASE_URL}/${path}?${query}`;

    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
        let response: Response;
        try {
            response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
            if (response.status >= 500) throw new Error(`HTTP ${response.status}`);
        } catch (error) {
            lastError = error;
            continue;
        }
        const body = await response.json().catch(() => null);
        if (!response.ok || !body?.success) {
            throw new CooquApiError(typeof body?.message === "string" ? body.message : `HTTP ${response.status}`);
        }
        return body.data as T;
    }
    throw new Error(`CooQu API did not answer: ${path}`, { cause: lastError });
}
