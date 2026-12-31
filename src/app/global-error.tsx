"use client";

import { useEffect } from "react";

/** Penangkap terakhir bila layout akar gagal. Tanpa ini pengguna melihat layar kosong bawaan Next. Gaya inline karena CSS aplikasi mungkin ikut gagal dimuat. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[AQUANT] Aplikasi gagal dimuat:", error);
  }, [error]);

  return (
    <html lang="id">
      <body style={{ margin: 0, minHeight: "100dvh", display: "grid", placeItems: "center", background: "#0b0e11", color: "#e6e8ea", fontFamily: "system-ui, sans-serif" }}>
        <div style={{ maxWidth: 380, padding: 24, textAlign: "center" }}>
          <h1 style={{ fontSize: 18, margin: "0 0 8px" }}>Aplikasi belum bisa dimuat</h1>
          <p style={{ fontSize: 13, lineHeight: 1.6, color: "#9aa3ab", margin: "0 0 16px" }}>Terjadi gangguan sementara. Coba muat ulang; bila berulang, coba beberapa menit lagi.</p>
          <button type="button" onClick={reset} style={{ background: "#00e68a", color: "#0b0e11", border: 0, borderRadius: 999, padding: "10px 22px", fontWeight: 700, cursor: "pointer" }}>Muat ulang</button>
        </div>
      </body>
    </html>
  );
}
