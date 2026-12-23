import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans, Space_Grotesk } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const ui = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-ui", display: "swap" });
const brand = Space_Grotesk({ subsets: ["latin"], weight: ["700"], variable: "--font-brand", display: "swap" });
const data = JetBrains_Mono({ subsets: ["latin"], variable: "--font-data", display: "swap" });

export const metadata: Metadata = {
  title: "AQUANT CORE",
  description: "Terminal riset pribadi untuk kripto, saham, dan makro.",
  appleWebApp: { capable: true, title: "AQUANT CORE", statusBarStyle: "black-translucent" },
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
    <html lang="id" className={`${ui.variable} ${data.variable} ${brand.variable}`}>
      <body>{children}</body>
    </html>
  );
}
