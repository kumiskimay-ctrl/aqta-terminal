"use client";

import { useRouter } from "next/navigation";
import { PageIntro } from "@/components/ui";
import { PlanBoard } from "@/components/plan/PlanBoard";

export default function PlanPage() {
  const router = useRouter();
  return (
    <div className="flex flex-col gap-3">
      <PageIntro
        title="Sinyal & Trade Plan"
        what="Outlook arah, sinyal beli atau tunggu, dan rencana lengkap: zona masuk, stop loss, dan target. Pilih gaya trading yang cocok denganmu (harian, swing, atau jangka panjang) dan semua level menyesuaikan."
        read="Mulai dari tab Peluang beli, klik satu baris untuk rencana lengkap. Level dihitung dari volatilitas aset itu sendiri. Ikuti stop loss; kalau harga menyentuhnya, rencana batal."
      />
      <PlanBoard initialMarket="crypto" onOpenStock={(c) => router.push(`/stocks?tab=saham&kode=${c}`)} />
    </div>
  );
}
