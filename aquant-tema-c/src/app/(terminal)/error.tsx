"use client";

import { useEffect } from "react";

/**
 * Penangkap error per halaman: sidebar dan menu tetap hidup, dan pesan error asli ditampilkan
 * (bukan layar kosong "This page couldn't load"), sehingga penyebabnya langsung terlihat.
 */
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[AQUANT LABS] Halaman gagal dimuat:", error);
  }, [error]);

  return (
    <div className="p-6">
      <div className="panel max-w-xl space-y-3 p-5">
        <h2 className="text-[15px] font-semibold">Halaman ini gagal dimuat</h2>
        <p className="text-[12.5px] text-fg-dim">Menu di samping tetap bisa dipakai. Detail teknis untuk diagnosis:</p>
        <pre className="overflow-auto rounded border border-line p-2.5 font-mono text-[11.5px] whitespace-pre-wrap">
          {error.message || "Error tanpa pesan"}
          {error.digest ? `\n\ndigest: ${error.digest}` : ""}
        </pre>
        <button type="button" onClick={reset} className="rounded border border-line px-3 py-1.5 text-[12.5px] hover:bg-white/5">
          Coba lagi
        </button>
      </div>
    </div>
  );
}
