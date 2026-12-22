import type { Metadata } from "next";
import { Browse } from "@/modules/ordering/catalog";
export const metadata:Metadata={title:"Home-cooked food near you | CooQu",description:"Order from home kitchens across India. Explore real menus, schedule a meal and track your order with CooQu.",alternates:{canonical:"https://order.cooqu.co.in"}};
/** The customer sets their exact location first; the list and distances follow from it. */
export default function Home(){return <Browse/>;}
