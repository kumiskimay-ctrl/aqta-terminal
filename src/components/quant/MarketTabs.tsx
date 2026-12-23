"use client";

import { useState } from "react";
import { DataTable, Kpi, Notice, Panel, freshness, useApi, type Column } from "@/components/ui";
import type { CarryData, CarryRow, PairRow, PairScan, Availability } from "@/server/quant/market";
import type { VolAnalysis } from "@/server/quant/vol";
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
      <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-gradient-to-br from-raised/70 to-raised/20 p-5">
        <div>
          <p className="text-[12px] text-fg-dim">Rezim volatilitas {data.coin}</p>
          <p className={`text-[30px] font-semibold capitalize leading-tight ${v.regime === "ekstrem" ? "text-down" : v.regime === "tinggi" ? "text-warn" : v.regime === "rendah" ? "text-up" : ""}`}>{v.regime}</p>
        </div>
        <div className="min-w-[14rem] flex-1">
          <p className="text-[13px] leading-relaxed">
            {v.regime === "rendah" ? "Harga bergerak tenang dibanding riwayatnya." : v.regime === "normal" ? "Pergerakan harga sewajarnya." : v.regime === "tinggi" ? "Harga lebih liar dari biasanya; perkecil ukuran posisi." : "Pergerakan sangat ekstrem; risiko tinggi."} Lebih bergejolak dari {pc(v.percentile, 0)} hari sebelumnya. Karakter pasar: {v.trend.label}{v.expansion ? ", rentang harian sedang melebar" : ""}.
          </p>
          <div className="relative mt-2 h-2 rounded-full bg-gradient-to-r from-up/50 via-warn/50 to-down/60">
            <span className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-canvas bg-fg" style={{ left: `${Math.min(98, Math.max(2, (v.percentile ?? 0) * 100))}%` }} />
          </div>
          <div className="mt-1 flex justify-between text-[10.5px] text-fg-faint"><span>Tenang</span><span>Liar</span></div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
        {[["Ramal 1h", pc(v.forecast.d1, 0)], ["Ramal 5h", pc(v.forecast.d5, 0)], ["Ramal 10h", pc(v.forecast.d10, 0)], ["Ramal 30h", pc(v.forecast.d30, 0)], ["Realisasi 7h", pc(v.realized.v7, 0)], ["Realisasi 30h", pc(v.realized.v30, 0)], ["Realisasi 90h", pc(v.realized.v90, 0)], ["ATR 5/50", `${f2(v.atrRatio)}×`]].map(([k, x], i) => (
          <div key={k} className={`rounded-xl px-3 py-2.5 ${i < 4 ? "bg-tick/10" : "bg-raised/50"}`}>
            <p className="text-[11.5px] text-fg-dim">{k}</p>
            <p className="mt-0.5 font-mono text-[17px] font-semibold tabular-nums">{x}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-3 xl:grid-cols-2">
        <Panel title={`Ramalan volatilitas ${data.coin} (tahunan)`} meta={`${data.bars} hari · sejak ${day(data.first)}`}>
          <div className="px-3 py-2">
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
