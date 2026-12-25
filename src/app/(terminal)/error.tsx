"use client";

import { useEffect } from "react";

/** Penangkap error per halaman: menu tetap hidup, pesan ramah untuk pengguna; rincian teknis hanya masuk log. */
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[AQUANT] Halaman gagal dimuat:", error);
  }, [error]);

  return (
    <div className="p-6">
      <div className="panel max-w-xl space-y-3 p-5">
        <h2 className="text-[15px] font-semibold">Halaman ini belum bisa ditampilkan</h2>
        <p className="text-[12.5px] leading-relaxed text-fg-dim">Terjadi gangguan sementara saat memuat halaman. Menu di samping tetap bisa dipakai. Coba muat ulang, dan bila masih sama, coba lagi beberapa menit lagi.</p>
        <button type="button" onClick={reset} className="btn btn-primary">Muat ulang halaman</button>
      </div>
    </div>
  );
}
