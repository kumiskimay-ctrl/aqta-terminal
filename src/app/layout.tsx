import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const ui = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-ui", display: "swap" });
const data = JetBrains_Mono({ subsets: ["latin"], variable: "--font-data", display: "swap" });

export const SITE_URL = "https://aquantcore.com";
const DESC = "AQUANT CORE: terminal riset kripto dan saham Indonesia dalam satu akun. Satu keputusan dari analisis teknikal, statistik, dan konteks pasar, lengkap dengan alasan dan batas risikonya.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "AQUANT CORE: terminal riset kripto dan saham Indonesia", template: "%s" },
  description: DESC,
  applicationName: "AQUANT CORE",
  keywords: ["AQUANT CORE", "Aquant Core", "AquantCore", "aquant core adalah", "aquantcore", "aquantcore.com", "terminal kripto", "analisis saham", "saham IDX", "riset kripto", "analisis teknikal", "whale", "likuidasi"],
  appleWebApp: { capable: true, title: "AQUANT CORE", statusBarStyle: "black-translucent" },
  openGraph: { type: "website", siteName: "AQUANT CORE", locale: "id_ID", url: SITE_URL, title: "AQUANT CORE: terminal riset kripto dan saham Indonesia", description: DESC },
  twitter: { card: "summary_large_image", title: "AQUANT CORE", description: DESC },
  verification: process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : undefined,
  robots: { index: true, follow: true },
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
