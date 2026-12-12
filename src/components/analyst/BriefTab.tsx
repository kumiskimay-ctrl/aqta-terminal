"use client";

import { Kpi, Notice, Panel, freshness, useApi } from "@/components/ui";
import { price, timeWib } from "@/lib/format";
import type { BriefData } from "@/server/brief";

const usdM = (n: number) => `${n >= 0 ? "+" : "−"}$${(Math.abs(n) / 1e6).toFixed(1)}M`;

/** Ringkasan AI real-time: kondisi pasar, peluang, whale, berita, dan risiko dalam satu layar. */
export function BriefTab({ onPick }: { onPick: (coin: string) => void }) {
  const { data, error, loading } = useApi<BriefData>("/api/analyst/brief", 120_000);
  if (error) return <Notice error>{error}</Notice>;
  if (!data) return <Notice>Menggabungkan teknikal, derivatif, whale, dan berita… (bisa 10–20 detik pertama kali)</Notice>;
  const m = data.market;
  const bias = (a: typeof m.btc) => (a ? `${a.decision} · skor ${a.score}` : "–");

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Kondisi pasar" value={m.regime} accent={m.regime.startsWith("Risk-on") ? "text-up" : m.regime.startsWith("Risk-off") ? "text-down" : "text-tick"} />
        <Kpi label="BTC" value={bias(m.btc)} sub={m.btc ? `validitas ${m.btc.validity}` : undefined} />
        <Kpi label="ETH" value={bias(m.eth)} sub={m.eth ? `validitas ${m.eth.validity}` : undefined} />
        <Kpi label="Fear & Greed" value={m.fng ? m.fng.value : "–"} sub={m.fng?.label} />
      </div>
      <Panel title="Kesimpulan otomatis" meta={`${freshness(data, null)}${loading ? " · memuat" : ""}`}>
        <p className="px-4 py-3 text-[13px] leading-relaxed">{m.summary}</p>
      </Panel>

      <div className="grid gap-3 xl:grid-cols-2">
        <Panel title="Peluang LONG / SHORT terbaik" meta="analisis penuh kandidat scanner">
          {data.picks.length === 0 ? (
            <Notice>Belum ada kandidat dengan sinyal searah di beberapa timeframe.</Notice>
          ) : (
            <div className="divide-y divide-line/60">
              {data.picks.map((p) => (
                <button key={p.coin} type="button" onClick={() => onPick(p.coin)} className="block w-full px-4 py-3 text-left hover:bg-raised/50">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{p.coin} <span className={p.decision === "LONG" ? "text-up" : "text-down"}>{p.decision}</span></span>
                    <span className="font-mono text-[12px] text-fg-dim">conf {p.confidence ?? "–"} · {p.validity}</span>
                  </div>
                  <p className="mt-1 font-mono text-[12px] text-fg-dim">Entry {price(p.price)} · SL {price(p.sl)} · TP1 {price(p.tp1)}</p>
                  <p className="mt-1 text-[12px] text-fg-dim">{p.signals.join(" · ")}</p>
                </button>
              ))}
            </div>
          )}
        </Panel>
        <Panel title="Potensi pump / dump / breakout / reversal">
          {data.movers.length === 0 ? (
            <Notice>Tidak ada pergerakan tidak biasa saat ini.</Notice>
          ) : (
            <div className="divide-y divide-line/60">
              {data.movers.map((m2) => (
                <button key={m2.coin + m2.kind} type="button" onClick={() => onPick(m2.coin)} className="flex w-full items-start justify-between gap-3 px-4 py-2.5 text-left hover:bg-raised/50">
                  <span className="font-semibold">{m2.coin}</span>
                  <span className="min-w-0 flex-1 text-right">
                    <span className={`text-[12px] font-semibold ${/pump|naik|Breakout/.test(m2.kind) ? "text-up" : "text-down"}`}>{m2.kind}</span>
                    <span className="block truncate text-[11.5px] text-fg-dim">{m2.detail}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </Panel>
        <Panel title="Arus whale 6 jam terakhir" meta="trade besar & posisi terdeteksi">
          <div className="grid grid-cols-2 gap-px bg-line/60">
            <div className="bg-panel p-3">
              <p className="mb-1 text-[11.5px] font-semibold text-up">Net beli terbesar</p>
              {data.accumulation.length ? data.accumulation.map((a) => <p key={a.coin} className="font-mono text-[12.5px]">{a.coin} {usdM(a.netUsd)} <span className="text-fg-faint">({a.events})</span></p>) : <p className="text-[12px] text-fg-dim">–</p>}
            </div>
            <div className="bg-panel p-3">
              <p className="mb-1 text-[11.5px] font-semibold text-down">Net jual terbesar</p>
              {data.distribution.length ? data.distribution.map((a) => <p key={a.coin} className="font-mono text-[12.5px]">{a.coin} {usdM(a.netUsd)} <span className="text-fg-faint">({a.events})</span></p>) : <p className="text-[12px] text-fg-dim">–</p>}
            </div>
          </div>
          <ul className="space-y-1 border-t border-line/70 px-4 py-3 text-[12px] text-fg-dim">
            {data.whaleNotes.map((n) => <li key={n}>• {n}</li>)}
            {!data.whaleNotes.length && <li>Belum ada aktivitas whale terdeteksi.</li>}
          </ul>
        </Panel>
        <Panel title="Sentimen berita (12 jam)" meta={`naik ${data.news.bullish} · turun ${data.news.bearish}`}>
          <ul className="divide-y divide-line/60">
            {data.news.headlines.map((h) => (
              <li key={h.url} className="px-4 py-2 text-[12.5px]">
                <a href={h.url} target="_blank" rel="noreferrer" className="hover:text-tick">{h.title}</a>
                <span className="ml-2 text-[11px] text-fg-faint">{h.source} · {timeWib(h.at)}</span>
              </li>
            ))}
            {!data.news.headlines.length && <li className="px-4 py-3 text-fg-dim">Tidak ada berita kripto baru.</li>}
          </ul>
        </Panel>
      </div>

      <Panel title="Risiko & validitas">
        <ul className="space-y-1.5 px-4 py-3 text-[12.5px]">
          {data.risks.map((r) => <li key={r} className="text-tick">⚠ {r}</li>)}
        </ul>
        <p className="border-t border-line/70 px-4 py-2.5 text-[11px] leading-relaxed text-fg-dim">
          Sumber: {Object.entries(data.sources).map(([k, v]) => `${k} ${v ? "✓" : "✗"}`).join(" · ")}. {data.disclaimer}
        </p>
      </Panel>
    </div>
  );
}
