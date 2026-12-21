import { notFound } from "next/navigation";
import { Orders } from "@/modules/ordering/orders";
export const metadata={title:"Track your meal | CooQu",robots:{index:false,follow:false}};
export default async function Page({params}:{params:Promise<{id:string}>}){const id=Number((await params).id);if(!Number.isInteger(id)||id<1)notFound();return <Orders id={id}/>;}
