"use client";

import { Suspense } from "react";
import { MacroView } from "@/components/macro/MacroView";

/** Makro ala Trading Economics: pasar global, indikator 23 negara, kurva yield, kalender ekonomi. */
export default function MacroPage() {
  return (
    <Suspense>
      <div className="p-3 sm:p-4">
        <MacroView />
      </div>
    </Suspense>
  );
}
