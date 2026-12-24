"use client";
import { DayStrip,TimeGroups,dayLabel,clock,istDay } from "./pickers";
import { Check } from "lucide-react";
import Link from "next/link";
import { useEffect,useRef,useState } from "react";
import { useQuery,useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useCart } from "./store";
import { useOrdering } from "./context";
import { Shell,Plate,Sheet } from "./ui";
import { SignIn } from "./auth";
import { money,request,event } from "./model";
import { openPayment } from "./payment";
import { Dabba } from "./motion";
import type { Offer } from "@/server/cooqu/custom";
import type { Payment } from "@/server/cooqu/checkout";

const kinds=["Dish","Catering","Snack","Bakery","Sweet dish"] as const;
const kindNote:Record<(typeof kinds)[number],string>={Dish:"A meal or a dish","Catering":"Food for a party","Snack":"Starters, chaat, tea-time",Bakery:"Cakes, breads, cookies","Sweet dish":"Mithai and desserts"};
const cuisines=["Indian","North Indian","South Indian","Punjabi","Gujarati Special","Chinese","Italian","Fast Food","Breakfast"] as const;
const units=["plate","kg","pcs","dozen","gm","ltr","ml"] as const;
/** Every half hour from 7 am to 10:30 pm; today, only times at least 2 hours away. */
function timeChoices(day:string){
 const soonest=Date.now()+2*3600000;
 return Array.from({length:32},(_,i)=>{const h=7+Math.floor(i/2),m=i%2?30:0,value=`${String(h).padStart(2,"0")}:${m?"30":"00"}`;
  return {value,label:clock(value),disabled:Date.parse(`${day}T${value}:00+05:30`)<soonest};});
}
type Mode="delivery"|"pickup";

/** Tell cooks what you want; they reply with a price. */
export function CustomRequest(){
 const router=useRouter(),area=useCart(s=>s.area),{openArea}=useOrdering(),key=useRef<string|null>(null);
 const [kind,setKind]=useState<(typeof kinds)[number]>("Dish"),[item,setItem]=useState(""),[details,setDetails]=useState(""),[cuisine,setCuisine]=useState<(typeof cuisines)[number]>("Indian"),[diet,setDiet]=useState<"veg"|"nonveg"|"egg">("veg");
 const [quantity,setQuantity]=useState("2"),[unit,setUnit]=useState<(typeof units)[number]>("plate"),[people,setPeople]=useState("2"),[date,setDate]=useState(istDay(1)),[time,setTime]=useState("13:00");
 const [modes,setModes]=useState<Mode[]>(["delivery"]),[flat,setFlat]=useState(""),[landmark,setLandmark]=useState(""),[budget,setBudget]=useState("");
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[login,setLogin]=useState(false);
 const toggle=(m:Mode)=>setModes(list=>list.includes(m)?(list.length>1?list.filter(x=>x!==m):list):[...list,m]);
 const missing=!area?"Choose your area first.":item.trim().length<2?"Say what you would like.":details.trim().length<10?"Add a few words of detail (10 letters or more).":!(Number(quantity)>0)?"Add the quantity.":!(Number(people)>=1)?"Add how many people.":modes.includes("delivery")&&flat.trim().length<2?"Add your flat or house number.":"";
 async function send(signedIn=false){
  if(busy)return;if(missing){setError(missing);return;}
  setBusy(true);setError("");
  try{
   if(!signedIn){const auth=await request<{user:unknown}>("/api/auth/session");if(!auth.user){setLogin(true);return;}}
   key.current??=crypto.randomUUID();
   const r=await request<{id:number}>("/api/custom",{key:key.current,kind,item,details,cuisine,diet,quantity:Number(quantity),unit,people:Math.round(Number(people)),date,time,modes,budget:budget?Math.round(Number(budget)):null,area,flat,landmark});
   event("custom_request",{kind});router.push(`/custom-order/${r.id}?placed=1`);
  }catch(e){setError(e instanceof Error?e.message:"Please try again.");}finally{setBusy(false);}
 }
 return <Shell><div className="wrap section co">
  <h1>Ask home cooks to make it</h1>
  <p className="lead">Tell us what you want. Cooks near you send their price, often within a few hours. You pick one and pay.</p>
  <div className="two-col"><div>
   <section><h2>What would you like?</h2><div className="options co-kinds">{kinds.map(k=><button key={k} aria-pressed={kind===k} onClick={()=>setKind(k)}>{k}<small>{kindNote[k]}</small></button>)}</div>
    <label className="field">Name of the dish<input value={item} maxLength={80} onChange={e=>setItem(e.target.value)} placeholder={kind==="Bakery"?"Chocolate truffle cake":kind==="Catering"?"Dinner for a birthday":"Paneer butter masala with rotis"}/></label>
    <label className="field">Details for the cook<textarea rows={4} value={details} maxLength={1000} onChange={e=>setDetails(e.target.value)} placeholder="Less spicy, no onion or garlic, 1 kg cake with 'Happy Birthday Riya'"/></label>
    <label className="field">Cuisine<select value={cuisine} onChange={e=>setCuisine(e.target.value as typeof cuisine)}>{cuisines.map(c=><option key={c}>{c}</option>)}</select></label>
    <div className="options co-diet" role="group" aria-label="Food type">{([["veg","Veg"],["egg","Egg"],["nonveg","Non-veg"]] as const).map(([v,l])=><button key={v} aria-pressed={diet===v} onClick={()=>setDiet(v)}>{l}</button>)}</div>
    <div className="co-row"><label className="field">Quantity<input inputMode="decimal" value={quantity} onChange={e=>setQuantity(e.target.value.replace(/[^\d.]/g,""))}/></label><label className="field">Unit<select value={unit} onChange={e=>setUnit(e.target.value as typeof unit)}>{units.map(u=><option key={u}>{u}</option>)}</select></label><label className="field">People<input inputMode="numeric" value={people} onChange={e=>setPeople(e.target.value.replace(/\D/g,""))}/></label></div>
   </section>
   <section className="section"><h2>When do you need it?</h2><p className="muted">At least 2 hours from now, so cooks can reply and cook.</p><DayStrip value={date} onChange={day=>{setDate(day);if(timeChoices(day).find(c=>c.value===time)?.disabled)setTime("");}} days={30}/><TimeGroups value={time} onChange={setTime} choices={timeChoices(date)}/>{time&&<p className="picked"><Check size={18} strokeWidth={3}/>Needed by <strong>{dayLabel(date,true)}, {clock(time)}</strong></p>}</section>
   <section className="section"><h2>Delivery or pickup</h2><p className="muted">Pick both if either works. Cooks quote for what they can do.</p><div className="options">{(["delivery","pickup"] as const).map(m=><button key={m} aria-pressed={modes.includes(m)} onClick={()=>toggle(m)}>{m==="delivery"?"Delivery":"Pickup"}<small>{m==="delivery"?"To your door":"Collect from the kitchen"}</small></button>)}</div>
    {modes.includes("delivery")&&<><label className="field">Flat or house number, building<input value={flat} onChange={e=>setFlat(e.target.value)} autoComplete="address-line1" placeholder="B-204, Sunrise Residency"/></label><label className="field">Landmark (optional)<input value={landmark} onChange={e=>setLandmark(e.target.value)} placeholder="Opposite the park"/></label></>}
    <button className="area-link" onClick={openArea}>{area?.label||"Choose your area"} · Change</button>
   </section>
  </div><aside className="panel co-side">
   <h2>Your budget</h2><label className="field">Budget in rupees (optional)<input inputMode="numeric" value={budget} onChange={e=>setBudget(e.target.value.replace(/\D/g,""))} placeholder="1500"/></label><p className="muted">Helps cooks quote. You see each price before you pay anything.</p>
   {error&&<p className="error" role="alert">{error}</p>}
   <button className="btn" disabled={busy} onClick={()=>void send()}>{busy?"Sending…":"Ask cooks for a price"}</button>
   <p className="muted small">Free to ask. Nothing is charged until you accept a price.</p>
  </aside></div>
  {login&&<SignIn onClose={()=>setLogin(false)} onDone={()=>{setLogin(false);void send(true);}}/>}
 </div></Shell>;
}

type View={id:number;status:string;waiting:boolean;closed:boolean;items:string[];offers:Offer[];canCancel:boolean};
const until=(t:string)=>{const d=new Date(t.replace(" ","T")+"+05:30");return Number.isNaN(d.getTime())?"":d.toLocaleString("en-IN",{timeZone:"Asia/Kolkata",day:"numeric",month:"short",hour:"numeric",minute:"2-digit"});};

/** The request and the prices cooks sent. Checks for new prices every 20 seconds. */
export function CustomQuotes({id}:{id:number}){
 const router=useRouter(),[note,setNote]=useState(""),[cancelling,setCancelling]=useState(false),[reason,setReason]=useState(""),[busy,setBusy]=useState(false),[cancelError,setCancelError]=useState("");
 // Background tabs do not poll (react-query default).
 const query=useQuery({queryKey:["custom",id],queryFn:()=>request<{request:View}>(`/api/custom/${id}`),refetchInterval:q=>q.state.data?.request.waiting===false?false:20000,retry:1});
 const client=useQueryClient(),received=query.data?.request.waiting?query.data.request.offers.length:0;
 // Keep the header badge and the orders list in step with what this page shows.
 useEffect(()=>{void client.invalidateQueries({queryKey:["quote-count"]});void client.invalidateQueries({queryKey:["orders"]});},[client,received]);
 const view=query.data?.request??null,error=query.error instanceof Error?query.error.message:"";
 const load=async()=>{await query.refetch();};
 async function cancel(){if(busy)return;setBusy(true);setCancelError("");try{await request(`/api/orders/${id}/cancel`,{reason});setCancelling(false);event("custom_cancelled");await load();}catch(e){setCancelError(e instanceof Error?e.message:"Please try again.");}finally{setBusy(false);}}
 async function paid(payment:Payment){const result=await openPayment(id,payment,`/api/custom/${id}/confirm`);if(result==="paid"){event("custom_paid");void client.invalidateQueries({queryKey:["quote-count"]});router.push(`/orders/${id}?placed=1`);}else{setNote("Payment not finished. If money left your account, it is being checked; otherwise pick Accept again.");void load();}}
 if(!view)return <Shell><div className="wrap section co">{error?<p className="error" role="alert">{error}</p>:<div className="skeleton co-skel" role="status" aria-label="Loading your request"/>}</div></Shell>;
 return <Shell><div className="wrap section co">
  <Link href="/orders" className="text-button">Your orders</Link>
  <h1>{view.items[0]||"Your request"}</h1><p className="muted">Request #{view.id}{view.items.length>1?` · ${view.items.slice(1).join(", ")}`:""}</p>
  {note&&<p className="notice" role="status">{note}</p>}
  {!view.waiting&&!view.closed&&<div className="co-wait"><h2>A cook has your order</h2><p className="muted">Follow it like any other order.</p><Link className="btn" href={`/orders/${view.id}`}>Track your order</Link></div>}
  {view.closed&&<div className="co-wait"><h2>{view.status==="cancel"?"You cancelled this request":"This request has closed"}</h2><p className="muted">{view.status==="cancel"?"Cooks no longer see it. Nothing was charged.":view.status==="payment_fail"?"The payment did not go through, so no cook was booked. Any amount taken goes back to your account automatically.":"No price was accepted in time. Nothing was charged."}</p><Link className="btn" href="/custom-order">Make a new request</Link></div>}
  {view.waiting&&view.offers.length===0&&<div className="co-wait"><Dabba className="co-dabba"/><h2>Waiting for prices</h2><p className="muted">Cooks near you are looking at your request. Prices appear here as they come in; this page checks by itself.</p></div>}
  {view.waiting&&view.offers.length>0&&<><h2 className="co-count">{view.offers.length} {view.offers.length===1?"price":"prices"} so far</h2><div className="co-offers">{view.offers.map(o=><Quote key={o.id} id={id} offer={o} onPay={paid} onDone={()=>{void client.invalidateQueries({queryKey:["quote-count"]});router.push(`/orders/${id}?placed=1`);}} onChanged={load}/>)}</div></>}
  {view.waiting&&view.canCancel&&<button className="text-button co-cancel" onClick={()=>setCancelling(true)}>Cancel this request</button>}
  {cancelling&&<Sheet title="Cancel this request?" onClose={()=>setCancelling(false)}><p className="muted">Cooks stop sending prices. Nothing has been charged.</p><label className="field">Reason<input autoFocus value={reason} maxLength={300} onChange={e=>setReason(e.target.value)} placeholder="Plans changed"/></label>{cancelError&&<p className="error" role="alert">{cancelError}</p>}<button className="btn" disabled={busy||reason.trim().length<3} onClick={()=>void cancel()}>{busy?"Cancelling…":"Cancel request"}</button></Sheet>}
 </div></Shell>;
}

function Quote({id,offer,onPay,onDone,onChanged}:{id:number;offer:Offer;onPay:(p:Payment)=>Promise<void>;onDone:()=>void;onChanged:()=>Promise<void>}){
 const [mode,setMode]=useState<Mode>(offer.modes[0]??"delivery"),[pay,setPay]=useState<"online"|"pay_at_delivery">("online"),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const later=offer.payLater&&mode==="delivery",payment=later?pay:"online",total=offer.totals[mode];
 async function accept(){if(busy)return;setBusy(true);setError("");try{const r=await request<{done?:true;payment?:Payment}>(`/api/custom/${id}/accept`,{offerId:offer.id,mode,payment});if(r.done){event("custom_accepted",{payment});onDone();}else if(r.payment)await onPay(r.payment);}catch(e){setError(e instanceof Error?e.message:"Please try again.");void onChanged();}finally{setBusy(false);}}
 return <article className="co-offer">
  <header><Plate src={offer.cook.photo} className="co-cook" alt=""/><div><h3>{offer.cook.name}</h3><p className="muted small">{offer.cook.rating?`★ ${offer.cook.rating.toFixed(1)} · `:""}{offer.expiresAt&&until(offer.expiresAt)?`Price valid till ${until(offer.expiresAt)}`:""}</p></div>{offer.best&&<span className="co-best">Best match</span>}</header>
  {offer.note&&<p className="cook-note"><span>Message from the cook</span>{offer.note}</p>}
  {offer.modes.length>1&&<div className="options co-small">{offer.modes.map(m=><button key={m} aria-pressed={mode===m} onClick={()=>setMode(m)}>{m==="delivery"?"Delivery":"Pickup"}</button>)}</div>}
  <div className="sum"><span>Food</span><span>{money(offer.price)}</span></div><div className="sum"><span>Tax and charges</span><span>{money(offer.tax)}</span></div>
  {mode==="delivery"&&<><div className="sum"><span>Delivery</span><span>{money(offer.delivery)}</span></div>{offer.discount>0&&<div className="sum"><span>Delivery discount</span><span>{money(-offer.discount)}</span></div>}</>}
  <div className="sum"><strong>Total</strong><strong>{money(total)}</strong></div>
  {later&&<div className="options co-small">{([["online","Pay now"],["pay_at_delivery","Pay at delivery"]] as const).map(([v,l])=><button key={v} aria-pressed={pay===v} onClick={()=>setPay(v)}>{l}</button>)}</div>}
  {error&&<p className="error" role="alert">{error}</p>}
  {offer.supported?<button className="btn" disabled={busy} onClick={()=>void accept()}>{busy?"Confirming…":payment==="online"?`Accept and pay ${money(total)}`:`Accept, pay ${money(total)} at delivery`}</button>:<p className="muted">This price can be accepted in the CooQu app.</p>}
 </article>;
}
