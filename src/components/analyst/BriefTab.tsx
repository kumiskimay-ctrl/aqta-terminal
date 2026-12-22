"use client";

import { Notice, Panel, freshness, useApi } from "@/components/ui";
import { price, timeWib } from "@/lib/format";
import type { BriefData } from "@/server/brief";

const usdM = (n: number) => `${n >= 0 ? "+" : "−"}$${(Math.abs(n) / 1e6).toFixed(1)}M`;

type Asset = NonNullable<BriefData["market"]["btc"]>;

function AssetCard({ label, a }: { label: string; a: Asset | null }) {
  const long = a?.decision === "LONG";
  const short = a?.decision === "SHORT";
  return (
    <div className="rounded-xl border border-line bg-panel p-4">
      <div className="flex items-center justify-between">
        <p className="text-[11.5px] uppercase tracking-wide text-fg-dim">{label}</p>
        {a && <span className="rounded bg-raised px-1.5 py-0.5 text-[10.5px] text-fg-dim">validitas {a.validity}</span>}
      </div>
      {a ? (
        <>
          <p className={`mt-1.5 text-[20px] font-semibold leading-tight ${long ? "text-up" : short ? "text-down" : "text-fg"}`}>
            {long ? "▲ " : short ? "▼ " : ""}{a.decision}
          </p>
          <p className="mt-0.5 font-mono text-[12px] text-fg-dim">skor {a.score}</p>
        </>
      ) : (
        <p className="mt-1.5 text-[20px] text-fg-faint">–</p>
      )}
    </div>
  );
}

/** Fear & Greed dengan batang skala 0–100 (merah = takut, hijau = serakah). */
function FngCard({ fng }: { fng: { value: number; label: string } | null }) {
  const v = fng ? Math.max(0, Math.min(100, Number(fng.value))) : null;
  return (
    <div className="rounded-xl border border-line bg-panel p-4">
      <p className="text-[11.5px] uppercase tracking-wide text-fg-dim">Fear &amp; Greed</p>
      <p className="mt-1.5 flex items-baseline gap-2">
        <span className="text-[20px] font-semibold leading-tight">{v ?? "–"}</span>
        <span className="text-[12px] text-fg-dim">{fng?.label}</span>
      </p>
      {v != null && (
        <div className="relative mt-2.5 h-1.5 rounded-full bg-gradient-to-r from-down via-warn to-up">
          <span className="absolute top-1/2 h-3 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-fg shadow" style={{ left: `${v}%` }} />
        </div>
      )}
    </div>
  );
}

function Level({ label, value, tone = "text-fg" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-lg bg-panel px-2.5 py-1.5">
      <p className="text-[10.5px] uppercase tracking-wide text-fg-faint">{label}</p>
      <p className={`font-mono text-[13px] tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}

/** Ringkasan AI real-time: kondisi pasar, peluang, whale, berita, dan risiko dalam satu layar. */
export function BriefTab({ onPick }: { onPick: (coin: string) => void }) {
  const { data, error, loading } = useApi<BriefData>("/api/analyst/brief", 120_000);
  if (error) return <Notice error>{error}</Notice>;
  if (!data) return <Notice>Menggabungkan teknikal, derivatif, whale, dan berita… (bisa 10–20 detik pertama kali)</Notice>;
  const m = data.market;
  const regimeTone = m.regime.startsWith("Risk-on") ? "up" : m.regime.startsWith("Risk-off") ? "down" : "tick";

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className={`col-span-2rounded-xl border p-4 lg:col-span-1 ${regimeTone === "up" ? "border-up/30 bg-up/8" : regimeTone === "down" ? "border-down/30 bg-down/8" : "border-tick/30 bg-tick/8"}`}>
          <p className="text-[11.5px] uppercase tracking-wide text-fg-dim">Kondisi pasar</p>
          <p className={`mt-1.5 text-[20px] font-semibold leading-tight ${regimeTone === "up" ? "text-up" : regimeTone === "down" ? "text-down" : "text-tick"}`}>{m.regime}</p>
        </div>
        <AssetCard label="BTC" a={m.btc} />
        <AssetCard label="ETH" a={m.eth} />
        <FngCard fng={m.fng} />
      </div>
      <Panel title="Kesimpulan otomatis" meta={`${freshness(data, null)}${loading ? " · memuat" : ""}`}>
        <p className="px-4 py-3 text-[13.5px] leading-relaxed">{m.summary}</p>
      </Panel>

      <div className="grid gap-3 xl:grid-cols-2">
        <Panel title="Peluang LONG / SHORT terbaik" meta="analisis penuh kandidat scanner">
          {data.picks.length === 0 ? (
            <Notice>Belum ada kandidat dengan sinyal searah di beberapa timeframe.</Notice>
          ) : (
            <div className="flex flex-col gap-2.5 p-3">
              {data.picks.map((p) => {
                const long = p.decision === "LONG";
                const conf = Math.max(0, Math.min(100, p.confidence ?? 0));
                return (
                  <button key={p.coin} type="button" onClick={() => onPick(p.coin)} className="block w-full rounded-xl border border-line bg-raised/40 p-3.5 text-left transition hover:border-line-strong hover:bg-raised/70">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        <span className="text-[15px] font-semibold">{p.coin}</span>
                        <span className={`rounded-md px-2 py-0.5 text-[11px] font-bold tracking-wide ${long ? "bg-up/15 text-up" : "bg-down/15 text-down"}`}>{long ? "▲ LONG" : "▼ SHORT"}</span>
                      </span>
                      <span className="flex items-center gap-2 text-[11.5px] text-fg-dim">
                        <span className="h-1.5 w-14 overflow-hidden rounded-full bg-line-strong/60" title={`Keyakinan ${conf}`}>
                          <span className={`block h-full rounded-full ${long ? "bg-up" : "bg-down"}`} style={{ width: `${conf}%` }} />
                        </span>
                        <span className="font-mono">{conf}</span>
                        <span className="rounded bg-panel px-1.5 py-0.5">{p.validity}</span>
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2">
                      <Level label="Entry" value={price(p.price)} />
                      <Level label="Stop loss" value={price(p.sl)} tone="text-down" />
                      <Level label="Target 1" value={price(p.tp1)} tone="text-up" />
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {p.signals.map((s) => <span key={s} className="rounded-md bg-panel px-2 py-0.5 text-[11.5px] text-fg-dim">{s}</span>)}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </Panel>
        <Panel title="Potensi pump / dump / breakout / reversal">
          {data.movers.length === 0 ? (
            <Notice>Tidak ada pergerakan tidak biasa saat ini.</Notice>
          ) : (
            <div className="divide-y divide-line/60">
              {data.movers.map((m2) => (
                <button key={m2.coin + m2.kind} type="button" onClick={() => onPick(m2.coin)} className="flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-raised/50">
                  <span className="w-14 shrink-0 text-[14px] font-semibold">{m2.coin}</span>
                  <span className="min-w-0 flex-1">
                    <span className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${/pump|naik|Breakout/.test(m2.kind) ? "bg-up/15 text-up" : "bg-down/15 text-down"}`}>{m2.kind}</span>
                    <span className="mt-1 block text-[12px] leading-snug text-fg-dim">{m2.detail}</span>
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
