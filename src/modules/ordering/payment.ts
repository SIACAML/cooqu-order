"use client";
import { request } from "./model";
import type { Payment } from "@/server/cooqu/checkout";
type Receipt={razorpay_order_id:string;razorpay_payment_id:string;razorpay_signature:string};
type RazorpayInstance={open:()=>void;on:(event:string,callback:()=>void)=>void};
type Options={key:string;order_id:string;amount:number;currency:string;name:string;handler:(receipt:Receipt)=>void;modal:{ondismiss:()=>void};theme:{color:string}};
let loading:Promise<void>|undefined;
function load(){if(!loading)loading=new Promise<void>((resolve,reject)=>{const script=document.createElement("script");script.src="https://checkout.razorpay.com/v1/checkout.js";script.onload=()=>resolve();script.onerror=()=>{loading=undefined;reject(Error("Payment could not open. Check your order before trying again."));};document.head.append(script);});return loading;}
/** confirmUrl: where the receipt goes; normal orders by default, custom order quotes pass their own. */
export async function openPayment(id:number,payment:Payment,confirmUrl=`/api/orders/${id}/confirm`):Promise<"paid"|"checking">{
 await load();const Razorpay=(window as Window & {Razorpay?:new(o:Options)=>RazorpayInstance}).Razorpay;if(!Razorpay)throw Error("Payment is unavailable.");
 return new Promise(resolve=>{const checkout=new Razorpay({key:payment.key,order_id:payment.razorpayOrderId,amount:payment.amount,currency:payment.currency,name:"CooQu",theme:{color:"#DF0052"},modal:{ondismiss:()=>resolve("checking")},handler:async receipt=>{try{await request(confirmUrl,receipt);resolve("paid");}catch{resolve("checking");}}});checkout.on("payment.failed",()=>resolve("checking"));checkout.open();});
}
