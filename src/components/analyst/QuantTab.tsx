"use client";

import { useEffect, useMemo, useState } from "react";
import { Notice, Panel, Pills, freshness, useApi } from "@/components/ui";
import { price } from "@/lib/format";
import { useTerminal } from "@/lib/store";
import { WhaleVerdictCard, type Confluence } from "@/components/whales/WhaleVerdictCard";
import type { quantReport } from "@/server/quant";
import type { WhaleVerdict } from "@/server/whaleIntel";

type Report = Awaited<ReturnType<typeof quantReport>> & { at: number; stale: boolean; whale: WhaleVerdict | null; confluence: Confluence };

const f = (x: number | null | undefined, d = 2) => (x == null || !Number.isFinite(x) ? "–" : x.toFixed(d));
const P = (x: number | null | undefined, d = 1) => (x == null || !Number.isFinite(x) ? "–" : `${(x * 100).toFixed(d)}%`);
const sgn = (x: number, d = 2) => `${x > 0 ? "+" : ""}${x.toFixed(d)}`;
const tone = (d: string) => (d === "LONG" ? "text-up" : d === "SHORT" ? "text-down" : "text-tick");
const pn = (x: number) => (x > 0 ? "text-up" : x < 0 ? "text-down" : "text-fg-dim");

/** Kartu angka kecil: label, nilai besar, keterangan. */
function Tile({ label, value, sub, cls = "" }: { label: string; value: string; sub?: string; cls?: string }) {
  return (
    <div className="min-w-0 rounded-2xl border border-line/40 bg-raised/40 px-3 py-2">
      <p className="truncate text-[11px] text-fg-dim">{label}</p>
      <p className={`truncate font-mono text-[16px] font-semibold ${cls}`}>{value}</p>
      {sub && <p className="truncate text-[11px] text-fg-faint">{sub}</p>}
    </div>
  );
}

/** Pengukur skor komposit z: -3..+3 dengan ambang ±threshold. */
function ScoreGauge({ score, threshold }: { score: number; threshold: number }) {
  const pos = (v: number) => `${((Math.max(-3, Math.min(3, v)) + 3) / 6) * 100}%`;
  return (
    <div className="min-w-[220px] flex-1">
      <div className="flex items-baseline justify-between">
        <p className="text-[11.5px] text-fg-dim">Skor komposit (z)</p>
        <p className={`font-mono text-[15px] font-semibold ${pn(Math.abs(score) >= threshold ? score : 0)}`}>{sgn(score)}</p>
      </div>
      <div className="relative mt-2 h-2.5 rounded-full bg-raised">
        <div className="absolute inset-y-0 rounded-l-full bg-down/15" style={{ left: 0, width: pos(-threshold) }} />
        <div className="absolute inset-y-0 rounded-r-full bg-up/15" style={{ left: pos(threshold), right: 0 }} />
        <div className="absolute inset-y-[-3px] w-px bg-line-strong" style={{ left: pos(0) }} />
        <div className="absolute top-1/2 h-4 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-fg shadow" style={{ left: pos(score) }} />
      </div>
      <div className="mt-1 flex justify-between font-mono text-[10px] text-fg-faint">
        <span>-3</span><span>SHORT &lt; -{threshold}</span><span>0</span><span>LONG &gt; +{threshold}</span><span>+3</span>
      </div>
    </div>
  );
}

/** Batang berpusat di nol: kontribusi tiap faktor ke skor. */
function FactorBars({ factors }: { factors: Report["factors"] }) {
  const max = Math.max(0.05, ...factors.map((x) => Math.abs(x.contribution)));
  return (
    <div className="space-y-2.5">
      {factors.map((x) => {
        const w = (Math.abs(x.contribution) / max) * 50;
        return (
          <div key={x.name}>
            <div className="mb-1 flex items-baseline justify-between gap-2 text-[12px]">
              <span className="truncate">{x.name}</span>
              <span className="shrink-0 font-mono text-[11px] text-fg-dim">z {sgn(x.z)} · bobot {sgn(x.weight)} · <span className={pn(x.contribution)}>{sgn(x.contribution)}</span></span>
            </div>
            <div className="relative h-2 rounded-full bg-raised">
              <div className="absolute inset-y-[-2px] left-1/2 w-px bg-line-strong" />
              <div className={`absolute inset-y-0 rounded-full ${x.contribution >= 0 ? "bg-up" : "bg-down"}`} style={x.contribution >= 0 ? { left: "50%", width: `${w}%` } : { right: "50%", width: `${w}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Kurva ekuitas kumulatif (R) dan drawdown (underwater) dari trade out-of-sample. */
function EquityChart({ series }: { series: Report["series"] }) {
  const d = useMemo(() => {
    let c = 0, pk = 0;
    const eq = [0], dd = [0];
    for (const t of series) { c += t.r; pk = Math.max(pk, c); eq.push(c); dd.push(c - pk); }
    return { eq, dd };
  }, [series]);
  if (series.length < 2) return <p className="p-4 text-fg-dim">Belum cukup trade untuk kurva ekuitas.</p>;
  const W = 600, H1 = 150, H2 = 50, n = d.eq.length - 1;
  const lo = Math.min(0, ...d.eq), hi = Math.max(0.5, ...d.eq), span = hi - lo || 1;
  const ddMin = Math.min(-0.5, ...d.dd);
  const x = (i: number) => (i / n) * W;
  const y1 = (v: number) => 6 + (1 - (v - lo) / span) * (H1 - 12);
  const y2 = (v: number) => 4 + (v / ddMin) * (H2 - 8);
  const line = d.eq.map((v, i) => `${x(i).toFixed(1)},${y1(v).toFixed(1)}`).join(" ");
  const area = `0,${y1(0)} ${line} ${W},${y1(0)}`;
  const uw = `0,${y2(0)} ${d.dd.map((v, i) => `${x(i).toFixed(1)},${y2(v).toFixed(1)}`).join(" ")} ${W},${y2(0)}`;
  const end = d.eq[n];
  return (
    <div className="p-4">
      <div className="mb-1 flex items-baseline justify-between text-[11.5px] text-fg-dim">
        <span>Ekuitas kumulatif (R)</span>
        <span className={`font-mono text-[13px] font-semibold ${pn(end)}`}>{sgn(end)}R · {n} trade</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H1}`} preserveAspectRatio="none" className="h-40 w-full" role="img" aria-label="Kurva ekuitas kumulatif dalam R">
        <line x1="0" x2={W} y1={y1(0)} y2={y1(0)} stroke="var(--color-line-strong)" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
        <polygon points={area} fill={end >= 0 ? "var(--color-up)" : "var(--color-down)"} opacity="0.12" />
        <polyline points={line} fill="none" stroke={end >= 0 ? "var(--color-up)" : "var(--color-down)"} strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
      </svg>
      <p className="mt-2 text-[11.5px] text-fg-dim">Drawdown dari puncak (R)</p>
      <svg viewBox={`0 0 ${W} ${H2}`} preserveAspectRatio="none" className="h-12 w-full" role="img" aria-label="Drawdown dalam R">
        <polygon points={uw} fill="var(--color-down)" opacity="0.35" />
        <polyline points={d.dd.map((v, i) => `${x(i).toFixed(1)},${y2(v).toFixed(1)}`).join(" ")} fill="none" stroke="var(--color-down)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      </svg>
      <p className="text-right font-mono text-[11px] text-down">maks {f(Math.min(...d.dd))}R</p>
    </div>
  );
}

/** Histogram distribusi hasil trade dalam kelipatan R. */
function RHistogram({ series }: { series: Report["series"] }) {
  const bins = useMemo(() => {
    const edges = [-Infinity, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2, Infinity];
    const labels = ["<-1.5", "-1.5", "-1", "-0.5", "0", "0.5", "1", "1.5", "≥2"];
    const c = labels.map(() => 0);
    for (const t of series) { const i = edges.findIndex((e, k) => t.r >= e && t.r < edges[k + 1]); if (i >= 0) c[i]++; }
    return labels.map((l, i) => ({ l, n: c[i], neg: i < 4 }));
  }, [series]);
  const max = Math.max(1, ...bins.map((b) => b.n));
  return (
    <div className="p-4">
      <div className="flex h-36 items-end gap-1.5">
        {bins.map((b) => (
          <div key={b.l} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <span className="font-mono text-[10px] text-fg-dim">{b.n || ""}</span>
            <div className={`w-full rounded-t ${b.neg ? "bg-down/70" : "bg-up/70"}`} style={{ height: `${(b.n / max) * 100}%`, minHeight: b.n ? 2 : 0 }} />
            <span className="font-mono text-[10px] text-fg-faint">{b.l}</span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-fg-faint">Sumbu X: hasil trade dalam R (1R = jarak ke stop loss). Ekor kiri dibatasi stop loss; ekor kanan dibatasi TP 2R.</p>
    </div>
  );
}

export function QuantTab({ coin: initialCoin }: { coin: string }) {
  const { run } = useTerminal();
  const [coin, setCoin] = useState(initialCoin);
  const [draft, setDraft] = useState("");
  useEffect(() => setCoin(initialCoin), [initialCoin]);
  const { data, error, loading } = useApi<Report>(`/api/analyst/quant?coin=${encodeURIComponent(coin)}`, 300_000);

  const s = data ? data.sameSide ?? data.stats : null;
  const proven = !!s && s.n >= 30 && s.expectancyCI[0] > 0;

  return (
    <div className="flex flex-col gap-3">
      <Panel title={`Quant Research ${coin}`} meta={`${data?.source ?? ""} · 4h · ${freshness(data, error)}`}>
        <div className="flex flex-wrap items-center gap-2 border-b border-line/70 px-4 py-2.5">
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const c = draft.trim().toUpperCase().replace(/USDT$/, "");
              if (c) { setCoin(c); run({ type: "setTicker", symbol: c }); }
              setDraft("");
            }}
          >
            <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Koin lain (SOL, PEPE…)" className="input h-8 w-44" />
            <button className="btn" type="submit">Jalankan</button>
          </form>
          <Pills options={[["BTC", "BTC"], ["ETH", "ETH"], ["SOL", "SOL"], ["BNB", "BNB"], ["XRP", "XRP"], ["DOGE", "DOGE"]]} value={coin} onChange={(c) => setCoin(c)} />
          {loading && <span className="text-[11.5px] text-fg-dim">menjalankan walk-forward…</span>}
        </div>
        {error && <Notice error>{error}</Notice>}
        {!data && !error && <Notice>Mengunduh ±3.000 candle 4h, menghitung faktor, bobot IC rolling, dan simulasi trade out-of-sample. Butuh beberapa detik…</Notice>}
        {data && (
          <div className="space-y-4 p-4">
            <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
              <div>
                <p className="text-[11.5px] text-fg-dim">Sinyal</p>
                <p className={`font-mono text-[34px] leading-none font-extrabold ${tone(data.decision)}`}>{data.decision}</p>
              </div>
              <ScoreGauge score={data.score} threshold={data.threshold} />
              <div>
                <p className="text-[11.5px] text-fg-dim">Harga</p>
                <p className="font-mono text-[18px] font-semibold">{price(data.price)}</p>
              </div>
              <div>
                <p className="text-[11.5px] text-fg-dim">Win rate historis</p>
                <p className="font-mono text-[18px] font-semibold">{data.probability == null ? "n/a" : P(data.probability, 0)}</p>
              </div>
              <div>
                <p className="text-[11.5px] text-fg-dim">Kualitas data</p>
                <p className={`font-mono text-[18px] font-semibold ${data.dataReliability >= 0.75 ? "text-up" : data.dataReliability >= 0.5 ? "text-tick" : "text-down"}`}>{P(data.dataReliability, 0)}</p>
              </div>
            </div>

            <p className="rounded-2xl border border-line/40 bg-raised/50 px-3 py-2.5 text-[13px] leading-relaxed">
              <span className={`font-semibold ${tone(data.decision)}`}>{data.sections[0][1]}</span>
              <span className="text-fg-dim"> Regime sekarang: {data.regime}.</span>
            </p>

            {data.levels ? (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
                <Tile label="Entry" value={price(data.levels.entry)} />
                <Tile label="Stop Loss (1,5×ATR)" value={price(data.levels.sl)} cls="text-down" />
                <Tile label="TP1 (1R)" value={price(data.levels.tp[0])} cls="text-up" />
                <Tile label="TP2 (2R, diuji)" value={price(data.levels.tp[1])} cls="text-up" />
                <Tile label="TP3 (3R)" value={price(data.levels.tp[2])} cls="text-up" />
                <Tile label="Ukuran posisi" value={`${f(data.levels.sizePctEquityAtRisk1, 0)}%`} sub="ekuitas @ risiko 1%" />
              </div>
            ) : (
              <p className="text-[12.5px] text-fg-dim">Tidak ada level entry: sinyal belum lolos ambang atau belum terbukti secara statistik.</p>
            )}
          </div>
        )}
      </Panel>

      {data && s && (
        <>
          <div className="grid gap-3 xl:grid-cols-3">
            <Panel title="Kontribusi faktor" meta="z × bobot IC" className="xl:col-span-1">
              <div className="space-y-4 p-4">
                <FactorBars factors={data.factors} />
                <div className="space-y-2 border-t border-line/70 pt-3 text-[12px]">
                  <p><span className="text-up">Mendukung LONG:</span> <span className="text-fg-dim">{data.sections.find(([t]) => t === "Faktor bullish")?.[1]}</span></p>
                  <p><span className="text-down">Mendukung SHORT:</span> <span className="text-fg-dim">{data.sections.find(([t]) => t === "Faktor bearish")?.[1]}</span></p>
                </div>
              </div>
            </Panel>
            <Panel title={`Kurva ekuitas out-of-sample (${data.seriesLabel})`} meta={`${s.n} trade · ${f(data.window.years, 1)} tahun`} className="xl:col-span-2">
              <EquityChart series={data.series} />
            </Panel>
          </div>

          <Panel title="Whale Intelligence" meta={data.confluence ? `konfluensi: ${data.confluence.status.replace("-", " ")}` : "tidak tersedia"}>
            {data.whale ? <WhaleVerdictCard w={data.whale} confluence={data.confluence} /> : <Notice>Data whale belum tersedia (watcher sedang pemanasan atau sumber lambat). Muat ulang beberapa saat lagi.</Notice>}
          </Panel>

          <Panel
            title="Validasi walk-forward"
            meta={<span className={proven ? "text-up" : "text-tick"}>{proven ? "ekspektansi terbukti positif" : "belum terbukti secara statistik"}</span>}
          >
            <div className="grid grid-cols-2 gap-2 p-4 sm:grid-cols-3 lg:grid-cols-6">
              <Tile label="Sampel trade" value={String(s.n)} sub={s.n < 30 ? "kurang dari 30: lemah" : "cukup"} cls={s.n < 30 ? "text-down" : ""} />
              <Tile label="Win rate" value={P(s.winRate)} sub={`CI95 ${P(s.winRateCI[0], 0)}–${P(s.winRateCI[1], 0)}`} />
              <Tile label="Ekspektansi" value={`${sgn(s.expectancyR)}R`} sub={`CI95 ${f(s.expectancyCI[0])}…${f(s.expectancyCI[1])}`} cls={pn(s.expectancyCI[0])} />
              <Tile label="Profit factor" value={f(s.profitFactor)} cls={s.profitFactor != null && s.profitFactor > 1 ? "text-up" : "text-down"} />
              <Tile label="Rata-rata W / L" value={`${f(s.avgWinR)} / ${f(s.avgLossR)}R`} />
              <Tile label="Sharpe / Sortino" value={`${f(s.sharpe)} / ${f(s.sortino)}`} sub="per tahun" />
              <Tile label="Max drawdown" value={P(s.maxDD)} sub="risiko 1% per trade" cls="text-down" />
              <Tile label="DD Monte Carlo 95%" value={P(s.mcDD95)} sub="1.000 resampling" cls="text-down" />
              <Tile label="Calmar" value={f(s.calmar)} />
              <Tile label="Brier score" value={f(s.brier, 3)} sub="acuan 0,250 (lebih kecil lebih baik)" cls={s.brier < s.brierBaseline ? "text-up" : "text-down"} />
              <Tile label="Log loss" value={f(s.logLoss, 3)} sub="acuan 0,693" cls={s.logLoss < 0.693 ? "text-up" : "text-down"} />
              <Tile label="Biaya per trade" value="0,14%" sub="fee + slippage + funding" />
            </div>
          </Panel>

          <div className="grid gap-3 xl:grid-cols-2">
            <Panel title="Distribusi hasil trade" meta="dalam R">
              <RHistogram series={data.series} />
            </Panel>
            <Panel title="Kinerja per regime" meta="semua trade out-of-sample">
              <div className="overflow-x-auto">
                <table className="w-full text-[12.5px]">
                  <thead>
                    <tr className="border-b border-line/70 text-left text-[11px] text-fg-dim">
                      <th className="px-4 py-2 font-medium">Regime</th>
                      <th className="px-2 py-2 text-right font-medium">Trade</th>
                      <th className="px-2 py-2 text-right font-medium">Win rate</th>
                      <th className="px-4 py-2 text-right font-medium">Ekspektansi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.regimeRows.map((r) => (
                      <tr key={r.regime} className={`border-b border-line/40 ${r.regime === data.regime ? "bg-raised/50" : ""}`}>
                        <td className="px-4 py-2">{r.regime}{r.regime === data.regime && <span className="chip ml-2">sekarang</span>}</td>
                        <td className="px-2 py-2 text-right font-mono">{r.n}</td>
                        <td className="px-2 py-2 text-right font-mono">{P(r.winRate, 0)}</td>
                        <td className={`px-4 py-2 text-right font-mono ${pn(r.expectancyR)}`}>{sgn(r.expectancyR)}R</td>
                      </tr>
                    ))}
                    {!data.regimeRows.length && <tr><td colSpan={4} className="px-4 py-4 text-fg-dim">Belum ada trade.</td></tr>}
                  </tbody>
                </table>
              </div>
              <p className="px-4 py-3 text-[11px] text-fg-faint">Bila regime sekarang punya ekspektansi negatif atau n kecil, perlakukan sinyal dengan ekstra hati-hati.</p>
            </Panel>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <Panel title="Positioning derivatif">
              <div className="space-y-2 p-4 text-[12.5px]">
                <div className="grid grid-cols-3 gap-2">
                  <Tile label="Harga 7h" value={P(data.ctx.chg)} cls={pn(data.ctx.chg)} />
                  <Tile label="OI 7h" value={data.ctx.oiChg == null ? "–" : P(data.ctx.oiChg)} cls={data.ctx.oiChg == null ? "" : pn(data.ctx.oiChg)} />
                  <Tile label="Funding" value={P(data.ctx.funding, 4)} sub={`${P(data.ctx.fundingApr, 0)} /thn`} />
                </div>
                <p className="leading-relaxed text-fg-dim">{data.sections.find(([t]) => t === "Positioning derivatif")?.[1]}</p>
              </div>
            </Panel>
            <Panel title="Order flow">
              <div className="space-y-2 p-4 text-[12.5px]">
                <Tile label="CVD taker 7h" value={data.ctx.cvd == null ? "–" : `${data.ctx.cvd > 0 ? "+" : ""}${(data.ctx.cvd / 1e6).toFixed(1)}M`} sub="USD, beli agresif − jual agresif" cls={data.ctx.cvd == null ? "" : pn(data.ctx.cvd)} />
                <p className="leading-relaxed text-fg-dim">{data.sections.find(([t]) => t === "Order flow")?.[1]}</p>
              </div>
            </Panel>
            <Panel title="Relatif terhadap BTC">
              <div className="space-y-2 p-4 text-[12.5px]">
                <div className="grid grid-cols-2 gap-2">
                  <Tile label="Beta vs BTC" value={f(data.ctx.beta)} sub="30 hari, return 4h" />
                  <Tile label="Kekuatan relatif 7h" value={data.ctx.rs == null ? "–" : P(data.ctx.rs)} cls={data.ctx.rs == null ? "" : pn(data.ctx.rs)} />
                </div>
                <p className="leading-relaxed text-fg-dim">Beta &gt; 1: bergerak lebih liar dari BTC. Kekuatan relatif positif: koin mengungguli BTC.</p>
              </div>
            </Panel>
          </div>

          <Panel title="Metodologi dan batasan">
            <div className="space-y-2 p-4 text-[12px] leading-relaxed text-fg-dim">
              <p><span className="text-fg">Invalidasi.</span> {data.sections.find(([t]) => t === "Invalidasi")?.[1]}</p>
              <p><span className="text-fg">Model.</span> 4 faktor (tren, momentum, taker delta, funding) di-z-score dengan jendela bergulir, lalu dibobot memakai information coefficient bergulir yang hanya memakai outcome yang sudah terealisasi, dengan penyusutan dan penalti korelasi antar faktor. Sinyal baru diambil saat skor melewati ±{data.threshold}σ.</p>
              <p><span className="text-fg">Simulasi.</span> Entry di open candle berikutnya, SL 1,5×ATR, TP 2R, batas tahan 48 jam, tanpa posisi tumpang tindih. Bila SL dan TP tersentuh di candle yang sama, SL dihitung lebih dulu. Biaya 0,07% per sisi ditambah funding yang benar-benar dibayar.</p>
              <p><span className="text-fg">Belum tercakup.</span> {data.sections.find(([t]) => t === "Belum tercakup")?.[1]} Survivorship bias tidak dikoreksi. Hasil historis bukan jaminan.</p>
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
