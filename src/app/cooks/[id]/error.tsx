"use client";
import { Shell } from "@/modules/ordering/ui";
export default function ErrorPage({reset}:{reset:()=>void}){return <Shell><div className="wrap empty"><h1>The menu is taking a moment</h1><p>We could not reach this kitchen. Please try again.</p><button className="btn secondary" onClick={reset}>Try again</button></div></Shell>}
