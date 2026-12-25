"use client";

import Link from "next/link";
import { Notice, Panel, freshness, useApi } from "@/components/ui";
import { price } from "@/lib/format";
import type { Dir, Status } from "@/lib/consensus";
import type { ConsensusPayload } from "@/server/consensus";
import { AiResult, useAi } from "@/components/stocks/AiResult";

const DIR = { LONG: "text-up", SHORT: "text-down", WAIT: "text-warn" } as const;
const DIR_BG = { LONG: "border-up/40 bg-up/10 text-up", SHORT: "border-down/40 bg-down/10 text-down", WAIT: "border-warn/40 bg-warn/10 text-warn" } as const;
const STATUS: Record<Status, { label: string; cls: string }> = {
  selaras: { label: "Selaras", cls: "border-up/40 bg-up/10 text-up" },
  sebagian: { label: "Sebagian", cls: "border-warn/40 bg-warn/10 text-warn" },
  bertentangan: { label: "Bertentangan", cls: "border-down/40 bg-down/10 text-down" },
  netral: { label: "Netral", cls: "border-line-strong bg-raised text-fg-dim" },
  "data-sebagian": { label: "Data sebagian", cls: "border-warn/40 bg-warn/10 text-warn" },
};
const GRADE: Record<string, string> = { kuat: "Kuat", sedang: "Sedang", lemah: "Lemah", "tidak-ada": "Tanpa arah" };

function Chip({ d }: { d: Dir }) {
  return <span className={`inline-block rounded-full border px-2.5 py-0.5 font-mono text-[12.5px] font-bold ${DIR_BG[d]}`}>{d}</span>;
}

/** Verdict terpadu: satu jawaban dari teknikal (timing) dan quant (edge statistik) agar keduanya tidak saling bertabrakan. */
export function ConsensusCard({ coin, here }: { coin: string; here: "analyst" | "quant" }) {
  const { data, error, loading } = useApi<ConsensusPayload>(`/api/crypto/consensus?coin=${encodeURIComponent(coin)}`, 120_000);
  const ai = useAi();
  const c = data?.consensus;
  const showLevels = data && c && c.final !== "WAIT" && (data.tech?.levels || data.quant?.levels);

  return (
    <Panel title={`Verdict terpadu · ${coin}`} meta={data ? `teknikal + quant · ${freshness({ at: data.at, stale: false }, error)}` : loading ? "menghitung…" : ""}>
      {error && !data && <Notice error>{error}</Notice>}
      {!data && !error && <Notice>Memadukan mesin teknikal (15m–1d) dan mesin quant (horizon 5 hari)…</Notice>}
      {data && c && (
        <div className="space-y-4 p-4">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <div>
              <p className="text-[11.5px] text-fg-dim">Verdict</p>
              <p className={`font-mono text-[36px] leading-none font-extrabold ${DIR[c.final]}`}>{c.final}</p>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className={`w-fit rounded-full border px-2.5 py-0.5 text-[12px] font-semibold ${STATUS[c.status].cls}`}>{STATUS[c.status].label}</span>
              <span className="text-[12px] text-fg-dim">Tingkat: <b className="text-fg">{GRADE[c.grade]}</b>{c.confidence != null && <> · keyakinan gabungan <b className="font-mono text-fg">{c.confidence}</b>/100 <span className="text-fg-faint">(yang terendah dari keduanya)</span></>}</span>
            </div>
            {c.final === "WAIT" && c.lean !== "WAIT" && <div><p className="text-[11.5px] text-fg-dim">Condong (bukan rekomendasi)</p><Chip d={c.lean} /></div>}
          </div>
          <p className="rounded-2xl border border-line/40 bg-raised/50 px-3 py-2.5 text-[13px] leading-relaxed">{c.headline}</p>

          <div className="grid gap-2 sm:grid-cols-2">
            {([["Teknikal", "timing 15m–1d", c.engines.tech, here === "analyst" ? null : "/analyst"], ["Quant", `edge ${data.quant?.horizonDays ?? 5} hari`, c.engines.quant, here === "quant" ? null : "/quant?tab=decision"]] as const).map(([name, hz, e, href]) => (
              <div key={name} className="rounded-2xl border border-line/40 bg-canvas/40 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[12.5px] font-semibold">{name} <span className="font-normal text-fg-faint">· {hz}</span></p>
                  {e ? <Chip d={e.decision} /> : <span className="text-[12px] text-fg-faint">tidak tersedia</span>}
                </div>
                <p className="mt-1.5 text-[12px] text-fg-dim">{e?.note ?? (name === "Teknikal" ? data.errors.tech : data.errors.quant) ?? "–"}</p>
                {href && <Link href={`${href}${href.includes("?") ? "&" : "?"}coin=${data.coin}`} className="mt-1.5 inline-block text-[12px] text-tick hover:underline">Buka {name.toLowerCase()} →</Link>}
              </div>
            ))}
          </div>

          {c.context && c.context.stance !== "data kurang" && (
            <div className="rounded-xl border border-line/40 bg-canvas/40 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[12.5px] font-semibold">Keadaan sekitar <span className="font-normal text-fg-faint">· faktor di luar grafik harga</span></p>
                <span className={`rounded-full border px-2.5 py-0.5 text-[12px] font-semibold ${c.context.stance === "mendukung" ? "border-up/40 bg-up/10 text-up" : c.context.stance === "menentang" ? "border-down/40 bg-down/10 text-down" : "border-line-strong bg-raised text-fg-dim"}`}>{c.context.stance === "mendukung" ? "Mendukung" : c.context.stance === "menentang" ? "Menentang" : "Seimbang"} {c.context.dir}</span>
              </div>
              <p className="mt-1 text-[12.5px] text-fg-dim">{c.context.note}</p>
              <ul className="mt-2 space-y-1 text-[12.5px]">
                {c.context.factors.map((f) => <li key={f.name} className="text-fg-dim"><span className={f.stance === "mendukung" ? "text-up" : f.stance === "menentang" ? "text-down" : "text-fg-faint"}>{f.stance === "mendukung" ? "▲" : f.stance === "menentang" ? "▼" : "●"}</span> <b className="font-medium text-fg">{f.name}:</b> {f.text} <span className="text-fg-faint">({f.source})</span></li>)}
              </ul>
              {c.context.alternative && <p className="mt-2 text-[12px] text-fg-dim"><b className="text-fg">Skenario alternatif:</b> {c.context.alternative} <b className="text-fg">Batal bila:</b> {c.context.invalidation.join("; ")}.</p>}
            </div>
          )}

          {c.conflict && (
            <div className={`rounded-xl border p-3 text-[12.5px] leading-relaxed ${c.status === "bertentangan" ? "border-down/40 bg-down/5" : "border-warn/40 bg-warn/5"}`}>
              <p className={`mb-1 font-semibold ${c.status === "bertentangan" ? "text-down" : "text-warn"}`}>{c.status === "bertentangan" ? "Mengapa bertabrakan" : "Mengapa belum selaras"}</p>
              <p>{c.conflict}</p>
            </div>
          )}

          <div className="grid gap-3 lg:grid-cols-2">
            <div>
              <p className="mb-1 text-[12px] font-semibold text-fg-dim">Yang sebaiknya dilakukan</p>
              <ul className="list-disc space-y-1 pl-5 text-[12.5px]">{c.actions.map((a) => <li key={a}>{a}</li>)}</ul>
            </div>
            {c.reasons.length > 0 && (
              <div>
                <p className="mb-1 text-[12px] font-semibold text-fg-dim">Dasar verdict</p>
                <ul className="list-disc space-y-1 pl-5 text-[12.5px] text-fg-dim">{c.reasons.map((a) => <li key={a}>{a}</li>)}</ul>
              </div>
            )}
          </div>

          {showLevels && (
            <div className="overflow-x-auto rounded-2xl border border-line/40">
              <table className="w-full min-w-[420px] text-left text-[12.5px]">
                <thead className="text-fg-faint"><tr><th className="px-3 py-1.5 font-medium">Level ({c.final})</th><th className="px-3 py-1.5 font-medium">Teknikal (intraday)</th><th className="px-3 py-1.5 font-medium">Quant ({data.quant?.horizonDays ?? 5} hari)</th></tr></thead>
                <tbody className="divide-y divide-line/60 font-mono">
                  {([["Entry", (l: { entry: number } | null | undefined) => l && price(l.entry)], ["Stop loss", (l: { sl: number } | null | undefined) => l && price(l.sl)], ["TP2", (l: { tp: number[] } | null | undefined) => l && price(l.tp[1])]] as const).map(([k, f]) => (
                    <tr key={k}><td className="px-3 py-1.5 font-sans text-fg-dim">{k}</td><td className="px-3 py-1.5">{f(data.tech?.levels as never) ?? "–"}</td><td className="px-3 py-1.5">{f(data.quant?.levels as never) ?? "–"}</td></tr>
                  ))}
                  <tr><td className="px-3 py-1.5 font-sans text-fg-dim">Jarak stop</td><td className="px-3 py-1.5">{data.tech?.levels ? `${data.tech.levels.riskPct.toFixed(2)}%` : "–"}</td><td className="px-3 py-1.5">{data.quant?.levels ? `${data.quant.levels.slPct.toFixed(2)}%` : "–"}</td></tr>
                  <tr><td className="px-3 py-1.5 font-sans text-fg-dim">Ukuran posisi</td><td className="px-3 py-1.5 font-sans text-fg-faint">ikut Quant</td><td className="px-3 py-1.5">{data.quant?.sizing ? `${data.quant.sizing.positionPctEquity.toFixed(0)}% ekuitas (risiko ${data.quant.sizing.riskPctEquity.toFixed(2)}%)` : "–"}</td></tr>
                </tbody>
              </table>
            </div>
          )}

          {c.caveats.map((w) => <p key={w} className="text-[12px] text-warn">⚠ {w}</p>)}

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={ai.busy} onClick={() => ai.run({ kind: "crypto", coin: data.coin })} className="btn btn-primary">{ai.busy ? "Menjelaskan…" : "Jelaskan dengan AI"}</button>
            <span className="text-[11.5px] text-fg-faint">AI hanya menjelaskan; verdict ditentukan aturan di atas dan tidak bisa diubah AI. Bukan nasihat keuangan.</span>
          </div>
          <AiResult res={ai.res} busy={ai.busy} />
        </div>
      )}
    </Panel>
  );
}
