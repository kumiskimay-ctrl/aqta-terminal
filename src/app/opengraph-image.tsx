import { ImageResponse } from "next/og";

export const alt = "AQUANT CORE: terminal riset kripto dan saham Indonesia";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Gambar pratinjau saat tautan dibagikan (WhatsApp, Instagram, X). Tanpa font eksternal supaya build tidak bergantung jaringan. */
export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 80, background: "linear-gradient(135deg,#0b0e11 0%,#0c2a20 100%)", color: "#f1f5f3" }}>
        <div style={{ display: "flex", fontSize: 34, fontWeight: 800, letterSpacing: 6, color: "#00e68a" }}>AQUANT CORE</div>
        <div style={{ display: "flex", marginTop: 28, fontSize: 70, fontWeight: 800, lineHeight: 1.08 }}>Terminal riset kripto dan saham Indonesia</div>
        <div style={{ display: "flex", marginTop: 28, fontSize: 30, color: "#9aa7a1" }}>Sinyal dengan alasan, bukti, dan batas risiko. Mulai Rp50.000/bulan.</div>
        <div style={{ display: "flex", marginTop: 48, fontSize: 26, color: "#00e68a" }}>aquantcore.com</div>
      </div>
    ),
    size,
  );
}
