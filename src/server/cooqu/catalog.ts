import "server-only";
import { unstable_cache } from "next/cache";
import { cooquGet, CooquApiError, TIMEZONE } from "./client";
import type { CookCard, CookDetail, DaySlots, DeliveryMode, Dish, DishHours, MenuSection } from "./types";

export const MAX_DISTANCE_KM = 10;
const PAGES_AT_ONCE = 5;

interface RawImage {
    path?: string;
    other_image?: Record<string, string>;
}
interface RawDish {
    id: number | string;
    name?: string;
    description?: string;
    price?: string | number;
    diatry_type?: { name?: string }[] | null;
    images?: RawImage[] | RawImage | null;
    delivery_type?: string[];
    status?: string;
    approved?: string;
}
interface RawCook {
    id: number | string;
    gourmet_title?: string;
    gourmet_cuisine_name?: string;
    delivery_preference?: string;
    is_open?: boolean;
    images?: RawImage | null;
    ratings?: string | number;
    ratings_count?: string | number;
    distance?: string;
    dishes?: RawDish[];
}
interface RawCookPage {
    rows?: RawCook[];
    pagination?: { totalPage?: number | string };
}
interface RawCookDetail extends RawCook {
    about?: string;
    rating_count?: string | number;
    preparation_time?: string;
    operating_hour?: { day_name: string; time_slots?: { time_label?: string }[] }[];
}
interface RawMenu {
    name?: string;
    status?: string;
    dish?: RawDish[];
}
interface RawDishDays {
    gourmet_id?: number | string;
    time?: Partial<Record<DeliveryMode, { day_id: number; day_name: string; status?: string; time_slots?: { start_time?: string; end_time?: string; status?: string }[] }[]>>;
}
interface RawSlotDay {
    id: number;
    day_name: string;
    timelist?: { start: string; end: string }[];
}

const clean = (text: unknown) => (typeof text === "string" ? text.replace(/\s+/g, " ").trim() : "");

/** Some cooks write their own phone number in the text. Private, so it is not shown. */
export const cleanText = (text: unknown) =>
    clean(text).replace(/(?:\+?91[\s-]?|\b0)?\b[6-9]\d{4}[\s-]?\d{5}\b/g, "").replace(/\s+/g, " ").trim();

const toNumber = (value: unknown) => {
    const parsed = Number.parseFloat(String(value ?? "").replace(/,/g, ""));
    return Number.isFinite(parsed) ? parsed : null;
};

/** "Indian,  Indian, Rajasthani" -> "Indian, Rajasthani" */
const cleanCuisine = (text: unknown) =>
    [...new Set(clean(text).split(",").map((part) => part.trim()).filter(Boolean))].join(", ");

/** Default images from the API's app-configuration folder are placeholders, not food. */
export function photoOf(images: RawImage[] | RawImage | null | undefined): string | null {
    const list = Array.isArray(images) ? images : images ? [images] : [];
    const image = list.find((item) => item.path && !item.path.includes("/app-configuration/"));
    return image ? image.other_image?.MEDIUM_ || image.path || null : null;
}

function isVeg(types: RawDish["diatry_type"]): boolean | null {
    const names = (types ?? []).map((type) => clean(type.name).toLowerCase()).filter(Boolean);
    if (!names.length) return null;
    if (names.some((name) => name.startsWith("non"))) return false;
    return names.some((name) => /^(veg|vegan|jain)/.test(name)) ? true : null;
}

function toDish(raw: RawDish, modes: DeliveryMode[]): Dish | null {
    const price = toNumber(raw.price);
    const name = cleanText(raw.name);
    if (!name || !price || price <= 0 || !modes.length) return null;
    return {
        id: Number(raw.id),
        name,
        description: cleanText(raw.description),
        price,
        isVeg: isVeg(raw.diatry_type),
        photo: photoOf(raw.images),
        modes,
    };
}

function modesOf(types: string[] | undefined): DeliveryMode[] {
    const names = (types ?? []).map((type) => type.toLowerCase());
    return (["delivery", "pickup"] as const).filter((mode) => names.includes(mode));
}

const isDish = (dish: Dish | null): dish is Dish => dish !== null;

const ratingOf = (value: unknown) => toNumber(value) || null;

function toCookCard(raw: RawCook): CookCard | null {
    const distanceKm = toNumber(raw.distance);
    const dishes = (raw.dishes ?? []).map((dish) => toDish(dish, modesOf(dish.delivery_type))).filter(isDish);
    if (distanceKm === null || distanceKm > MAX_DISTANCE_KM || !dishes.length) return null;
    return {
        id: Number(raw.id),
        name: clean(raw.gourmet_title),
        cuisine: cleanCuisine(raw.gourmet_cuisine_name),
        distanceKm,
        isOpen: raw.is_open === true,
        selfDelivery: raw.delivery_preference === "self",
        photo: photoOf(raw.images),
        rating: ratingOf(raw.ratings),
        ratingCount: toNumber(raw.ratings_count) ?? 0,
        dishes,
    };
}

async function fetchCooksNear(lat: number, lng: number): Promise<CookCard[]> {
    const getPage = (page: number) =>
        cooquGet<RawCookPage>("gourmet/gourmet-list-sort-guest", { lat, lng, page, timezone: TIMEZONE });

    const first = await getPage(1);
    const totalPages = Number(first.pagination?.totalPage ?? 1);
    const rows = [...(first.rows ?? [])];

    // Do not send open_nearby=1: that is the app's "open now, within 7 km" filter and hides other cooks.
    // The API sorts distance as text ("10 km" before "2 km"), so near cooks can be on any page.
    for (let start = 2; start <= totalPages; start += PAGES_AT_ONCE) {
        const pages = Array.from({ length: Math.min(PAGES_AT_ONCE, totalPages - start + 1) }, (_, i) => start + i);
        for (const page of await Promise.all(pages.map(getPage))) rows.push(...(page.rows ?? []));
    }

    const cooks = new Map<number, CookCard>();
    for (const row of rows) {
        const cook = toCookCard(row);
        if (cook) cooks.set(cook.id, cook);
    }
    return [...cooks.values()].sort((a, b) => Number(b.isOpen) - Number(a.isOpen) || a.distanceKm - b.distanceKm);
}

async function fetchMenu(cookId: number): Promise<MenuSection[]> {
    const getMenus = (type: DeliveryMode) =>
        cooquGet<RawMenu[]>("gourmet/menu-list-guest", { gourmet_id: cookId, type, timezone: TIMEZONE }).catch((error) => {
            // "Menu not found!" only means the cook does not offer this type.
            if (error instanceof CooquApiError && /menu not found/i.test(error.message)) return [];
            throw error;
        });
    const [delivery, pickup] = await Promise.all([getMenus("delivery"), getMenus("pickup")]);

    // A dish offered both ways comes twice, in separate menus with the same name.
    const sections = new Map<string, Map<number, Dish>>();
    const seen = new Map<number, Dish>();
    const add = (menus: RawMenu[], mode: DeliveryMode) => {
        for (const menu of menus) {
            if (menu.status !== "active") continue;
            for (const raw of menu.dish ?? []) {
                if (raw.status !== "active" || raw.approved !== "yes") continue;
                const known = seen.get(Number(raw.id));
                if (known) {
                    if (!known.modes.includes(mode)) known.modes.push(mode);
                    continue;
                }
                const dish = toDish(raw, [mode]);
                if (!dish) continue;
                seen.set(dish.id, dish);
                const name = clean(menu.name) || "Menu";
                if (!sections.has(name)) sections.set(name, new Map());
                sections.get(name)!.set(dish.id, dish);
            }
        }
    };
    add(delivery, "delivery");
    add(pickup, "pickup");
    return [...sections].map(([name, dishes]) => ({ name, dishes: [...dishes.values()] }));
}

async function fetchCook(cookId: number, lat: number | null, lng: number | null): Promise<Omit<CookDetail, "selfDelivery">> {
    const [raw, menu] = await Promise.all([
        cooquGet<RawCookDetail>("gourmet/get-detail-guest", {
            gourmet_id: cookId,
            lat: lat ?? "",
            lng: lng ?? "",
            timezone: TIMEZONE,
        }),
        fetchMenu(cookId),
    ]);
    return {
        id: cookId,
        name: clean(raw.gourmet_title),
        cuisine: cleanCuisine(raw.gourmet_cuisine_name),
        about: cleanText(raw.about),
        distanceKm: lat === null ? null : toNumber(raw.distance),
        isOpen: raw.is_open === true,
        photo: photoOf(raw.images),
        rating: ratingOf(raw.ratings),
        ratingCount: toNumber(raw.rating_count) ?? 0,
        preparationMinutes: clean(raw.preparation_time) || null,
        hours: (raw.operating_hour ?? []).map((day) => ({
            day: day.day_name,
            labels: (day.time_slots ?? []).map((slot) => clean(slot.time_label)).filter(Boolean),
        })),
        menu,
    };
}

async function fetchSlots(dishId: number, mode: DeliveryMode, day: string, isToday: boolean): Promise<DaySlots | null> {
    const dish = await cooquGet<RawDishDays>("dish/get-dish-guest", { dish_id: dishId, timezone: TIMEZONE });
    const match = dish.time?.[mode]?.find((item) => item.day_name === day && item.status !== "inactive");
    if (!match || !dish.gourmet_id) return null;
    const days = await cooquGet<RawSlotDay[] | "">("dish/get-dish-time-guest", {
        gourmet_id: dish.gourmet_id,
        day_id: match.day_id,
        today: isToday ? 1 : 0,
        user_timezone: TIMEZONE,
        is_exp_type: "false",
    }).catch((error) => {
        if (error instanceof CooquApiError && /time\s+not found/i.test(error.message)) return "" as const;
        throw error;
    });
    const slots = days ? days.find((item) => item.id === match.day_id)?.timelist : undefined;
    return slots?.length ? { dayId: match.day_id, day, slots } : null;
}

/** About 100 m, so people in the same street share one cached list. */
const roundCoordinate = (value: number) => Math.round(value * 1000) / 1000;

/** The API address is part of the cache key, so staging and production data never mix. */
const apiKey = process.env.COOQU_API_URL ?? "https://app.cooqu.com.au/v1";
const cachedCooksNear = unstable_cache(fetchCooksNear, ["cooks-near-v1", apiKey], { revalidate: 120 });
const cachedCook = unstable_cache(fetchCook, ["cook-v1", apiKey], { revalidate: 120 });

export const getCooksNear = (lat: number, lng: number) => cachedCooksNear(roundCoordinate(lat), roundCoordinate(lng));

export async function getCook(cookId: number, lat: number | null = null, lng: number | null = null): Promise<CookDetail> {
    if (lat === null || lng === null) return { ...(await cachedCook(cookId, null, null)), selfDelivery: null };
    const [cook, near] = await Promise.all([
        cachedCook(cookId, roundCoordinate(lat), roundCoordinate(lng)),
        getCooksNear(lat, lng).catch((): CookCard[] => []),
    ]);
    // The detail reply does not say who delivers, so take it from the list.
    return { ...cook, selfDelivery: near.find((item) => item.id === cookId)?.selfDelivery ?? null };
}

/** A dish's weekly serving windows per mode, as "HH:MM" pairs by weekday (kitchen's local time, IST). */
async function fetchDishHours(dishId: number): Promise<DishHours> {
    const dish = await cooquGet<RawDishDays>("dish/get-dish-guest", { dish_id: dishId, timezone: TIMEZONE });
    const hours: DishHours = { delivery: {}, pickup: {} };
    for (const mode of ["delivery", "pickup"] as const) {
        for (const day of dish.time?.[mode] ?? []) {
            if (day.status === "inactive") continue;
            const windows = (day.time_slots ?? [])
                .filter((slot) => slot.status !== "inactive" && slot.start_time && slot.end_time)
                .map((slot) => [slot.start_time!.slice(0, 5), slot.end_time!.slice(0, 5)] as [string, string]);
            if (windows.length) hours[mode][day.day_name.toLowerCase()] = windows;
        }
    }
    return hours;
}
const cachedDishHours = unstable_cache(fetchDishHours, ["dish-hours-v1", apiKey], { revalidate: 120 });
export const getDishHours = (dishId: number) => cachedDishHours(dishId);

/** Not cached: today's slots shrink as time passes. */
export const getSlots = fetchSlots;
