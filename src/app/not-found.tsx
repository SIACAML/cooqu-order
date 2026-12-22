import Link from "next/link";
import { Shell } from "@/modules/ordering/ui";
export const metadata={title:"Page not found | CooQu",robots:{index:false,follow:true}};
export default function NotFound(){
 return <Shell><div className="wrap empty not-found"><p className="eyebrow">404</p><h1>We could not find that page</h1><p>The kitchen or page may have moved. Home kitchens near you are a tap away.</p><Link href="/" className="btn">Find a home cook</Link><Link href="/custom-order" className="text-button">Or ask cooks for a dish</Link></div></Shell>;
}
