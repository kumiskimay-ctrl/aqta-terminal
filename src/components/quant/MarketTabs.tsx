"use client";

import { useState } from "react";
import { DataTable, Kpi, Notice, Panel, freshness, useApi, type Column } from "@/components/ui";
import type { CarryData, CarryRow, PairRow, PairScan, Availability } from "@/server/quant/market";
import type { MicroData } from "@/server/quant/micro";
import type { EventStudyData } from "@/server/quant/events";
import type { VolAnalysis } from "@/server/quant/vol";
import type { OnchainStudy } from "@/server/quant/onchain";
import { Lines, Stat, big, day, f2, fin, pc, pcPlain, tone } from "./fmt";
import { LabTab } from "./LabTab";

const price = (n: number) => (n >= 100 ? n.toFixed(2) : n >= 1 ? n.toFixed(4) : n.toPrecision(5));

/* ---------------- Stat-Arb ---------------- */
export function PairsTab() {
  const [scan, setScan] = useState<PairScan | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sel, setSel] = useState<{ a: string; b: string } | null>(null);
  const run = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch("/api/quant/pairs");
      const b = await r.json();
      if (!r.ok || b.error) throw new Error(b.error ?? "gagal");
      setScan(b);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "gagal");
    }
    setBusy(false);
  };
  const cols: Column<PairRow>[] = [
    { key: "p", label: "Pasangan (Y / X)", value: (r) => `${r.a}/${r.b}`, render: (r) => <span className="font-semibold">{r.a} / {r.b}</span>, sticky: true },
    { key: "v", label: "Tervalidasi", value: (r) => Number(r.validated), render: (r) => <span className={r.validated ? "text-up" : "text-fg-faint"}>{r.validated ? "ya" : "tidak"}</span> },
    { key: "eg", label: "τ EG (formasi)", align: "right", value: (r) => r.tauFormation, render: (r) => <span className={`font-mono ${r.egFormation ? "text-up" : ""}`}>{f2(r.tauFormation)}</span> },
    { key: "jo", label: "Johansen rank", align: "right", value: (r) => r.johansenRank, render: (r) => <span className="font-mono">{r.johansenRank}</span>, hideMobile: true },
    { key: "b", label: "β (hedge)", align: "right", value: (r) => r.beta, render: (r) => <span className="font-mono">{f2(r.beta)}</span> },
    { key: "h", label: "Half-life (hari)", align: "right", value: (r) => r.halfLife, render: (r) => <span className="font-mono">{r.halfLife == null ? "–" : f2(r.halfLife, 1)}</span> },
    { key: "tv", label: "τ validasi", align: "right", value: (r) => r.tauValidation, render: (r) => <span className="font-mono">{f2(r.tauValidation)}</span>, hideMobile: true },
    { key: "z", label: "z kini", align: "right", value: (r) => r.zNow, render: (r) => <span className={`font-mono ${Math.abs(r.zNow) >= 2 ? "text-tick" : ""}`}>{f2(r.zNow)}</span> },
  ];
  return (
    <div className="flex flex-col gap-3">
      <Panel title="Pemindai kointegrasi (Engle–Granger + Johansen + validasi OOS)" meta={scan ? `${scan.tested} pasangan · ${scan.coins.length} aset` : "14 aset likuid · 400 hari"}>
        <div className="flex flex-wrap items-center gap-3 border-b border-line/70 px-4 py-2.5">
          <button className="btn btn-primary" onClick={run} disabled={busy}>{busy ? "Memindai…" : "Pindai pasangan"}</button>
          <span className="text-[11.5px] text-fg-dim">Klik baris untuk menjalankan backtest walk-forward pasangan itu.</span>
        </div>
        {err && <Notice error>{err}</Notice>}
        {scan && <DataTable rows={scan.rows} columns={cols} rowKey={(r) => r.a + r.b} onSelect={(r) => setSel({ a: r.a, b: r.b })} initialSort={{ key: "eg", dir: 1 }} />}
        {scan && <ul className="space-y-1 border-t border-line/70 px-4 py-2.5 text-[11.5px] text-fg-dim">{scan.notes.map((n) => <li key={n}>• {n}</li>)}<li>• Half-life dari model Ornstein–Uhlenbeck pada spread jendela formasi; z kini = (spread − μ)/σ pada parameter beku.</li></ul>}
      </Panel>
      <LabTab key={sel ? sel.a + sel.b : "p"} allowed={["pairs"]} coin={sel?.a ?? "BTC"} coinB={sel?.b ?? "ETH"} autorun={!!sel} />
    </div>
  );
}

/* ---------------- Carry ---------------- */
export function CarryTab({ coin }: { coin: string }) {
  const { data, error } = useApi<CarryData>(`/api/quant/carry?coin=${encodeURIComponent(coin)}`, 60_000);
  const cols: Column<CarryRow>[] = [
    { key: "c", label: "Koin", value: (r) => r.coin, render: (r) => <span className="font-semibold">{r.coin}</span>, sticky: true },
    { key: "f", label: "Funding/periode", align: "right", value: (r) => r.fundingPct, render: (r) => <span className={`font-mono ${tone(r.fundingPct)}`}>{r.fundingPct.toFixed(4)}% <span className="text-fg-faint">/{r.intervalH}j</span></span> },
    { key: "a", label: "APR (ekstrapolasi)", align: "right", value: (r) => r.aprPct, render: (r) => <span className={`font-mono ${tone(r.aprPct)}`}>{r.aprPct.toFixed(1)}%</span> },
    { key: "b", label: "Basis vs indeks", align: "right", value: (r) => r.basisPct, render: (r) => <span className="font-mono">{r.basisPct.toFixed(3)}%</span> },
    { key: "be", label: "Balik modal (hari)", align: "right", value: (r) => r.breakevenDays, render: (r) => <span className="font-mono">{r.breakevenDays == null ? "–" : r.breakevenDays.toFixed(1)}</span>, hideMobile: true },
    { key: "v", label: "Volume 24j", align: "right", value: (r) => r.volUsd, render: (r) => <span className="font-mono">{big(r.volUsd)}</span>, hideMobile: true },
  ];
  const ps = data?.premiumStat;
  return (
    <div className="flex flex-col gap-3">
      <Panel title="Monitor funding & basis perpetual (real-time)" meta={data ? freshness({ at: data.at, stale: false }, error) : ""}>
        {error && <Notice error>{error}</Notice>}
        {!data && !error && <Notice>Memuat funding semua perpetual…</Notice>}
        {data && <DataTable rows={data.rows} columns={cols} rowKey={(r) => r.coin} initialSort={{ key: "a", dir: -1 }} />}
        {data && <ul className="space-y-1 border-t border-line/70 px-4 py-2.5 text-[11.5px] text-fg-dim">{data.notes.map((n) => <li key={n}>• {n}</li>)}<li>• Biaya masuk-keluar 4 sisi diasumsikan {data.costRoundTripBps} bps.</li></ul>}
      </Panel>
      {data && (
        <Panel title="Basis futures berjangka (kalender)" meta={`${data.dated.length} kontrak · Binance COIN-M + Deribit`}>
          {data.dated.length === 0 ? (
            <Notice>{data.datedNotes.join(" ") || "Belum ada data."}</Notice>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-[12.5px]">
                <thead className="text-fg-faint"><tr><th className="px-4 py-1.5 font-medium">Kontrak</th><th className="px-2 font-medium">Jatuh tempo</th><th className="px-2 text-right font-medium">Sisa hari</th><th className="px-2 text-right font-medium">Basis</th><th className="px-4 text-right font-medium">Basis tahunan</th></tr></thead>
                <tbody className="divide-y divide-line/60 font-mono">
                  {data.dated.map((r) => (
                    <tr key={`${r.source}:${r.contract}`}>
                      <td className="px-4 py-1.5 font-sans"><span className="font-semibold">{r.contract}</span> <span className="text-[11px] text-fg-faint">{r.source}</span></td>
                      <td className="px-2">{day(r.expiry)}</td>
                      <td className="px-2 text-right">{r.daysToExpiry.toFixed(0)}</td>
                      <td className={`px-2 text-right ${tone(r.basisPct)}`}>{r.basisPct.toFixed(2)}%</td>
                      <td className={`px-4 text-right font-semibold ${tone(r.annualizedPct)}`}>{r.annualizedPct.toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <ul className="space-y-1 border-t border-line/70 px-4 py-2.5 text-[11.5px] text-fg-dim">
            {data.datedNotes.map((n) => <li key={n}>• {n}</li>)}
            <li>• Basis tahunan = (mark ÷ indeks − 1) × 365 ÷ sisa hari: ekstrapolasi, bukan imbal hasil terjamin. Basis positif besar = pasar condong bullish/berleverage (carry cash-and-carry); negatif = backwardation.</li>
          </ul>
        </Panel>
      )}
      {ps && (
        <Panel title={`Konvergensi basis ${ps.coin} (premium index 365 hari)`}>
          <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
            <Kpi label="Premium kini" value={`${ps.nowPct.toFixed(3)}%`} sub={`z ${f2(ps.z)}`} />
            <Kpi label="Rata-rata ± SD" value={`${ps.meanPct.toFixed(3)}%`} sub={`± ${ps.sdPct.toFixed(3)}%`} />
            <Kpi label="Half-life reversi (OU)" value={ps.halfLifeDays == null ? "tidak mean-reverting" : `${ps.halfLifeDays.toFixed(1)} hari`} />
            <Kpi label="Sampel" value={`${ps.n} hari`} />
          </div>
        </Panel>
      )}
      <LabTab allowed={["carry"]} coin={coin} />
    </div>
  );
}

/* ---------------- Volatilitas & rezim ---------------- */
export function VolTab({ coin }: { coin: string }) {
  const { data, error } = useApi<{ coin: string; bars: number; first: number; vol: VolAnalysis }>(`/api/quant/vol?coin=${encodeURIComponent(coin)}`, 15 * 60_000);
  if (error) return <Notice error>{error}</Notice>;
  if (!data) return <Notice>Mengestimasi GARCH(1,1) dan rezim…</Notice>;
  const v = data.vol;
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Model" value={v.model} sub={v.garch?.note} />
        <Kpi label="Rezim volatilitas" value={v.regime} accent={v.regime === "ekstrem" ? "text-down" : v.regime === "tinggi" ? "text-tick" : "text-up"} sub={`persentil ${pc(v.percentile, 0)}`} />
        <Kpi label="Karakter pasar" value={v.trend.label} sub={`VR5 ${f2(v.trend.vr5)} (z ${f2(v.trend.vr5z)}) · ER30 ${f2(v.trend.efficiency)}`} />
        <Kpi label="ATR5 / ATR50" value={f2(v.atrRatio)} sub={v.expansion ? "ATR EXPANSION" : "normal"} accent={v.expansion ? "text-tick" : ""} />
      </div>
      <div className="grid gap-3 xl:grid-cols-2">
        <Panel title={`Ramalan volatilitas ${data.coin} (tahunan)`} meta={`${data.bars} hari · sejak ${day(data.first)}`}>
          <div className="px-4 py-2 divide-y divide-line/60">
            <Stat k="Ramalan 1 / 5 / 10 / 30 hari" v={`${pc(v.forecast.d1, 0)} / ${pc(v.forecast.d5, 0)} / ${pc(v.forecast.d10, 0)} / ${pc(v.forecast.d30, 0)}`} />
            <Stat k="Realized 7 / 30 / 90 hari" v={`${pc(v.realized.v7, 0)} / ${pc(v.realized.v30, 0)} / ${pc(v.realized.v90, 0)}`} />
            {v.garch && <Stat k="GARCH α / β / persistensi" v={`${v.garch.alpha.toFixed(3)} / ${v.garch.beta.toFixed(3)} / ${v.garch.persistence.toFixed(3)}`} />}
            {v.garch && <Stat k="Half-life guncangan vol" v={fin(v.garch.halfLifeDays) ? `${v.garch.halfLifeDays.toFixed(1)} hari` : "–"} />}
            <Stat k="Variance ratio VR(5) / VR(10)" v={`${f2(v.trend.vr5)} / ${f2(v.trend.vr10)}`} />
          </div>
          <p className="border-t border-line/70 px-4 py-2 text-[11px] text-fg-dim">VR &gt; 1 (z &gt; 1,65) = trending; VR &lt; 1 (z &lt; −1,65) = mean-reverting (uji Lo–MacKinlay, 365 hari).</p>
        </Panel>
        <Panel title="Volatility targeting">
          <div className="overflow-x-auto">
            <table className="w-full text-[12.5px]">
              <thead className="text-left text-fg-dim"><tr><th className="px-4 py-1.5">Target vol tahunan</th><th className="pr-4 text-right">Leverage / ukuran (× ekuitas)</th></tr></thead>
              <tbody>
                {v.targeting.map((t) => (
                  <tr key={t.targetVol} className="border-t border-line/60"><td className="px-4 py-1.5">{pc(t.targetVol, 0)}</td><td className="pr-4 text-right font-mono">{t.leverage.toFixed(2)}×</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-line/70 px-4 py-2 text-[11px] text-fg-dim">Leverage = target ÷ ramalan vol 5 hari (maks 3×). Rumus: w = σ_target / σ̂(t+1). Saat vol naik, ukuran otomatis turun.</p>
        </Panel>
        <Panel title="Rezim → pilihan strategi">
          <div className="space-y-2 p-4 text-[12.5px]">
            <p><b className="text-up">Cocok:</b> {v.recommended.join(" · ")}</p>
            {v.avoid.length > 0 && <p><b className="text-down">Hindari:</b> {v.avoid.join(" · ")}</p>}
            <p className="text-[11.5px] text-fg-dim">Pemetaan ini aturan umum. Kebenarannya untuk aset ini dapat diuji di tab Uji Strategi (kinerja per rezim volatilitas pada setiap laporan).</p>
          </div>
        </Panel>
      </div>
    </div>
  );
}

/* ---------------- Microstructure ---------------- */
export function MicroTab({ coin }: { coin: string }) {
  const { data: m, error } = useApi<MicroData>(`/api/quant/micro?coin=${encodeURIComponent(coin)}`, 20_000);
  if (error) return <Notice error>{error}</Notice>;
  if (!m) return <Notice>Mengambil order book dan sampel OFI (±3 detik)…</Notice>;
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Mid / microprice" value={`${price(m.mid)}`} sub={`microprice ${price(m.microprice)}`} />
        <Kpi label="Spread" value={`${m.spreadBps.toFixed(2)} bps`} />
        <Kpi label="OFI (sampel 2 detik)" value={m.ofi.normalized.toFixed(2)} accent={tone(m.ofi.normalized)} sub={m.ofi.reading} />
        <Kpi label="Kyle's λ" value={m.kyle ? `${m.kyle.lambdaBpsPerMUsd.toFixed(2)} bps/$1M` : "–"} sub={m.kyle ? `t ${m.kyle.t.toFixed(1)} · R² ${m.kyle.r2.toFixed(3)}` : undefined} />
      </div>
      <div className="grid gap-3 xl:grid-cols-2">
        <Panel title="Imbalance order book" meta={`${m.symbol} · real-time`}>
          <div className="divide-y divide-line/60">
            {m.bands.map((b) => (
              <div key={b.pct} className="flex items-center justify-between px-4 py-2 text-[12.5px]">
                <span>±{(b.pct * 100).toFixed(1)}% dari mid</span>
                <span className="font-mono">bid {big(b.bidUsd)} · ask {big(b.askUsd)} · <span className={tone(b.imbalance)}>{b.imbalance >= 0 ? "+" : ""}{(b.imbalance * 100).toFixed(0)}%</span></span>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="Market impact (slippage market order)">
          <table className="w-full text-[12.5px]">
            <thead className="text-left text-fg-dim"><tr><th className="px-4 py-1.5">Nilai order</th><th className="text-right">Beli</th><th className="pr-4 text-right">Jual</th></tr></thead>
            <tbody>
              {m.impact.map((i) => (
                <tr key={i.notional} className="border-t border-line/60">
                  <td className="px-4 py-1.5 font-mono">${big(i.notional)}</td>
                  <td className="text-right font-mono">{i.buySlipBps == null ? ">depth" : `${i.buySlipBps.toFixed(2)} bps`}</td>
                  <td className="pr-4 text-right font-mono">{i.sellSlipBps == null ? ">depth" : `${i.sellSlipBps.toFixed(2)} bps`}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="border-t border-line/70 px-4 py-2 text-[11px] text-fg-dim">Amihud illiquidity: {m.amihudBpsPerMUsd == null ? "–" : `${m.amihudBpsPerMUsd.toFixed(3)} bps per $1M volume`} (rata-rata 500 jam).</p>
        </Panel>
        <Panel title="CVD 7 hari (1 jam) vs harga" meta={m.cvd.divergence}>
          <div className="space-y-3 p-4">
            <Lines series={[{ name: "CVD kumulatif", values: m.cvd.cvd, color: "tick" }]} height={90} />
            <Lines series={[{ name: "Harga", values: m.cvd.price, color: "up" }]} height={90} />
          </div>
        </Panel>
        <Panel title="Sweep, klaster likuidasi, whale">
          <div className="space-y-3 p-4 text-[12.5px]">
            <div>
              <p className="mb-1 font-semibold">Liquidity sweep 48 jam terakhir</p>
              {m.sweeps.length ? m.sweeps.map((s) => <p key={s.t} className="font-mono text-[12px]">{new Date(s.t).toISOString().slice(5, 16).replace("T", " ")} · {s.kind} @ {price(s.level)}</p>) : <p className="text-fg-dim">Tidak ada.</p>}
            </div>
            {m.liqClusters && (
              <div>
                <p className="mb-1 font-semibold">Klaster likuidasi (estimasi)</p>
                <p className="text-[12px] text-down">Di atas: {m.liqClusters.above.map((x) => `${price(x.price)} ($${big(x.usd)})`).join(" · ") || "–"}</p>
                <p className="text-[12px] text-up">Di bawah: {m.liqClusters.below.map((x) => `${price(x.price)} ($${big(x.usd)})`).join(" · ") || "–"}</p>
                <p className="text-[11px] text-fg-dim">{m.liqClusters.note}</p>
              </div>
            )}
            {m.whale && (
              <div>
                <p className="mb-1 font-semibold">Whale (feed terminal, langsung)</p>
                <p className="font-mono text-[12px]">net 1j {m.whale.net1hUsd >= 0 ? "+" : "−"}${big(Math.abs(m.whale.net1hUsd))} · net 6j {m.whale.net6hUsd >= 0 ? "+" : "−"}${big(Math.abs(m.whale.net6hUsd))} · {m.whale.events} event</p>
              </div>
            )}
          </div>
        </Panel>
      </div>
      <ul className="space-y-1 px-1 text-[11px] text-fg-dim">{m.limitations.map((l) => <li key={l}>• {l}</li>)}</ul>
    </div>
  );
}

/* ---------------- Event study ---------------- */
export function EventsTab({ coin }: { coin: string }) {
  const { data, error } = useApi<EventStudyData>(`/api/quant/events?coin=${encodeURIComponent(coin)}`, 30 * 60_000);
  const isCm = true;
  const { data: oc, error: ocErr } = useApi<OnchainStudy>(`/api/quant/onchain?asset=${coin}`, 3 * 3_600_000);
  if (error) return <Notice error>{error}</Notice>;
  if (!data) return <Notice>Menjalankan event study (placebo 2000×, bootstrap 1000×)…</Notice>;
  const STATUS: Record<string, string> = { "real-time": "text-up", delayed: "text-tick", terbatas: "text-tick", unavailable: "text-down" };
  return (
    <div className="flex flex-col gap-3">
      <Panel title={`Event study ${data.coin}`} meta={`${data.days} hari · ${data.benchmark}`}>
        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead className="text-left text-fg-dim">
              <tr><th className="px-3 py-1.5">Kejadian</th><th className="text-right">n</th>{[1, 3, 5, 10].map((h) => <th key={h} className="text-right">CAR +{h}h</th>)}<th className="pr-3 text-right">Signifikan?</th></tr>
            </thead>
            <tbody>
              {data.results.map((r) => {
                const sig = r.stats.filter((s) => s.significant);
                return (
                  <tr key={r.id} className="border-t border-line/60 align-top">
                    <td className="px-3 py-1.5"><b>{r.name}</b><span className="block text-[11px] text-fg-dim">{r.definition}</span></td>
                    <td className="text-right font-mono">{r.events}</td>
                    {r.stats.map((s) => (
                      <td key={s.h} className={`text-right font-mono ${s.significant ? "font-bold" : ""} ${tone(s.meanCarPct)}`} title={`t=${f2(s.t)} · placebo p=${f2(s.pPlacebo, 3)} · pAdj=${f2(s.pAdj, 3)} · CI ${pcPlain(s.ciLowPct)}…${pcPlain(s.ciHighPct)} · hit ${pc(s.hitRate, 0)}`}>
                        {pcPlain(s.meanCarPct)}
                        <span className="block text-[10.5px] text-fg-faint">p={f2(s.pAdj, 2)}</span>
                      </td>
                    ))}
                    <td className={`pr-3 text-right font-semibold ${sig.length ? "text-up" : "text-fg-dim"}`}>{sig.length ? `ya (+${sig.map((s) => s.h).join(",")}h)` : "tidak"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <ul className="space-y-1 border-t border-line/70 px-4 py-2.5 text-[11.5px] text-fg-dim">
          {data.warnings.map((w) => <li key={w}>• {w}</li>)}
          {data.method.map((w) => <li key={w} className="font-mono">• {w}</li>)}
        </ul>
      </Panel>
      <div className="grid gap-3 xl:grid-cols-2">
        <Panel title="Korelasi prediktif (IC) — faktor vs return forward">
          <table className="w-full text-[12px]">
            <thead className="text-left text-fg-dim"><tr><th className="px-3 py-1.5">Variabel</th><th className="text-right">h</th><th className="text-right">IC</th><th className="text-right">t (NW)</th><th className="pr-3 text-right">Kesimpulan</th></tr></thead>
            <tbody>
              {data.correlations.map((c) => (
                <tr key={c.name + c.h} className="border-t border-line/60">
                  <td className="px-3 py-1">{c.name}</td><td className="text-right font-mono">{c.h}h</td>
                  <td className={`text-right font-mono ${tone(c.ic)}`}>{fin(c.ic) ? c.ic.toFixed(3) : "–"}</td>
                  <td className="text-right font-mono">{fin(c.t) ? c.t.toFixed(1) : "–"}</td>
                  <td className="pr-3 text-right text-[11px] text-fg-dim">{c.verdict}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
        <Panel title="IC bergulir (jendela 365 hari, h=5)" meta="stabil di atas/bawah nol = prediktif">
          <div className="space-y-3 p-4">
            {data.rollingIc.map((s) => <div key={s.name}><p className="mb-1 text-[11.5px] text-fg-dim">{s.name}</p><Lines series={[{ name: "IC", values: s.ic.map((x) => x ?? NaN), color: "tick" }]} height={60} labels={[day(s.t[0]), day(s.t[s.t.length - 1])]} /></div>)}
          </div>
        </Panel>
      </div>
      <Panel title="Whale, smart-money & on-chain: ketersediaan data">
        <ul className="divide-y divide-line/60">
          {data.onchain.map((o) => (
            <li key={o.item} className="flex items-start justify-between gap-3 px-4 py-2 text-[12px]">
              <span>{o.item}<span className="block text-[11px] text-fg-dim">{o.note}</span></span>
              <span className={`shrink-0 font-semibold ${STATUS[o.status]}`}>{o.status}</span>
            </li>
          ))}
        </ul>
        {data.whaleLive && (
          <div className="border-t border-line/70 px-4 py-3 text-[12px]">
            <p className="mb-1 font-semibold">Feed whale langsung ({data.whaleLive.eventsInBuffer} event, rentang {data.whaleLive.bufferSpanHours.toFixed(1)} jam)</p>
            <p className="font-mono text-fg-dim">{data.whaleLive.byCoin.map((c) => `${c.coin} ${c.netUsd >= 0 ? "+" : "−"}$${big(Math.abs(c.netUsd))} (${c.events})`).join(" · ") || "belum ada"}</p>
            <p className="mt-1 text-[11px] text-fg-dim">Sampel ini terlalu pendek untuk menguji nilai prediktif. Uji whale baru valid setelah ada ≥ 250 kejadian berhistori (butuh sumber data berbayar atau perekaman bertahap).</p>
          </div>
        )}
      </Panel>
      <Panel title={`On-chain berhistori ${isCm ? coin : ""} (Coin Metrics Community)`} meta={oc ? `${day(oc.from)} → ${day(oc.to)} · ${oc.days} hari` : ""}>
        {ocErr && <Notice error>{ocErr}</Notice>}
        {isCm && !oc && !ocErr && <Notice>Memuat riwayat on-chain…</Notice>}
        {oc && (
          <>
            <ul className="divide-y divide-line/60 border-b border-line/70">
              {oc.datasets.map((d) => (
                <li key={d.name} className="flex items-start justify-between gap-3 px-4 py-1.5 text-[12px]">
                  <span>{d.name}<span className="block text-[11px] text-fg-dim">{d.note}{d.firstDay ? ` · sejak ${day(d.firstDay)}` : ""}</span></span>
                  <span className={`shrink-0 font-semibold ${d.status === "tersedia" ? "text-up" : "text-down"}`}>{d.status}</span>
                </li>
              ))}
            </ul>
            <div className="overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead className="text-left text-fg-dim"><tr><th className="px-3 py-1.5">Kejadian on-chain</th><th className="text-right">n</th>{[1, 3, 5, 10].map((h) => <th key={h} className="text-right">CAR +{h}h</th>)}<th className="pr-3 text-right">Signifikan?</th></tr></thead>
                <tbody>
                  {oc.results.map((r) => {
                    const sig = r.stats.filter((s) => s.significant);
                    return (
                      <tr key={r.id} className="border-t border-line/60 align-top">
                        <td className="px-3 py-1.5"><b>{r.name}</b><span className="block text-[11px] text-fg-dim">{r.definition}</span></td>
                        <td className="text-right font-mono">{r.events}</td>
                        {r.stats.map((s) => (
                          <td key={s.h} className={`text-right font-mono ${s.significant ? "font-bold" : ""} ${tone(s.meanCarPct)}`} title={`t=${f2(s.t)} · placebo p=${f2(s.pPlacebo, 3)} · CI ${pcPlain(s.ciLowPct)}…${pcPlain(s.ciHighPct)} · hit ${pc(s.hitRate, 0)}`}>
                            {pcPlain(s.meanCarPct)}<span className="block text-[10.5px] text-fg-faint">p={f2(s.pAdj, 2)}</span>
                          </td>
                        ))}
                        <td className={`pr-3 text-right font-semibold ${sig.length ? "text-up" : "text-fg-dim"}`}>{sig.length ? `ya (+${sig.map((s) => s.h).join(",")}h)` : "tidak"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <ul className="space-y-1 border-t border-line/70 px-4 py-2.5 text-[11.5px] text-fg-dim">
              {oc.warnings.map((w) => <li key={w}>• {w}</li>)}
              {oc.method.map((w) => <li key={w} className="font-mono">• {w}</li>)}
            </ul>
          </>
        )}
      </Panel>
    </div>
  );
}

/* ---------------- Data & validitas ---------------- */
export function DataTab() {
  const { data, error } = useApi<Availability>("/api/quant/data", 5 * 60_000);
  const [st, setSt] = useState<{ passed: number; total: number; ms: number; tests: { name: string; pass: boolean; detail: string }[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      setSt(await (await fetch("/api/quant/selftest")).json());
    } catch {
      setSt(null);
    }
    setBusy(false);
  };
  const C: Record<string, string> = { "real-time": "text-up", delayed: "text-tick", terbatas: "text-tick", unavailable: "text-down" };
  return (
    <div className="flex flex-col gap-3">
      <Panel title="Ketersediaan & status data" meta={data ? data.live.map((l) => `${l.name} ${l.ok ? "✓" : "✗"} ${l.ms}ms`).join(" · ") : ""}>
        {error && <Notice error>{error}</Notice>}
        {data && (
          <ul className="divide-y divide-line/60">
            {data.items.map((o) => (
              <li key={o.item} className="flex items-start justify-between gap-3 px-4 py-2 text-[12.5px]">
                <span>{o.item}<span className="block text-[11px] text-fg-dim">{o.source} — {o.note}</span></span>
                <span className={`shrink-0 font-semibold ${C[o.status]}`}>{o.status}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="border-t border-line/70 px-4 py-2 text-[11px] text-fg-dim">Tanpa data sintetis, tanpa histori whale/OI/wallet yang dikarang. Yang tidak tersedia ditandai jelas dan tidak dipakai dalam skor.</p>
      </Panel>
      <Panel title="Uji mandiri kode kuantitatif" meta="data simulasi berjawaban diketahui">
        <div className="flex items-center gap-3 border-b border-line/70 px-4 py-2.5">
          <button className="btn btn-primary" onClick={run} disabled={busy}>{busy ? "Menjalankan…" : "Jalankan uji"}</button>
          {st && <span className={`text-[13px] font-semibold ${st.passed === st.total ? "text-up" : "text-down"}`}>{st.passed}/{st.total} lolos ({st.ms} ms)</span>}
        </div>
        {st && (
          <ul className="divide-y divide-line/60">
            {st.tests.map((t) => (
              <li key={t.name} className="flex items-start gap-3 px-4 py-1.5 text-[12px]">
                <span className={t.pass ? "text-up" : "text-down"}>{t.pass ? "✓" : "✗"}</span>
                <span className="min-w-0 flex-1">{t.name}<span className="block font-mono text-[11px] text-fg-dim">{t.detail}</span></span>
              </li>
            ))}
          </ul>
        )}
        <p className="border-t border-line/70 px-4 py-2 text-[11px] text-fg-dim">Menguji: CDF/invers normal, OLS, Engle–Granger (kekuatan & ukuran uji), Johansen, OU, GARCH, DSR, Monte Carlo, akuntansi mesin, ketiadaan look-ahead, dan celah purge walk-forward.</p>
      </Panel>
    </div>
  );
}
