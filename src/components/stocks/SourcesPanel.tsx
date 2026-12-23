"use client";

import { Notice, Panel, useApi } from "@/components/ui";
import type { SourceInfo } from "@/app/api/stocks/sources/route";

/** Asal tiap data, apakah resmi, kapan terakhir diperbarui, dan fitur mana yang memakainya. */
export function SourcesPanel() {
  const { data, error } = useApi<{ sources: SourceInfo[] }>("/api/stocks/sources", 5 * 60_000);
  if (error) return <Panel title="Sumber data"><Notice error>{error}</Notice></Panel>;
  if (!data) return <Panel title="Sumber data"><Notice>Memeriksa sumber...</Notice></Panel>;
  const ok = (data.sources ?? []).filter((s) => s.ok).length;
  return (
    <Panel title="Sumber data dan kesegarannya" meta={`${ok}/${data.sources.length} aktif${data.sources.some((s) => s.stale) ? ` · ${(data.sources ?? []).filter((s) => s.stale).length} terlambat` : ""}`}>
      <ul className="divide-y divide-line/70">
        {data.sources.map((s) => (
          <li key={s.id} className="flex items-start justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="font-medium">{s.name} <span className="font-normal text-fg-faint">· {s.origin}</span></p>
              <p className="text-fg-dim">{s.detail} {s.asOf ? <>Data per <span className="font-mono text-fg">{s.asOf}</span>.</> : null}</p>
              {s.stale && <p className="text-[12px] text-warn">Terlambat: {s.stale}</p>}
              {s.health && s.health.samples > 0 && (
                <p className={`text-[12px] ${s.health.state === "sehat" ? "text-fg-faint" : "text-warn"}`}>
                  Panggilan ke IDX: {s.health.state}, {Math.round((s.health.successRate ?? 0) * 100)}% berhasil dari {s.health.samples} terakhir{s.health.p50Ms != null ? `, median ${s.health.p50Ms} ms` : ""}.
                  {s.health.lastErr ? ` Galat terakhir: ${s.health.lastErr}.` : ""}
                </p>
              )}
              <p className="text-[12px] text-fg-faint">Dipakai: {s.usedBy.join(", ")}</p>
            </div>
            <span className="flex shrink-0 flex-col items-end gap-1">
              <span className={`chip ${s.ok ? "text-up" : "text-fg-faint"}`}>{s.ok ? "aktif" : "kosong"}</span>
              <span className={`chip ${s.official ? "text-tick" : "text-warn"}`}>{s.official ? "resmi" : "tidak resmi"}</span>
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
