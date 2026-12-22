import { notFound } from "next/navigation";
import { CustomQuotes } from "@/modules/ordering/custom";
export const metadata={title:"Prices for your request | CooQu",robots:{index:false,follow:false}};
export default async function Page({params}:{params:Promise<{id:string}>}){const id=Number((await params).id);if(!Number.isInteger(id)||id<1)notFound();return <CustomQuotes id={id}/>;}
