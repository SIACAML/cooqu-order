import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import "@/modules/ordering/ordering.css";
import { OrderingProvider } from "@/modules/ordering/context";
import { ProgressBar } from '@lexz451/next-nprogress';
import { QueryProvider } from "@/providers/QueryProvider";
import { GoogleAnalytics, GoogleTagManager } from '@next/third-parties/google'

import { Suspense } from "react";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

/** Android Chrome: shrink the page for the keyboard so sheets and buttons stay visible. */
export const viewport: Viewport = { width: "device-width", initialScale: 1, interactiveWidget: "resizes-content" };

export const metadata: Metadata = {
  // Relative canonical and share URLs resolve against the live domain, not the build host.
  metadataBase: new URL("https://order.cooqu.co.in"),
  title: "CooQu | Authentic Homemade Food Experiences",
  description: "CooQu connects you with talented home cooks for custom meals, catering, and theme-based dining. Discover the joy of home-cooked goodness.",
  verification: {
    google: "X11AKmhpY3QVfacgsiBSuMMVWOGoKCbJUm1Rf_dKDSM",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <GoogleTagManager gtmId="GTM-5FHRRS35" />
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <Suspense fallback={null}>
          <ProgressBar
            color="#DF0052"
            height='2px'
            options={{
              showSpinner: false,
            }}
          />
        </Suspense>
        <QueryProvider>
          <OrderingProvider>{children}</OrderingProvider>
        </QueryProvider>
        <GoogleAnalytics gaId="G-CZ9P8YQS3W" />

      </body>
    </html>
  );
}
