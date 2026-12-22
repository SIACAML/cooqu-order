import type { Metadata } from "next";
import { CustomRequest } from "@/modules/ordering/custom";
export const metadata:Metadata={title:"Custom food order from home cooks | CooQu",description:"Tell home cooks near you what you want: a dish, party food, cakes or sweets. They send a price; you pick one and pay. Delivery or pickup.",alternates:{canonical:"https://order.cooqu.co.in/custom-order"}};
export default function Page(){return <CustomRequest/>;}
