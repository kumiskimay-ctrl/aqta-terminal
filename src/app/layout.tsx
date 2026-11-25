import type { Metadata, Viewport } from "next";
import { Chivo_Mono, Sofia_Sans_Semi_Condensed } from "next/font/google";
import type { ReactNode } from "react";
import { TerminalShell } from "@/components/TerminalShell";
import { TerminalProvider } from "@/lib/store";
import "./globals.css";

// Sans semi-condensed untuk label, mono untuk semua yang bisa diketik atau dibandingkan.
const ui = Sofia_Sans_Semi_Condensed({
  subsets: ["latin"],
  variable: "--font-ui",
  display: "swap",
});

const data = Chivo_Mono({
  subsets: ["latin"],
  variable: "--font-data",
  display: "swap",
});

export const metadata: Metadata = {
  title: "aqta terminal",
  description: "Terminal riset pribadi untuk kripto, saham, dan makro.",
};

export const viewport: Viewport = {
  themeColor: "#0a1420",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" className={`${ui.variable} ${data.variable}`}>
      <body>
        <TerminalProvider>
          <TerminalShell>{children}</TerminalShell>
        </TerminalProvider>
      </body>
    </html>
  );
}
