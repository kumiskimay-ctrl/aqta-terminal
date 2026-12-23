"use client";

import { Suspense } from "react";
import { PageIntro } from "@/components/ui";
import { MacroView } from "@/components/macro/MacroView";

/** Makro ala Trading Economics: pasar global, indikator 23 negara, kurva yield, kalender ekonomi. */
export default function MacroPage() {
  return (
    <Suspense>
      <div className="flex flex-col gap-3 p-3 sm:p-4">
        <PageIntro title="Makro global" what="Kondisi ekonomi dunia yang menggerakkan pasar: indeks saham, suku bunga, kurva yield, dan kalender ekonomi." read="Suku bunga naik biasanya menekan aset berisiko termasuk kripto; cek kalender sebelum rilis data penting." />
        <MacroView />
      </div>
    </Suspense>
  );
}
