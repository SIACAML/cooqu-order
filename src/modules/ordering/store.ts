"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Area, CartLine } from "./model";
import type { DeliveryMode } from "@/server/cooqu/types";
type State = {
 area:Area|null; lines:CartLine[]; mode:DeliveryMode; pendingOrder:number|null;
 setArea:(area:Area)=>void; setLines:(lines:CartLine[])=>void;
 setMode:(mode:DeliveryMode)=>void; setPendingOrder:(id:number|null)=>void;
};
export const useCart=create<State>()(persist(set=>({
 area:null,lines:[],mode:"delivery",pendingOrder:null,
 setArea:area=>set({area}),setLines:lines=>set({lines}),setMode:mode=>set({mode}),setPendingOrder:pendingOrder=>set({pendingOrder}),
}),{name:"cooqu-ordering-v1",skipHydration:true}));
