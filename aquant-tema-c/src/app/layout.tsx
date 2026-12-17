import type { Metadata, Viewport } from "next";
const Geist=(_:unknown)=>({variable:"",className:""});const Geist_Mono=Geist;
import type { ReactNode } from "react";
import "./globals.css";

const ui = Geist({ subsets: ["latin"], variable: "--font-ui", display: "swap" });
const data = Geist_Mono({ subsets: ["latin"], variable: "--font-data", display: "swap" });

export const metadata: Metadata = {
  title: "AQUANT LABS",
  description: "Terminal riset pribadi untuk kripto, saham, dan makro.",
  appleWebApp: { capable: true, title: "AQUANT LABS", statusBarStyle: "black-translucent" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#0b0e11",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" className={`${ui.variable} ${data.variable}`}>
      <body>{children}</body>
    </html>
  );
}
