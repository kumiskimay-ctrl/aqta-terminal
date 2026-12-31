"use client";

import { useMemo } from "react";
import { useApi } from "@/components/ui";
import type { UnifiedRow } from "@/lib/signal";

const DIR_BG = { LONG: "border-up/40 bg-up/10 text-up", SHORT: "border-down/40 bg-down/10 text-down", WAIT: "border-warn/40 bg-warn/10 text-warn" } as const;
const STATUS_TXT: Record<UnifiedRow["status"], string> = { selaras: "searah", sebagian: "sebagian searah", bertentangan: "bertentangan", netral: "netral", "data-sebagian": "data sebagian" };

interface Payload { at: number; rows: UnifiedRow[]; pending: string[]; failed: string[] }

/** Sinyal terpadu untuk daftar koin (satu permintaan). Koin yang belum selesai dihitung terisi sendiri pada putaran berikutnya. */
export function useUnifiedSignals(coins: string[]) {
  const key = useMemo(() => [...new Set(coins)].sort().join(","), [coins]);
  const { data, loading } = useApi<Payload>(key ? `/api/crypto/signals?coins=${key}` : null, 30_000);
  const map = useMemo(() => Object.fromEntries((data?.rows ?? []).map((r) => [r.coin, r])) as Record<string, UnifiedRow>, [data]);
  return { map, loading, pending: data?.pending.length ?? 0, failed: new Set(data?.failed ?? []) };
}

/** Chip verdict terpadu: LONG/SHORT/WAIT, dengan keselarasan di bawahnya. */
export function UnifiedChip({ row, loading, failed }: { row?: UnifiedRow; loading?: boolean; failed?: boolean }) {
  if (!row) return <span className="text-[11.5px] text-fg-faint">{failed ? "tidak tersedia" : loading ? "menghitung…" : "…"}</span>;
  return (
    <span className="flex flex-col items-start gap-0.5" title={row.headline}>
      <span className={`inline-block rounded-full border px-2.5 py-0.5 font-mono text-[12px] font-bold ${DIR_BG[row.final]}`}>{row.final}</span>
      <span className="text-[10.5px] text-fg-faint">
        {row.final === "WAIT" && row.lean !== "WAIT" ? `condong ${row.lean === "LONG" ? "naik" : "turun"} · ` : ""}
        {STATUS_TXT[row.status]}
        {row.confidence != null ? ` · ${row.confidence}/100` : ""}
      </span>
    </span>
  );
}
