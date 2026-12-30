import Link from "next/link";
import type { ReactNode } from "react";
import { LogoMark, LogoWordmark } from "@/components/Logo";

/** Kerangka halaman artikel publik: header ringan, isi, dan ajakan masuk di bawah. */
export function ArticleShell({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-line/30 bg-canvas/70 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-5">
          <Link href="/login" className="flex items-center gap-2.5" aria-label="AQUANT CORE, beranda"><LogoMark size={28} /><LogoWordmark size={14} /></Link>
          <nav aria-label="Menu utama" className="flex items-center gap-1 text-[13px] font-semibold">
            <Link href="/artikel" className="rounded-full px-3 py-1.5 text-fg-dim transition hover:text-fg">Artikel</Link>
            <Link href="/harga" className="rounded-full px-3 py-1.5 text-fg-dim transition hover:text-fg">Harga</Link>
            <Link href="/login" className="rounded-full bg-tick px-4 py-1.5 text-[#04130c] transition hover:brightness-110">Masuk</Link>
          </nav>
        </div>
      </header>
      {children}
      <footer className="mx-auto mt-16 max-w-5xl border-t border-line/30 px-5 py-8 text-[12px] leading-relaxed text-fg-faint">
        <p>Konten ini hanya untuk edukasi dan informasi, bukan saran investasi. Pasar kripto dan saham mengandung risiko, dan keputusan tetap di tangan Anda.</p>
        <p className="mt-3 flex flex-wrap gap-4"><Link href="/artikel" className="hover:text-fg">Artikel</Link><Link href="/harga" className="hover:text-fg">Harga</Link><Link href="/privacy" className="hover:text-fg">Kebijakan privasi</Link><Link href="/terms" className="hover:text-fg">Ketentuan layanan</Link></p>
      </footer>
    </main>
  );
}
