import type { CookCard, Dish, DeliveryMode } from "@/server/cooqu/types";
export type Area = { label: string; lat: number; lng: number; exact: boolean };
export type CartLine = { dish: Dish; quantity: number; cook: Pick<CookCard, "id" | "name" | "isOpen" | "selfDelivery"> };
export const cities: Area[] = [
 {label:"Ahmedabad",lat:23.0225,lng:72.5714,exact:false},
 {label:"Bengaluru",lat:12.9716,lng:77.5946,exact:false},
 {label:"Surat",lat:21.1702,lng:72.8311,exact:false},
 {label:"Mumbai",lat:19.076,lng:72.8777,exact:false},
 {label:"Pune",lat:18.5204,lng:73.8567,exact:false},
 {label:"Delhi",lat:28.6139,lng:77.209,exact:false},
 {label:"Hyderabad",lat:17.385,lng:78.4867,exact:false},
 {label:"Chennai",lat:13.0827,lng:80.2707,exact:false},
 {label:"Kolkata",lat:22.5726,lng:88.3639,exact:false},
];
export const money = (value:number) => new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",minimumFractionDigits:Number.isInteger(value)?0:2,maximumFractionDigits:2}).format(value);
export const pointQuery = (area: Area) => new URLSearchParams({lat:String(area.lat),lng:String(area.lng)}).toString();
export async function request<T>(url:string, body?:unknown):Promise<T> {
 const response = await fetch(url, body === undefined ? {} : {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
 const data = await response.json();
 if (!response.ok) throw new Error(data.message || "We couldn't finish that. Please try again.");
 return data as T;
}
export function event(name:string, values:Record<string,string|number>={}) {
 // Deliberately limited to product events; never send names, phone numbers or coordinates.
 const allowed = ["visit","area_selected","view_cook","add_to_cart","checkout","login","payment","paid","delivered"];
 if(allowed.includes(name)) (window as Window & {dataLayer?:unknown[]}).dataLayer?.push({event:`ordering_${name}`,...values});
}
export const commonMode = (lines:CartLine[], mode:DeliveryMode) => lines.every(line=>line.dish.modes.includes(mode));
