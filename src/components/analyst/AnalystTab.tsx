"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Notice, Panel, Pills, freshness, useApi } from "@/components/ui";
import { price, timeWib } from "@/lib/format";
import { useTerminal } from "@/lib/store";
import dynamic from "next/dynamic";
import { LazyFallback } from "@/components/LazyFallback";
import type { ConsensusPayload } from "@/server/consensus";
import { ConsensusCard } from "./ConsensusCard";

interface TfRow {
  tf: string;
  score: number;
  rsi: number;
  notes: string[];
  supports: number[];
  resistances: number[];
  takerBuy: number | null;
}
export interface AnalysisData {
  coin: string;
  at: number;
  stale: boolean;
  source: string;
  decision: "LONG" | "SHORT" | "WAIT";
  score: number;
  confidence: number | null;
  validity: "Tinggi" | "Sedang" | "Rendah";
  price: number;
  levels: { entry: number; sl: number; tp: number[]; rr: number[]; riskPct: number } | null;
  warnings: string[];
  derivatives: { fundingPct: number; oiUsd: number | null } | null;
  tfs: TfRow[];
  scenarios: { bullish: string; bearish: string };
  invalidation: string;
  conclusion: string;
  method: string;
  limitations: string[];
}

const DecisionTab = dynamic(() => import("@/components/quant/DecisionTab").then((m) => m.DecisionTab), { loading: LazyFallback });

type Check = { name: string; ok: boolean | null; text: string };

/** Uji validitas sinyal teknikal dari sumber di luar indikator: kesepakatan antar timeframe, mesin quant, dan keadaan sekitar pasar. */
function validityChecks(a: AnalysisData, cons: ConsensusPayload | null): Check[] {
  if (a.decision === "WAIT") return [];
  const want = a.decision === "LONG" ? 1 : -1;
  const out: Check[] = [];
  const agree = a.tfs.filter((t) => t.score * want > 0).length;
  const oppose = a.tfs.filter((t) => t.score * want < 0).length;
  out.push({ name: "Kesepakatan antar timeframe", ok: oppose === 0 && agree >= 2 ? true : oppose > agree ? false : null, text: `${agree} dari ${a.tfs.length} timeframe searah, ${oppose} berlawanan.` });
  if (cons?.quant) {
    const q = cons.quant.decision;
    out.push({ name: "Bukti statistik masa lalu", ok: q === a.decision ? true : q === "WAIT" ? null : false, text: q === a.decision ? "Mesin statistik menunjuk arah yang sama." : q === "WAIT" ? "Statistik belum menemukan keunggulan yang terbukti untuk arah ini." : "Mesin statistik menunjuk arah berlawanan." });
  }
  const ctx = cons?.consensus.context;
  if (ctx && ctx.stance !== "data kurang" && ctx.dir === a.decision) {
    for (const f of ctx.factors) out.push({ name: f.name, ok: f.stance === "mendukung" ? true : f.stance === "menentang" ? false : null, text: f.text });
  } else if (ctx && ctx.stance !== "data kurang") {
    out.push({ name: "Keadaan sekitar pasar", ok: ctx.stance === "mendukung" ? true : ctx.stance === "menentang" ? false : null, text: ctx.note });
  }
  return out;
}

const tone = (d: string) => (d === "LONG" ? "text-up" : d === "SHORT" ? "text-down" : "text-tick");

/** AI Trading Analyst: rekomendasi LONG/SHORT/WAIT beserta level dan alasan, dari data pasar nyata. */
export function AnalystTab({ initialCoin }: { initialCoin: string }) {
  const { run } = useTerminal();
  const [coin, setCoin] = useState(initialCoin);
  const [draft, setDraft] = useState("");
  useEffect(() => setCoin(initialCoin), [initialCoin]);
  const { data, error, loading } = useApi<AnalysisData>(`/api/analyst/analyze?coin=${encodeURIComponent(coin)}`, 60_000);

  const { data: cons } = useApi<ConsensusPayload>(`/api/crypto/consensus?coin=${encodeURIComponent(coin)}`, 120_000);
  const checks = data ? validityChecks(data, cons ?? null) : [];
  const okN = checks.filter((c) => c.ok === true).length;
  const badN = checks.filter((c) => c.ok === false).length;

  const paperHref =
    data?.levels && data.decision !== "WAIT"
      ? `/tools?tab=paper&coin=${data.coin}&side=${data.decision}&sl=${data.levels.sl}&tp=${data.levels.tp[1]}`
      : null;

  const pickCoin = (c: string) => {
    setCoin(c);
    run({ type: "setTicker", symbol: c });
  };

  return (
    <div className="flex flex-col gap-3">
    <div className="grid gap-3 xl:grid-cols-3">
      <div className="flex flex-col gap-3 xl:col-span-2">
        <ConsensusCard coin={coin} here="analyst" />
        <Panel title={`Detail teknikal ${coin} · timing 15m–1d`} meta={`${data?.source ?? ""} · ${freshness(data, error)}`}>
          <div className="flex flex-wrap items-center gap-2 border-b border-line/70 px-4 py-2.5">
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const c = draft.trim().toUpperCase().replace(/USDT$/, "");
                if (c) {
                  setCoin(c);
                  run({ type: "setTicker", symbol: c });
                }
                setDraft("");
              }}
            >
              <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Koin lain (SOL, PEPE…)" className="input h-8 w-44" />
              <button className="btn" type="submit">Analisis</button>
            </form>
            <Pills options={[["BTC", "BTC"], ["ETH", "ETH"], ["SOL", "SOL"], ["BNB", "BNB"], ["XRP", "XRP"], ["DOGE", "DOGE"]]} value={coin} onChange={(c) => setCoin(c)} />
            {loading && <span className="text-[11.5px] text-fg-dim">menghitung…</span>}
          </div>
          {error && <Notice error>{error}</Notice>}
          {!data && !error && <Notice>Mengambil candle 15m/1h/4h/1d dan menghitung indikator…</Notice>}
          {data && (
            <div className="space-y-4 p-4">
              <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
                <div>
                  <p className="text-[11.5px] text-fg-dim">Sinyal teknikal</p>
                  <p className={`font-mono text-[34px] leading-none font-extrabold ${tone(data.decision)}`}>{data.decision}</p>
                </div>
                <div>
                  <p className="text-[11.5px] text-fg-dim">Confidence</p>
                  <p className="font-mono text-[22px] font-semibold">{data.confidence ?? "–"}{data.confidence !== null && <span className="text-[13px] text-fg-dim">/100</span>}</p>
                </div>
                <div>
                  <p className="text-[11.5px] text-fg-dim">Validitas</p>
                  <p className={`text-[15px] font-semibold ${data.validity === "Tinggi" ? "text-up" : data.validity === "Sedang" ? "text-tick" : "text-down"}`}>{data.validity}</p>
                </div>
                <div>
                  <p className="text-[11.5px] text-fg-dim">Harga</p>
                  <p className="font-mono text-[18px] font-semibold">{price(data.price)}</p>
                </div>
                {data.derivatives && (
                  <div>
                    <p className="text-[11.5px] text-fg-dim">Funding / OI</p>
                    <p className="font-mono text-[14px]">{data.derivatives.fundingPct.toFixed(4)}% · {data.derivatives.oiUsd ? `$${(data.derivatives.oiUsd / 1e6).toFixed(1)}M` : "–"}</p>
                  </div>
                )}
              </div>

              <p className="rounded-2xl border border-line/40 bg-raised/50 px-3 py-2.5 text-[13px] leading-relaxed">{data.conclusion}</p>

              {checks.length > 0 && (
                <div className="rounded-2xl border border-line/40 bg-raised/30 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[13px] font-semibold">Uji validitas sinyal · bukan hanya indikator</p>
                    <span className={`rounded-full border px-2.5 py-0.5 text-[12px] font-semibold ${badN > okN ? "border-down/40 bg-down/10 text-down" : okN > badN ? "border-up/40 bg-up/10 text-up" : "border-warn/40 bg-warn/10 text-warn"}`}>
                      {okN} mendukung · {badN} menentang · {checks.length - okN - badN} netral
                    </span>
                  </div>
                  <ul className="mt-2 space-y-1.5 text-[12.5px]">
                    {checks.map((c) => (
                      <li key={c.name} className="flex gap-2">
                        <span className={`mt-0.5 w-4 shrink-0 text-center font-bold ${c.ok === true ? "text-up" : c.ok === false ? "text-down" : "text-fg-faint"}`}>{c.ok === true ? "✓" : c.ok === false ? "✕" : "–"}</span>
                        <span className="text-fg-dim"><b className="text-fg">{c.name}.</b> {c.text}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-[11.5px] text-fg-faint">Sinyal dianggap lebih bisa dipercaya bila sumber yang berbeda (grafik, statistik, perilaku pelaku besar, keadaan pasar) menunjuk arah yang sama.</p>
                </div>
              )}

              {data.levels && (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {[
                    ["Entry", price(data.levels.entry), ""],
                    ["Stop Loss", price(data.levels.sl), "text-down"],
                    ["TP1 (1.5R)", price(data.levels.tp[0]), "text-up"],
                    ["TP2 (2.5R)", price(data.levels.tp[1]), "text-up"],
                    ["TP3 (4R)", price(data.levels.tp[2]), "text-up"],
                  ].map(([l, v, c]) => (
                    <div key={l} className="rounded-2xl border border-line/40 bg-raised/40 px-3 py-2">
                      <p className="text-[11px] text-fg-dim">{l}</p>
                      <p className={`font-mono text-[15px] font-semibold ${c}`}>{v}</p>
                    </div>
                  ))}
                </div>
              )}
              {data.levels && <p className="text-[11.5px] text-fg-dim">Jarak SL {data.levels.riskPct.toFixed(2)}% dari entry · R/R hingga TP3 = 1 : {data.levels.rr[2]}</p>}

              {data.warnings.map((w) => (
                <p key={w} className="text-[12.5px] text-tick">⚠ {w}</p>
              ))}

              <div className="grid gap-2 sm:grid-cols-2">
                <div className="rounded-xl border border-up/30 bg-up/5 p-3 text-[12.5px] leading-relaxed"><b className="text-up">Skenario bullish.</b> {data.scenarios.bullish}</div>
                <div className="rounded-xl border border-down/30 bg-down/5 p-3 text-[12.5px] leading-relaxed"><b className="text-down">Skenario bearish.</b> {data.scenarios.bearish}</div>
              </div>
              <p className="text-[12.5px]"><b>Invalidasi.</b> {data.invalidation}</p>

              <div className="flex flex-wrap gap-2">
                {paperHref && <Link href={paperHref} className="btn btn-primary">Uji di Paper Trading</Link>}
                <Link href={`/tools?tab=calc&coin=${data.coin}${data.levels ? `&entry=${data.levels.entry}&sl=${data.levels.sl}&tp=${data.levels.tp[1]}&side=${data.decision}` : ""}`} className="btn">Hitung ukuran posisi</Link>
                <Link href="/charts" className="btn">Buka chart</Link>
              </div>
            </div>
          )}
        </Panel>
      </div>

      <div className="flex flex-col gap-3">
        <Panel title="Detail per timeframe" meta={data ? `${timeWib(data.at)} WIB` : ""}>
          {!data ? (
            <Notice>{error ? "gagal" : "memuat"}</Notice>
          ) : (
            <div className="divide-y divide-line/60">
              {data.tfs.map((t) => (
                <details key={t.tf} className="px-4 py-2.5" open={t.tf === "1h"}>
                  <summary className="flex cursor-pointer items-center justify-between gap-2">
                    <span className="font-mono font-semibold">{t.tf}</span>
                    <span className={`font-mono text-[12.5px] ${t.score > 0 ? "text-up" : t.score < 0 ? "text-down" : "text-fg-dim"}`}>skor {t.score > 0 ? "+" : ""}{t.score}/10 · RSI {t.rsi}</span>
                  </summary>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-[12px] text-fg-dim">
                    {t.notes.map((n) => (
                      <li key={n}>{n}</li>
                    ))}
                  </ul>
                  {(t.supports.length > 0 || t.resistances.length > 0) && (
                    <p className="mt-2 text-[11.5px] text-fg-dim">
                      Support: {t.supports.map(price).join(", ") || "–"} · Resistance: {t.resistances.map(price).join(", ") || "–"}
                    </p>
                  )}
                </details>
              ))}
            </div>
          )}
        </Panel>
        <Panel title="Metode & batasan">
          <div className="space-y-2 p-4 text-[11.5px] leading-relaxed text-fg-dim">
            {data && <p>{data.method}</p>}
            {data?.limitations.map((l) => (
              <p key={l}>• {l}</p>
            ))}
          </div>
        </Panel>
      </div>
    </div>
    <div className="px-1 pt-1">
      <h2 className="text-[15px] font-bold">Bukti statistik dari data masa lalu</h2>
      <p className="text-[12.5px] text-fg-dim">Bagian kedua dari verdict di atas: apakah sinyal seperti ini dulu benar-benar menghasilkan, seberapa besar posisi yang wajar, dan kondisi pasar saat ini.</p>
    </div>
    <DecisionTab coin={coin} setCoin={pickCoin} embedded />
    </div>
  );
}
