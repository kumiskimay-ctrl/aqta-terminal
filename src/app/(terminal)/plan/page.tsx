"use client";

import { PageIntro } from "@/components/ui";
import { PlanBoard } from "@/components/plan/PlanBoard";

export default function PlanPage() {
  return (
    <div className="flex flex-col gap-3">
      <PageIntro
        title="Sinyal & Trade Plan Kripto"
        what="Outlook arah, sinyal beli, tunggu, atau jual, dan rencana lengkap: zona masuk, stop loss, dan target untuk koin besar. Skor menimbang teknikal, funding dan open interest, tekanan pembeli vs penjual agresif, sentimen Fear & Greed, arah BTC, dan likuiditas. Pilih gaya trading (harian, swing, jangka panjang) dan bobotnya menyesuaikan."
        read="Mulai dari tab Peluang beli, klik satu baris untuk rencana lengkap, lalu baca bagian Sorotan dan peringatan. Level dihitung dari volatilitas koin itu sendiri. Ikuti stop loss; kalau harga menyentuhnya, rencana batal."
      />
      <PlanBoard initialMarket="crypto" lockMarket />
    </div>
  );
}
