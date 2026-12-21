"use client";

import { Bitcoin, Landmark } from "lucide-react";
import { usePathname } from "next/navigation";
import { ECO_META, ecoOfPath, type Ecosystem } from "@/lib/ecosystem";

const ICON = { crypto: Bitcoin, stocks: Landmark } as const;
const SHORT: Record<Ecosystem, string> = { crypto: "Crypto", stocks: "Stocks" };

/** Pindah ekosistem. Lewat POST /api/eco supaya pilihan tersimpan di akun, bukan sekadar pindah halaman. */
export function EcoSwitch({ compact = false }: { compact?: boolean }) {
  const current = ecoOfPath(usePathname());
  if (compact) {
    const other: Ecosystem = current === "crypto" ? "stocks" : "crypto";
    const Icon = ICON[other];
    return (
      <form action="/api/eco" method="post" className="flex justify-center">
        <input type="hidden" name="to" value={other} />
        <button type="submit" aria-label={`Pindah ke ${ECO_META[other].label}`} title={`Pindah ke ${ECO_META[other].label}`} className="grid h-10 w-10 place-items-center rounded-xl text-fg-dim outline-none transition hover:bg-raised hover:text-fg focus-visible:ring-2 focus-visible:ring-tick">
          <Icon size={19} aria-hidden />
        </button>
      </form>
    );
  }
  return (
    <div role="group" aria-label="Ekosistem" className="grid grid-cols-2 gap-1 rounded-xl border border-line-strong bg-canvas/50 p-1">
      {(["crypto", "stocks"] as const).map((eco) => {
        const Icon = ICON[eco];
        const active = eco === current;
        return (
          <form key={eco} action="/api/eco" method="post">
            <input type="hidden" name="to" value={eco} />
            <button
              type="submit"
              aria-pressed={active}
              aria-label={ECO_META[eco].label}
              className={`flex h-8 w-full items-center justify-center gap-1.5 rounded-lg text-[12px] font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-tick ${active ? "bg-raised text-fg shadow-[inset_0_0_0_1px_var(--color-line-strong)]" : "text-fg-faint hover:text-fg"}`}
            >
              <Icon size={14} aria-hidden className={active ? "text-tick" : ""} />
              {SHORT[eco]}
            </button>
          </form>
        );
      })}
    </div>
  );
}
