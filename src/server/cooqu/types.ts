export type DeliveryMode = "delivery" | "pickup";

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
    selfDelivery: boolean;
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
