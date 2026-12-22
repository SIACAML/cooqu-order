export type DeliveryMode = "delivery" | "pickup";

/** Weekly serving windows: mode → weekday ("tuesday") → ["HH:MM","HH:MM"] pairs in IST. */
export type DishHours = Record<"delivery" | "pickup", Record<string, [string, string][]>>;

export interface Dish {
    id: number;
    name: string;
    description: string;
    price: number;
    /** null when the API does not say. */
    isVeg: boolean | null;
    photo: string | null;
    modes: DeliveryMode[];
}

export interface CookCard {
    id: number;
    name: string;
    cuisine: string;
    distanceKm: number;
    isOpen: boolean;
    /** The cook brings the food, so pay at delivery is not offered. */
    selfDelivery: boolean;
    photo: string | null;
    rating: number | null;
    ratingCount: number;
    dishes: Dish[];
}

export interface MenuSection {
    name: string;
    dishes: Dish[];
}

export interface CookDetail {
    /** null when unknown: the API gives it only in the cook list near a point. */
    selfDelivery: boolean | null;
    id: number;
    name: string;
    cuisine: string;
    about: string;
    distanceKm: number | null;
    isOpen: boolean;
    photo: string | null;
    rating: number | null;
    ratingCount: number;
    preparationMinutes: string | null;
    hours: { day: string; labels: string[] }[];
    menu: MenuSection[];
}

export interface DaySlots {
    dayId: number;
    day: string;
    slots: { start: string; end: string }[];
}
