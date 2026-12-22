"use client";

import type { ReactNode } from "react";
import type { QuantResult } from "@/lib/stocks/quant";
import { rp, sign, toneCls } from "./shared";

const f = (x: number | null | undefined, d = 1) => (x == null || !Number.isFinite(x) ? "–" : x.toFixed(d));
const pc = (x: number | null | undefined, d = 1) => (x == null || !Number.isFinite(x) ? "–" : `${(x * 100).toFixed(d)}%`);
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/** Warna menurut nilai 0–1 (0 = buruk, 1 = baik). */
const scoreTone = (r: number) => (r >= 0.66 ? "text-up" : r >= 0.4 ? "text-warn" : "text-down");
const scoreBg = (r: number) => (r >= 0.66 ? "bg-up" : r >= 0.4 ? "bg-warn" : "bg-down");

export function Section({ title, hint, children }: { title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="mb-2 flex flex-wrap items-baseline gap-x-3">
        <h3 className="text-[12px] font-semibold uppercase tracking-wider text-fg-dim">{title}</h3>
        {hint && <span className="text-[12px] text-fg-faint">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

export function Tile({ label, value, sub, tone, hint, children }: { label: string; value: ReactNode; sub?: ReactNode; tone?: string; hint?: string; children?: ReactNode }) {
  return (
    <div title={hint} className="min-w-0 rounded-2xl border border-line bg-canvas/40 p-3">
      <p className="truncate text-[11.5px] text-fg-dim">{label}</p>
      <p className={`mt-0.5 truncate font-mono text-[17px] font-semibold leading-tight ${tone ?? ""}`}>{value}</p>
      {sub && <p className="mt-0.5 truncate text-[11px] text-fg-faint">{sub}</p>}
      {children}
    </div>
  );
}

/** Batang berskala dengan penanda posisi dan zona warna. */
function Meter({ pos, zones, labels }: { pos: number | null; zones?: { to: number; cls: string }[]; labels?: [string, string] }) {
  const z = zones ?? [{ to: 1, cls: "bg-raised" }];
  let from = 0;
  return (
    <div className="mt-2">
      <div className="relative h-1.5 overflow-hidden rounded-full bg-raised">
        {z.map((s, i) => { const w = (s.to - from) * 100; const l = from * 100; from = s.to; return <span key={i} className={`absolute top-0 h-full opacity-60 ${s.cls}`} style={{ left: `${l}%`, width: `${w}%` }} />; })}
        {pos != null && <span className="absolute top-1/2 h-3 w-1 -translate-x-1/2 -translate-y-1/2 rounded bg-fg" style={{ left: `${clamp(pos) * 100}%` }} />}
      </div>
      {labels && <div className="mt-0.5 flex justify-between text-[10px] text-fg-faint"><span>{labels[0]}</span><span>{labels[1]}</span></div>}
    </div>
  );
}

function ScoreRing({ total }: { total: number }) {
  const r = 34, c = 2 * Math.PI * r, v = clamp(total / 100);
  return (
    <div className="relative h-[88px] w-[88px] shrink-0" role="img" aria-label={`Skor kuantitatif ${total} dari 100`}>
      <svg viewBox="0 0 88 88" className="h-full w-full -rotate-90">
        <circle cx="44" cy="44" r={r} fill="none" strokeWidth="8" className="stroke-raised" />
        <circle cx="44" cy="44" r={r} fill="none" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${c * v} ${c}`} className={v >= 0.66 ? "stroke-up" : v >= 0.4 ? "stroke-warn" : "stroke-down"} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center"><span className={`font-mono text-[22px] font-bold leading-none ${scoreTone(v)}`}>{total}</span><span className="text-[10px] text-fg-faint">/100</span></div>
    </div>
  );
}

const regimeCls = (r: string) => (r.startsWith("Uptrend") ? "border-up/40 bg-up/10 text-up" : r.startsWith("Downtrend") ? "border-down/40 bg-down/10 text-down" : "border-warn/40 bg-warn/10 text-warn");

export function QuantBody({ q, chart, notes }: { q: QuantResult; chart?: ReactNode; notes: string[] }) {
  const rets = [["1 hari", q.ret.d1], ["1 minggu", q.ret.w1], ["1 bulan", q.ret.m1], ["3 bulan", q.ret.m3], ["6 bulan", q.ret.m6], ["1 tahun", q.ret.y1]] as const;
  const maxAbs = Math.max(0.05, ...rets.map(([, v]) => Math.abs(v ?? 0)));
  const rsi = q.rsi14;
  const cmf = q.flow?.cmf20 ?? null;
  const mfi = q.flow?.mfi14 ?? null;
  const flowCls = q.flow ? (/akumulasi|beli/i.test(q.flow.verdict) ? "border-up/40 bg-up/10 text-up" : /distribusi|jual/i.test(q.flow.verdict) ? "border-down/40 bg-down/10 text-down" : "border-warn/40 bg-warn/10 text-warn") : "";
  const ma = [["SMA 20", q.sma20], ["SMA 50", q.sma50], ["SMA 200", q.sma200]] as const;

  return (
    <div className="space-y-6 p-4">
      {q.score && (
        <div className="flex flex-col gap-4 rounded-2xl border border-line bg-canvas/40 p-4 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6">
          <ScoreRing total={q.score.total} />
          <div className="min-w-0 flex-1 sm:min-w-[12rem]">
            <p className="text-[13px] font-semibold">Skor kuantitatif</p>
            <p className="text-[12px] text-fg-faint">Aturan transparan dari harga dan volume, bukan prediksi.</p>
            <span className={`mt-2 inline-block rounded-full border px-2.5 py-0.5 text-[12px] font-medium ${regimeCls(q.regime)}`}>{q.regime}</span>
          </div>
          <ul className="grid w-full min-w-0 grid-cols-1 flex-[2] gap-x-6 gap-y-2 sm:min-w-[16rem] sm:grid-cols-2">
            {q.score.parts.map((p) => {
              const r = p.pts / p.max;
              return (
                <li key={p.name} title={p.why} className="text-[12.5px]">
                  <div className="flex justify-between"><span className="font-medium">{p.name}</span><span className={`font-mono ${scoreTone(r)}`}>{Math.round(p.pts)}/{p.max}</span></div>
                  <div className="mt-1 h-1.5 rounded-full bg-raised"><div className={`h-full rounded-full ${scoreBg(r)}`} style={{ width: `${r * 100}%` }} /></div>
                  <p className="mt-0.5 truncate text-[11px] text-fg-faint">{p.why}</p>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {chart}

      <Section title="Return">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {rets.map(([k, v]) => (
            <div key={k} className="rounded-2xl border border-line bg-canvas/40 p-3">
              <p className="text-[11.5px] text-fg-dim">{k}</p>
              <p className={`font-mono text-[17px] font-semibold ${toneCls(v)}`}>{v == null ? "–" : sign(v * 100)}</p>
              <div className="mt-2 flex h-1.5 items-center"><div className="relative h-full w-full rounded-full bg-raised">
                {v != null && <span className={`absolute top-0 h-full rounded-full ${v >= 0 ? "bg-up" : "bg-down"}`} style={v >= 0 ? { left: "50%", width: `${clamp(Math.abs(v) / maxAbs) * 50}%` } : { right: "50%", width: `${clamp(Math.abs(v) / maxAbs) * 50}%` }} />}
                <span className="absolute left-1/2 top-[-2px] h-[10px] w-px bg-fg-faint" />
              </div></div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Risiko" hint="dihitung dari riwayat harian">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <Tile label="Volatilitas (tahunan)" value={pc(q.volAnn, 0)} hint="Simpangan baku return harian × √252" tone={q.volAnn != null && q.volAnn > 0.5 ? "text-down" : q.volAnn != null && q.volAnn > 0.3 ? "text-warn" : ""}><Meter pos={q.volAnn == null ? null : q.volAnn / 1} zones={[{ to: 0.3, cls: "bg-up" }, { to: 0.5, cls: "bg-warn" }, { to: 1, cls: "bg-down" }]} labels={["rendah", "tinggi"]} /></Tile>
          <Tile label="Drawdown maks 1 thn" value={pc(q.maxDD, 0)} tone="text-down" sub={`saat ini ${pc(q.curDD, 0)}`} />
          <Tile label="VaR 95% (1 hari)" value={pc(q.var95, 1)} hint="Kerugian harian yang dilampaui 5% hari, historis" sub={`CVaR ${pc(q.cvar95, 1)}`} />
          <Tile label={`Sharpe (rf ${(q.rf * 100).toFixed(1)}%)`} value={f(q.sharpe, 2)} tone={q.sharpe == null ? "" : q.sharpe >= 1 ? "text-up" : q.sharpe < 0 ? "text-down" : "text-warn"} />
          <Tile label="Beta vs IHSG" value={f(q.beta, 2)} sub={`korelasi ${f(q.corr, 2)}`} hint="1 = bergerak searah IHSG" />
          <Tile label="Alpha tahunan" value={q.alphaAnn == null ? "–" : sign(q.alphaAnn * 100)} tone={toneCls(q.alphaAnn)} sub="di atas/bawah IHSG" />
        </div>
      </Section>

      <Section title="Teknikal">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <Tile label="Rezim tren" value={<span className={`inline-block rounded-full border px-2.5 py-0.5 font-sans text-[13px] ${regimeCls(q.regime)}`}>{q.regime}</span>} />
          <Tile label="RSI 14" value={f(rsi)} tone={rsi != null && rsi > 70 ? "text-down" : rsi != null && rsi < 30 ? "text-up" : ""} sub={rsi == null ? undefined : rsi > 70 ? "jenuh beli" : rsi < 30 ? "jenuh jual" : "netral"}>
            <Meter pos={rsi == null ? null : rsi / 100} zones={[{ to: 0.3, cls: "bg-up" }, { to: 0.7, cls: "bg-raised" }, { to: 1, cls: "bg-down" }]} labels={["0", "100"]} />
          </Tile>
          <Tile label="MACD (histogram)" value={q.macd ? `${q.macd.hist >= 0 ? "+" : ""}${q.macd.hist.toFixed(1)}` : "–"} tone={q.macd ? toneCls(q.macd.hist) : ""} sub={q.macd ? `MACD ${q.macd.macd.toFixed(1)} · sinyal ${q.macd.signal.toFixed(1)}` : undefined} />
          <Tile label="Bollinger %B" value={q.boll ? f(q.boll.pctB, 2) : "–"} hint="0 = pita bawah, 1 = pita atas" sub={q.boll ? `${f(q.boll.lower, 0)} – ${f(q.boll.upper, 0)}` : undefined}>
            <Meter pos={q.boll ? clamp(q.boll.pctB, 0, 1) : null} zones={[{ to: 0.2, cls: "bg-up" }, { to: 0.8, cls: "bg-raised" }, { to: 1, cls: "bg-down" }]} />
          </Tile>
        </div>

        <div className="mt-2 grid gap-2 lg:grid-cols-2">
          <div className="rounded-2xl border border-line bg-canvas/40 p-3">
            <div className="flex items-baseline justify-between"><p className="text-[11.5px] text-fg-dim">Rentang 52 minggu</p><p className="font-mono text-[12px] text-fg-dim">{f(q.lo52, 0)} – {f(q.hi52, 0)}</p></div>
            <Meter pos={q.pos52} zones={[{ to: 0.33, cls: "bg-down" }, { to: 0.66, cls: "bg-warn" }, { to: 1, cls: "bg-up" }]} labels={["terendah", "tertinggi"]} />
            <p className="mt-1 text-[12.5px]">Harga di <b className="font-mono">{pc(q.pos52, 0)}</b> dari rentang · jarak ke support <b className="font-mono">{q.support == null ? "–" : f(q.support, 0)}</b> · resistance <b className="font-mono">{q.resistance == null ? "–" : f(q.resistance, 0)}</b></p>
          </div>
          <div className="rounded-2xl border border-line bg-canvas/40 p-3">
            <p className="text-[11.5px] text-fg-dim">Harga vs rata-rata bergerak</p>
            <ul className="mt-1 grid grid-cols-3 gap-2">
              {ma.map(([k, v]) => {
                const diff = v ? q.price / v - 1 : null;
                return <li key={k}><p className="text-[11px] text-fg-faint">{k}</p><p className="font-mono text-[14px] font-semibold">{f(v, 0)}</p><p className={`font-mono text-[11.5px] ${toneCls(diff)}`}>{diff == null ? "–" : sign(diff * 100)}</p></li>;
              })}
            </ul>
            <p className="mt-1 text-[11.5px] text-fg-faint" title="Jarak harga dari SMA200 dalam simpangan baku">Z-score vs SMA200: <b className="font-mono text-fg-dim">{f(q.z200, 2)}</b> · ATR 14: <b className="font-mono text-fg-dim">{q.atr14 == null ? "–" : `${q.atr14.toFixed(0)} (${pc(q.atrPct)})`}</b> · Nilai transaksi 20 hari: <b className="font-mono text-fg-dim">{rp(q.avgValue20)}</b></p>
          </div>
        </div>
      </Section>

      {q.flow && (
        <Section title="Tekanan beli/jual" hint="perkiraan dari harga dan volume harian, bukan data investor asing">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <Tile label="Kesimpulan" value={<span className={`inline-block rounded-full border px-2.5 py-0.5 font-sans text-[13px] ${flowCls}`}>{q.flow.verdict}</span>} />
            <Tile label="CMF 20 hari" value={f(cmf, 2)} tone={toneCls(cmf)} hint="Chaikin Money Flow: −1 sampai +1">
              <Meter pos={cmf == null ? null : (clamp(cmf, -1, 1) + 1) / 2} zones={[{ to: 0.4, cls: "bg-down" }, { to: 0.6, cls: "bg-raised" }, { to: 1, cls: "bg-up" }]} labels={["−1 jual", "+1 beli"]} />
            </Tile>
            <Tile label="MFI 14" value={f(mfi, 0)} hint="Money Flow Index 0–100" tone={mfi != null && mfi < 20 ? "text-down" : mfi != null && mfi > 80 ? "text-up" : ""}>
              <Meter pos={mfi == null ? null : mfi / 100} zones={[{ to: 0.2, cls: "bg-down" }, { to: 0.8, cls: "bg-raised" }, { to: 1, cls: "bg-up" }]} labels={["0", "100"]} />
            </Tile>
            <Tile label="Volume naik/turun (20 hari)" value={f(q.flow.upDownVol20, 2)} hint="Di atas 1 = volume lebih besar pada hari naik" sub={`Divergensi: ${q.flow.divergence === "bullish" ? "bullish" : q.flow.divergence === "bearish" ? "bearish" : "tidak ada"}`} tone={q.flow.upDownVol20 != null && q.flow.upDownVol20 < 0.8 ? "text-down" : q.flow.upDownVol20 != null && q.flow.upDownVol20 > 1.2 ? "text-up" : ""} />
          </div>
          {q.flow.why.length > 0 && <ul className="mt-2 flex flex-wrap gap-2">{q.flow.why.map((w) => <li key={w} className="rounded-lg border border-line bg-canvas/40 px-2.5 py-1 text-[12px] text-fg-dim">{w}</li>)}</ul>}
        </Section>
      )}

      {notes.map((n) => <p key={n} className="text-[12px] text-warn">! {n}</p>)}
    </div>
  );
}
