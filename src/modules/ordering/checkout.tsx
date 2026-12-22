"use client";
import Link from "next/link";
import { useEffect,useRef,useState } from "react";
import { useRouter } from "next/navigation";
import { useCart } from "./store";
import { useOrdering } from "./context";
import { Shell,Quantity } from "./ui";
import { SignIn } from "./auth";
import { money,request,event,commonMode } from "./model";
import { openPayment } from "./payment";
import { Tick } from "./motion";
import { DayStrip,TimeGroups,dayLabel } from "./pickers";
import { Check } from "lucide-react";
import type { DaySlots } from "@/server/cooqu/types";
import type { Attempt,Bill,CheckoutInput } from "@/server/cooqu/checkout";
export function Checkout(){
 const cart=useCart(),{openArea,add}=useOrdering(),router=useRouter();
 // After payment: one calm screen until the tracking page is up (no empty-cart flash in between).
 const [finishing,setFinishing]=useState<null|"confirming"|"placed">(null);
 // A payment closed before paying: Pay reopens the same order instead of making a new one.
 const [unpaid,setUnpaid]=useState<{id:number;payment:NonNullable<Attempt["payment"]>;input:string}|null>(null);
 const [flat,setFlat]=useState(""),[landmark,setLandmark]=useState(""),[note,setNote]=useState(""),[payment,setPayment]=useState<"online"|"pay_at_delivery">("online");
 const [requote,setRequote]=useState(false),[later,setLater]=useState(false),[date,setDate]=useState(""),[slots,setSlots]=useState<DaySlots|null>(null),[slot,setSlot]=useState(""),[slotError,setSlotError]=useState("");
 const [login,setLogin]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[quote,setQuote]=useState<{bill:Bill;fingerprint:string;input:string;at:number}|null>(null),[uncertain,setUncertain]=useState(false);const lock=useRef(false);
 const cook=cart.lines[0]?.cook,schedule=later||cook?.isOpen===false;
 // Pay at delivery only when the kitchen's own bill says so (LoadShare delivers and offers it), never guessed from the kitchen profile.
 const [laterKey,setLaterKey]=useState<string|null>(null);
 const firstId=cart.lines[0]?.dish.id;
 useEffect(()=>{if(!schedule||!date||!firstId)return;let ignore=false;request<{day:DaySlots|null}>(`/api/dishes/${firstId}/slots?date=${date}&mode=${cart.mode}`).then(d=>{if(!ignore){setSlots(d.day);setSlot("");setSlotError(d.day?"":"No slots available on this day. Choose another date.");}}).catch(()=>{if(!ignore){setSlots(null);setSlotError("We could not check the slots. Please choose the date again.");}});return()=>{ignore=true;};},[schedule,date,firstId,cart.mode]);
 const selected=slots?.slots.find(s=>s.start===slot),base=cart.area&&cook?{cookId:cook.id,lines:cart.lines.map(l=>({id:l.dish.id,quantity:l.quantity})),area:cart.area,flat,landmark,mode:cart.mode,note,schedule:schedule&&selected?{date,start:selected.start,end:selected.end}:null}:null;
 const baseKey=JSON.stringify(base),canLater=cart.mode==="delivery"&&laterKey===baseKey;
 const order=base?{...base,payment:canLater?payment:"online"}:null,orderKey=JSON.stringify(order);
 // Same order after a closed payment: Pay reopens it. Changed order: it replaces the unpaid one.
 const input:CheckoutInput|null=order?{...order,...(unpaid&&unpaid.input!==orderKey?{replaces:unpaid.id}:{})}:null;
 const inputKey=JSON.stringify(input),validQuote=quote?.input===inputKey?quote:null;
 // A new payment choice needs the kitchen's bill for it: fetch it straight away instead of asking for another tap.
 // pay() is read on the render that set requote, so it already sees the new payment choice.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 useEffect(()=>{if(!requote||busy)return;setRequote(false);if(!validQuote)void pay(true);},[requote,busy,validQuote]);
 async function pay(signedIn=false){
  if(lock.current)return;
  if(!cart.area?.exact){openArea();return;}
  if(cart.mode==="delivery"&&!flat.trim()){setError("Add your flat or house number.");document.getElementById("flat")?.focus();return;}
  if(schedule&&!selected){setError("Choose an available date and time.");return;}
  lock.current=true;setBusy(true);setError("");
  try{
   if(!signedIn){const auth=await request<{user:unknown}>("/api/auth/session");if(!auth.user){setLogin(true);return;}}
   const fetchBill=async()=>{const q=await request<{bill:Bill;fingerprint:string}>("/api/checkout/quote",input);setQuote({...q,input:inputKey,at:Date.now()});setLaterKey(q.bill.canPayLater?baseKey:null);return q;};
   if(!validQuote){await fetchBill();event("checkout");return;}
   // The kitchen's bill holds for 2 minutes on the server. An older one is fetched again here: same total places the order in this tap, a new total is shown first.
   const current=async()=>{if(Date.now()-validQuote.at<90000)return validQuote.fingerprint;const q=await fetchBill();if(q.bill.total!==validQuote.bill.total){setError(`The total is now ${money(q.bill.total)}. Check the bill, then tap the button again.`);return null;}return q.fingerprint;};
   const placeWith=async(fingerprint:string)=>request<Attempt>("/api/checkout/place",{fingerprint});
   const again=unpaid&&unpaid.input===orderKey?unpaid:null;
   let result:Attempt;
   if(again)result={state:"created",id:again.id,payment:again.payment};
   else{const fingerprint=await current();if(!fingerprint)return;
    try{result=await placeWith(fingerprint);}
    catch(e){if(!(e instanceof Error&&/bill has changed or expired/i.test(e.message)))throw e;
     const q=await fetchBill();if(q.bill.total!==validQuote.bill.total){setError(`The total is now ${money(q.bill.total)}. Check the bill, then tap the button again.`);return;}
     result=await placeWith(q.fingerprint);}}
   if(result.id)cart.setPendingOrder(result.id);
   if(result.state==="uncertain"||result.state==="placing"){setUncertain(true);if(result.id)router.push(`/orders/${result.id}?placed=1`);return;}
   if(result.id&&result.payment){event("payment");const track=`/orders/${result.id}`;router.prefetch(track);
    let paidAtRazorpay=false;
    const state=await openPayment(result.id,result.payment,undefined,()=>{paidAtRazorpay=true;setFinishing("confirming");});
    if(state==="paid"){setFinishing("placed");event("paid");router.push(`${track}?placed=1`);setTimeout(()=>cart.setLines([]),1500);}
    // Paid at Razorpay but our confirm did not answer: the order exists, tracking settles it.
    else if(paidAtRazorpay){router.push(track);setTimeout(()=>cart.setLines([]),1500);}
    else{setUnpaid({id:result.id,payment:result.payment,input:orderKey});setError("Payment was not finished. Tap Pay to try again.");}}
   else if(result.id&&result.state==="complete"){setFinishing("placed");router.push(`/orders/${result.id}?placed=1`);setTimeout(()=>cart.setLines([]),1500);}
   else setUncertain(true);
  }catch(e){setError(e instanceof Error?e.message:"We could not finish that. Please try again.");}finally{lock.current=false;setBusy(false);}
 }
 if(finishing)return <Shell><div className="wrap paid-screen" role="status" aria-live="polite"><Tick/><h1>Payment received</h1><p>{finishing==="confirming"?"Sending your order to the kitchen…":"Order placed. Opening tracking…"}</p></div></Shell>;
 if(!cart.lines.length)return <Shell><div className="wrap empty"><h1>Your cart is empty</h1><p>Pick a dish and it shows up here.</p><Link href="/" className="btn">Find a home cook</Link></div></Shell>;
 return <Shell><div className="wrap section"><Link href={`/cooks/${cook!.id}`} className="text-button">Back to {cook!.name}</Link><h1>Checkout</h1><div className="two-col"><div><section><h2>Delivery or pickup</h2><div className="options">{(["delivery","pickup"] as const).filter(m=>commonMode(cart.lines,m)).map(m=><button key={m} aria-pressed={cart.mode===m} onClick={()=>cart.setMode(m)}>{m==="delivery"?"Delivery":"Pickup"}<small>{m==="delivery"?"To your door":"Collect from the kitchen"}</small></button>)}</div></section>{cart.mode==="delivery"&&<section className="section"><h2>Your address</h2><label className="field">Flat or house number, building<input id="flat" value={flat} onChange={e=>setFlat(e.target.value)} autoComplete="address-line1" placeholder="B-204, Sunrise Residency"/></label><label className="field">Landmark (optional)<input value={landmark} onChange={e=>setLandmark(e.target.value)} placeholder="Opposite the park"/></label><button className="area-link" onClick={openArea}>{cart.area?.label||"Choose your area"} · Change</button></section>}<section className="section"><h2>When</h2><div className="options">{cook!.isOpen&&<button aria-pressed={!schedule} onClick={()=>setLater(false)}>As soon as ready</button>}<button aria-pressed={schedule} onClick={()=>setLater(true)}>Schedule a meal</button></div>{schedule&&<><DayStrip value={date} onChange={day=>{setDate(day);setSlots(null);setSlot("");setSlotError("");}}/>{!date?<p className="fine">Pick a day to see the times the kitchen can cook.</p>:!slots&&!slotError?<p className="fine">Loading times…</p>:slots&&<TimeGroups label="Time" value={slot} onChange={setSlot} choices={slots.slots.map(x=>({value:x.start,label:`${x.start.toLowerCase()} – ${x.end.toLowerCase()}`}))}/>}{selected&&<p className="picked"><Check size={18} strokeWidth={3}/>{cart.mode==="pickup"?"Pickup":"Delivery"}: <strong>{dayLabel(date,true)}, {selected.start.toLowerCase()} – {selected.end.toLowerCase()}</strong></p>}{slotError&&<p role="status">{slotError}</p>}<p className="fine">Slots are in India Standard Time. We check the kitchen again before you pay.</p></>}</section><label className="field">A note for the cook (optional)<textarea value={note} onChange={e=>setNote(e.target.value)} maxLength={500}/></label></div><aside className="cart-panel"><h2>Your order</h2><p className="muted">From {cook!.name}</p>{cart.lines.map(l=><div className="cart-line" key={l.dish.id}><div className="grow"><strong>{l.dish.name}</strong><p>{money(l.dish.price)}</p></div><Quantity dish={l.dish} onAdd={()=>add(l.dish,l.cook)}/></div>)}{validQuote?<><BillRows bill={validQuote.bill}/><p className="fine">Confirmed by the kitchen. Review this total before placing your order.</p></>:requote?null:<p className="fine">Press Pay to sign in and get the final bill, including tax and delivery. You will review it before placing the order.</p>}{canLater?<div className="pay-choice" role="radiogroup" aria-label="How would you like to pay?"><p className="label">How would you like to pay?</p>{([["online","Pay now","UPI or card"],["pay_at_delivery","Pay at delivery","Pay online when the rider is on the way. No cash."]] as const).map(([value,title,hint])=><button key={value} role="radio" aria-checked={payment===value} disabled={busy} onClick={()=>{if(payment!==value){setPayment(value);setRequote(true);}}}><span className="dot" aria-hidden="true"/><span><strong>{title}</strong><small>{hint}</small></span></button>)}</div>:validQuote&&<p className="fine">Pay online with UPI or card.</p>}{error&&<p className="error" role="alert">{error}</p>}{uncertain?<div className="note" role="status"><h3>Checking your order</h3><p>Please do not pay again. Your cart is saved while we check.</p><Link href="/orders">Check my orders</Link></div>:<button className="btn" disabled={busy} onClick={()=>void pay()}>{busy?"Checking your order…":validQuote?(input?.payment==="pay_at_delivery"?`Place order · Pay ${money(validQuote.bill.total)} later`:`Pay ${money(validQuote.bill.total)}`):"Pay · Review final bill"}</button>}<p className="fine"><a href="https://wa.me/916353593662">Need a hand? Message us.</a></p></aside></div></div>{login&&<SignIn onClose={()=>setLogin(false)} onDone={()=>{setLogin(false);void pay(true);}}/>}</Shell>;
}
export function BillRows({bill}:{bill:Bill}){return <>{([["Food",bill.food],["Tax and charges",bill.tax],["Delivery",bill.delivery],["Delivery discount",-bill.discount],["Rounding",bill.rounding]] as const).filter(([label,value])=>Number(value)!==0||label==="Food"||label==="Tax and charges").map(([label,value])=><div className="sum" key={label}><span>{label}</span><span>{money(Number(value))}</span></div>)}<div className="sum"><strong>Total</strong><strong>{money(bill.total)}</strong></div></>}
