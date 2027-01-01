import Link from "next/link";
import { Lock } from "lucide-react";

/** Tampil di area alat untuk akun yang belum berlangganan. Murni kerangka kosong: tidak ada angka atau data apa pun di belakangnya. */
export function LockedView() {
  return (
    <div className="relative mx-auto max-w-5xl p-4 sm:p-8">
      <div aria-hidden className="pointer-events-none select-none space-y-3 opacity-40 blur-[2px]">
        <div className="h-8 w-56 rounded-lg bg-raised" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-20 rounded-xl bg-raised" />)}</div>
        <div className="h-64 rounded-2xl bg-raised" />
        <div className="grid gap-3 sm:grid-cols-2"><div className="h-40 rounded-2xl bg-raised" /><div className="h-40 rounded-2xl bg-raised" /></div>
      </div>
      <div className="absolute inset-0 flex items-start justify-center px-4 pt-16 sm:pt-24">
        <div role="status" className="w-full max-w-sm rounded-3xl border border-tick/30 bg-panel/95 p-6 text-center shadow-2xl backdrop-blur">
          <span className="mx-auto grid size-12 place-items-center rounded-full bg-tick/15 text-tick"><Lock size={22} aria-hidden /></span>
          <h2 className="mt-4 text-lg font-bold text-fg">Alat ini terkunci</h2>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-fg-dim">Akun Anda belum berlangganan. Buka kunci untuk memakai semua alat, mulai Rp50.000 per bulan, tanpa tagihan otomatis.</p>
          <Link href="/langganan" className="mt-5 inline-flex h-11 w-full items-center justify-center rounded-full bg-tick text-[14px] font-bold text-[#04130c] transition hover:brightness-110">Buka kunci</Link>
          <Link href="/harga" className="mt-2 inline-block text-[12.5px] font-semibold text-fg-dim underline underline-offset-2 hover:text-fg">Lihat yang Anda dapat</Link>
        </div>
      </div>
    </div>
  );
}
