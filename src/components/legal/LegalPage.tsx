import Link from "next/link";
import type { ReactNode } from "react";

/** Kerangka halaman publik (kebijakan privasi, ketentuan) yang bisa dibuka tanpa login. */
export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-2xl px-5 py-12 leading-relaxed">
      <Link href="/login" className="inline-flex items-center gap-2.5">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-tick to-tick-2 font-mono text-[13px] font-bold text-canvas">A</span>
        <span className="font-semibold">AQTA Terminal</span>
      </Link>
      <h1 className="mt-8 text-[26px] font-semibold tracking-tight">{title}</h1>
      <p className="mt-1 text-[12.5px] text-fg-dim">Terakhir diperbarui: {updated}</p>
      <div className="mt-6 space-y-4 text-[14px] text-fg/90 [&_h2]:mt-8 [&_h2]:text-[16px] [&_h2]:font-semibold [&_h2]:text-fg [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1.5">
        {children}
      </div>
      <footer className="mt-12 flex gap-4 border-t border-line pt-5 text-[12.5px] text-fg-dim">
        <Link href="/privacy" className="hover:text-fg">
          Kebijakan privasi
        </Link>
        <Link href="/terms" className="hover:text-fg">
          Ketentuan layanan
        </Link>
        <Link href="/login" className="hover:text-fg">
          Masuk
        </Link>
      </footer>
    </main>
  );
}
