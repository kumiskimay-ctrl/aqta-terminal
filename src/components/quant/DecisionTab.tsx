"use client";

import { useState } from "react";
import { friendlyError } from "@/lib/clientError";
import Link from "next/link";
import { DataTable, Kpi, Notice, Panel, Pills, freshness, useApi, type Column } from "@/components/ui";
import type { DecisionRow, QuantDecision } from "@/server/quant/decision";
import type { VolAnalysis } from "@/server/quant/vol";
import { ConsensusCard } from "@/components/analyst/ConsensusCard";
import type { BoardData } from "@/app/api/plan/board/route";
import type { BoardRow } from "@/lib/plan/compact";
import { type Style } from "@/lib/plan/engine";
import { useLocal } from "@/lib/useLocal";
import { SignalChip, StyleTabs, priceFmt } from "@/components/plan/shared";
import { Stat, day, f2, fin, pc, pcPlain, tone } from "./fmt";

const price = (n: number) => (n >= 100 ? n.toFixed(2) : n >= 1 ? n.toFixed(4) : n.toPrecision(5));
const dec = (d: string) => (d === "LONG" ? "text-up" : d === "SHORT" ? "text-down" : "text-tick");
const LEVEL = { signifikan: ["SIGNIFIKAN", "text-up"], indikatif: ["INDIKATIF (belum signifikan)", "text-tick"], "tidak-ada": ["TIDAK ADA", "text-fg-dim"] } as const;
const STATUS = { "real-time": "text-up", delayed: "text-tick", terbatas: "text-tick", unavailable: "text-down" } as const;

/** Keputusan kuantitatif: LONG/SHORT/WAIT dengan probabilitas terkalibrasi dari histori nyata dan ukuran posisi berbasis risiko. */
export function DecisionTab({ coin, setCoin, embedded = false }: { coin: string; setCoin: (c: string) => void; embedded?: boolean }) {
  const [draft, setDraft] = useState("");
  const { data: d, error, loading } = useApi<QuantDecision>(`/api/quant/decision?coin=${encodeURIComponent(coin)}`, 15 * 60_000);
  const [scan, setScan] = useState<{ rows: DecisionRow[]; scanned: number; failed: string[]; at: number } | null>(null);
  const [tech, setTech] = useState<Record<string, BoardRow>>({});
  const [style, setStyle] = useLocal<Style>("aqta:plan:style", "swing");
  const [scanBusy, setScanBusy] = useState(false);
  const [scanErr, setScanErr] = useState<string | null>(null);

  const runScan = async () => {
    setScanBusy(true);
    setScanErr(null);
    try {
      // Statistik (ketat) dan rencana teknikal (arah + level) diambil bersamaan; bagian teknikal boleh gagal tanpa menggagalkan pemindaian.
      const [r, tb] = await Promise.all([fetch("/api/quant/decision-scan"), fetch("/api/plan/board?m=crypto").then((x) => (x.ok ? (x.json() as Promise<BoardData>) : null)).catch(() => null)]);
      const b = await r.json();
      if (!r.ok || b.error) throw new Error(b.error ?? "gagal");
      setTech(Object.fromEntries((tb?.rows ?? []).map((x) => [x.symbol, x])));
      setScan(b);
    } catch (e) {
      setScanErr(friendlyError(e, "Pemindaian belum bisa dijalankan. Coba lagi sebentar lagi."));
    }
    setScanBusy(false);
  };
  const EVID = { signifikan: ["Terbukti", "bg-up/15 text-up border-up/40"], indikatif: ["Indikatif", "bg-tick/10 text-tick border-tick/30"], "tidak-ada": ["Belum ada bukti", "bg-raised text-fg-dim border-line"] } as const;
  const lean = (r: DecisionRow) => (r.decision === "WAIT" ? (Math.abs(r.composite) < 0.1 ? "Netral" : r.composite > 0 ? "Condong naik" : "Condong turun") : r.decision === "LONG" ? "Beli (LONG)" : "Jual (SHORT)");
  const scanCols: Column<DecisionRow>[] = [
    { key: "coin", label: "Koin", value: (r) => r.coin, render: (r) => <span className="font-semibold">{r.coin}</span>, sticky: true },
    { key: "tech", label: "Arah teknikal", value: (r) => tech[r.coin]?.by[style].score ?? -999, render: (r) => { const t = tech[r.coin]; if (!t) return <span className="text-fg-faint">–</span>; const v = t.by[style]; return <div><span className={`font-medium ${v.bias === "Naik" ? "text-up" : v.bias === "Turun" ? "text-down" : "text-warn"}`}>{v.bias === "Naik" ? "↗ Bull" : v.bias === "Turun" ? "↘ Bear" : "→ Sideways"}</span><div className="mt-0.5"><SignalChip id={v.signal.id} label={v.signal.label} /></div></div>; } },
    { key: "zone", label: "Zona masuk", align: "right", value: (r) => tech[r.coin]?.plans[style].entryLo ?? 0, render: (r) => { const l = tech[r.coin]?.plans[style]; return l ? <span className="font-mono text-tick">{priceFmt(l.entryLo)} – {priceFmt(l.entryHi)}{!l.ready && <span className="ml-1 text-[10.5px] text-fg-faint">pantau</span>}</span> : <span className="text-fg-faint">–</span>; }, hideMobile: true },
    { key: "sl", label: "Stop", align: "right", value: (r) => tech[r.coin]?.plans[style].stop ?? 0, render: (r) => { const l = tech[r.coin]?.plans[style]; return l ? <span className="font-mono text-down">{priceFmt(l.stop)}</span> : <span className="text-fg-faint">–</span>; }, hideMobile: true },
    { key: "t1", label: "Target 1", align: "right", value: (r) => tech[r.coin]?.plans[style].t1 ?? 0, render: (r) => { const l = tech[r.coin]?.plans[style]; return l ? <span className="font-mono text-up">{priceFmt(l.t1)} <span className="text-[10.5px] text-fg-faint">1:{l.rr1.toFixed(1)}</span></span> : <span className="text-fg-faint">–</span>; }, hideMobile: true },
    { key: "ev", label: "Bukti statistik", value: (r) => ({ signifikan: 2, indikatif: 1, "tidak-ada": 0 })[r.evidence ?? "tidak-ada"] * 10 + (r.winRateLow ?? 0), render: (r) => { const [t, c] = EVID[r.evidence ?? "tidak-ada"]; return <div><span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${c}`}>{t}</span><div className={`mt-0.5 text-[11.5px] font-medium ${dec(r.decision)}`}>{lean(r)}</div></div>; } },
    { key: "conf", label: "Batas bawah win-rate", align: "right", value: (r) => r.winRateLow, render: (r) => <span className="font-mono">{r.winRateLow == null ? "–" : pc(r.winRateLow, 0)}</span>, hideMobile: true },
    { key: "exp", label: "Expectancy", align: "right", value: (r) => r.expectancyPct, render: (r) => <span className={`font-mono ${tone(r.expectancyPct)}`}>{pcPlain(r.expectancyPct)}</span>, hideMobile: true },
    { key: "note", label: "Kenapa", value: (r) => r.note, render: (r) => <span className="text-[11.5px] text-fg-dim">{r.note}</span>, hideMobile: true },
  ];

  return (
    <div className="flex flex-col gap-3">
      {!embedded && <ConsensusCard coin={coin} here="quant" />}
      <Panel title={embedded ? `Bukti statistik (Quant) · ${coin}` : `Keputusan Quant · ${coin}`} meta={d ? `horizon ${d.horizonDays} hari · ${freshness(d ? { at: d.at, stale: d.stale === true } : null, error)}` : ""}>
        {!embedded && <div className="flex flex-wrap items-center gap-2 border-b border-line/70 px-4 py-2.5">
          <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); const c = draft.trim().toUpperCase().replace(/USDT$/, ""); if (c) setCoin(c); setDraft(""); }}>
            <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Koin lain" className="input h-8 w-36" />
            <button className="btn" type="submit">Analisis</button>
          </form>
          <Pills options={[["BTC", "BTC"], ["ETH", "ETH"], ["SOL", "SOL"], ["BNB", "BNB"], ["XRP", "XRP"]]} value={coin} onChange={setCoin} />
          {loading && <span className="text-[11.5px] text-fg-dim">menghitung (memuat histori penuh)…</span>}
        </div>}
        {error && <Notice error>{error}</Notice>}
        {!d && !error && <Notice>Memuat histori harian, funding, taker flow, lalu mengestimasi bobot faktor dan kalibrasi probabilitas…</Notice>}
        {d && (
          <div className="space-y-4 p-4">
            <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
              <div>
                <p className="text-[11.5px] text-fg-dim">Keputusan quant (edge {d.horizonDays} hari)</p>
                <p className={`font-mono text-[34px] leading-none font-extrabold ${dec(d.decision)}`}>{d.decision}</p>
              </div>
              <div>
                <p className="text-[11.5px] text-fg-dim">Tingkat bukti</p>
                <p className={`text-[14px] font-semibold ${LEVEL[d.evidenceLevel][1]}`}>{LEVEL[d.evidenceLevel][0]}</p>
              </div>
              {d.calibrated && d.decision !== "WAIT" && (
                <>
                  <div>
                    <p className="text-[11.5px] text-fg-dim">Probabilitas menang terkalibrasi</p>
                    <p className="font-mono text-[22px] font-semibold">{pc(d.calibrated.winRate, 0)} <span className="text-[12px] text-fg-dim">CI95 {pc(d.calibrated.ciLow, 0)}–{pc(d.calibrated.ciHigh, 0)}</span></p>
                  </div>
                  <div>
                    <p className="text-[11.5px] text-fg-dim">Expectancy historis (setelah biaya)</p>
                    <p className={`font-mono text-[18px] font-semibold ${tone(d.calibrated.expectancy)}`}>{pc(d.calibrated.expectancy, 2)} / {d.horizonDays} hari</p>
                  </div>
                </>
              )}
              <div>
                <p className="text-[11.5px] text-fg-dim">Skor komposit</p>
                <p className={`font-mono text-[18px] font-semibold ${tone(d.composite)}`}>{f2(d.composite)}</p>
              </div>
            </div>

            {d.evidence.whyWait.map((w) => <p key={w} className="rounded-2xl border border-line/40 bg-raised/50 px-3 py-2 text-[12.5px]">Alasan WAIT: {w}</p>)}
            {d.warnings.map((w) => <p key={w} className="text-[12px] text-tick">⚠ {w}</p>)}

            {d.levels && d.sizing && (
              <div className="grid gap-3 lg:grid-cols-2">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5 lg:grid-cols-3 xl:grid-cols-5">
                  {[["Entry", price(d.levels.entry), ""], ["Stop Loss", price(d.levels.sl), "text-down"], ["TP1 (1,5R)", price(d.levels.tp[0]), "text-up"], ["TP2 (2,5R)", price(d.levels.tp[1]), "text-up"], ["TP3 (4R)", price(d.levels.tp[2]), "text-up"]].map(([l, v, c]) => (
                    <div key={l} className="rounded-2xl border border-line/40 bg-raised/40 px-3 py-2">
                      <p className="text-[11px] text-fg-dim">{l}</p>
                      <p className={`font-mono text-[14px] font-semibold ${c}`}>{v}</p>
                    </div>
                  ))}
                </div>
                <div className="rounded-2xl border border-line/40 bg-raised/30 px-4 py-2">
                  <Stat k="Jarak SL" v={`${d.levels.slPct.toFixed(2)}%`} />
                  <Stat k="Risiko per trade" v={`${d.sizing.riskPctEquity.toFixed(2)}% ekuitas`} />
                  <Stat k="Ukuran posisi (notional)" v={`${d.sizing.positionPctEquity.toFixed(0)}% ekuitas`} />
                  <Stat k="Kelly penuh / dipakai (¼)" v={`${pc(d.sizing.kellyFull, 1)} / ${pc(d.sizing.kellyUsed, 1)}`} />
                  <p className="pt-1 text-[11px] text-fg-dim">{d.sizing.note}</p>
                </div>
              </div>
            )}

            {d.levels && (
              <div className="flex flex-wrap gap-2">
                <Link className="btn btn-primary" href={`/tools?tab=paper&coin=${d.coin}&side=${d.decision}&sl=${d.levels.sl}&tp=${d.levels.tp[1]}`}>Uji di Paper Trading</Link>
                <Link className="btn" href={`/tools?tab=calc&coin=${d.coin}&side=${d.decision}&entry=${d.levels.entry}&sl=${d.levels.sl}&tp=${d.levels.tp[1]}`}>Hitung posisi</Link>
              </div>
            )}

            <div className="grid gap-3 lg:grid-cols-2">
              <div className="rounded-xl border border-up/30 bg-up/5 p-3 text-[12px]">
                <p className="mb-1 font-semibold text-up">Bukti bullish</p>
                <ul className="list-disc space-y-1 pl-5">{d.evidence.bullish.length ? d.evidence.bullish.map((x) => <li key={x}>{x}</li>) : <li className="list-none text-fg-dim">Tidak ada bukti bullish yang berbobot.</li>}</ul>
              </div>
              <div className="rounded-xl border border-down/30 bg-down/5 p-3 text-[12px]">
                <p className="mb-1 font-semibold text-down">Bukti bearish</p>
                <ul className="list-disc space-y-1 pl-5">{d.evidence.bearish.length ? d.evidence.bearish.map((x) => <li key={x}>{x}</li>) : <li className="list-none text-fg-dim">Tidak ada bukti bearish yang berbobot.</li>}</ul>
              </div>
            </div>
            {d.evidence.contradictions.length > 0 && (
              <div className="rounded-xl border border-tick/40 bg-tick/5 p-3 text-[12px]">
                <p className="mb-1 font-semibold text-tick">Kontradiksi</p>
                <ul className="list-disc space-y-1 pl-5">{d.evidence.contradictions.map((x) => <li key={x}>{x}</li>)}</ul>
              </div>
            )}
          </div>
        )}
      </Panel>

      {d && (
        <div className="grid gap-3 xl:grid-cols-2">
          <Panel title="Faktor & bobot dinamis" meta="IC bergulir 730 hari, penalti korelasi">
            <div className="overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead className="text-left text-fg-dim"><tr><th className="px-3 py-1.5">Faktor</th><th className="text-right">z kini</th><th className="text-right">IC</th><th className="text-right">t (NW)</th><th className="pr-3 text-right">Bobot</th></tr></thead>
                <tbody>
                  {d.factors.map((f) => (
                    <tr key={f.id} className="border-t border-line/60" title={f.note}>
                      <td className="px-3 py-1">{f.name}</td>
                      <td className={`text-right font-mono ${tone(f.z)}`}>{f2(f.z)}</td>
                      <td className="text-right font-mono">{fin(f.ic) ? f.ic.toFixed(3) : "–"}</td>
                      <td className="text-right font-mono">{fin(f.icT) ? f.icT.toFixed(1) : "–"}</td>
                      <td className={`pr-3 text-right font-mono ${f.weight === 0 ? "text-fg-faint" : tone(f.weight)}`}>{f.weight === 0 ? "0 (diabaikan)" : f.weight.toFixed(3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="border-t border-line/70 px-4 py-2 text-[11px] text-fg-dim">Faktor tanpa bukti prediktif (|t| &lt; 1) otomatis berbobot 0. Faktor berkorelasi tinggi saling mengurangi bobot (anti double-counting). Semua IC dihitung hanya dari hasil yang sudah diketahui.</p>
          </Panel>
          <Panel title="Kalibrasi probabilitas dari histori" meta={`${d.sampleBars} bar sejak ${day(d.firstDate)}`}>
            <div className="overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead className="text-left text-fg-dim"><tr><th className="px-3 py-1.5">Kekuatan sinyal</th><th className="text-right">n / n_eff</th><th className="text-right">Win (terkalibrasi)</th><th className="text-right">Win mentah</th><th className="pr-3 text-right">Expectancy</th></tr></thead>
                <tbody>
                  {d.calibrationTable.map((c) => (
                    <tr key={c.bucket} className={`border-t border-line/60 ${d.calibrated?.bucket === c.bucket ? "bg-raised/50" : ""}`}>
                      <td className="px-3 py-1">{c.bucket}{d.calibrated?.bucket === c.bucket ? " ◄" : ""}</td>
                      <td className="text-right font-mono">{c.n} / {c.nEff}</td>
                      <td className="text-right font-mono">{pc(c.winRate, 0)} <span className="text-fg-faint">({pc(c.ciLow, 0)}–{pc(c.ciHigh, 0)})</span></td>
                      <td className="text-right font-mono text-fg-dim">{pc(c.rawWinRate, 0)}</td>
                      <td className={`pr-3 text-right font-mono ${tone(c.expectancy)}`}>{pc(c.expectancy, 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="border-t border-line/70 px-4 py-2 text-[11px] text-fg-dim">Hasil sinyal historis yang SUDAH selesai (bobot faktor waktu itu hanya memakai data sebelum sinyal). Win-rate disusutkan ke 50% sesuai sampel efektif (n/horizon) untuk menahan optimisme akibat seleksi. {d.disclaimer}</p>
          </Panel>
          <Panel title="Rezim pasar">
            <RegimeCards r={d.regime} />
            <div className="grid grid-cols-2 gap-3 border-t border-line/70 p-4 sm:grid-cols-4">
              {d.hmm ? (
                <Kpi label="HMM rezim bergejolak" value={d.hmm.supported ? pc(d.hmm.pStressNow, 0) : "tidak didukung"} accent={d.hmm.supported && d.hmm.pStressNow > 0.5 ? "text-down" : undefined} sub={d.hmm.supported ? `vol ${d.hmm.calmSigmaAnnPct.toFixed(0)}% vs ${d.hmm.stressSigmaAnnPct.toFixed(0)}%/thn · ±${d.hmm.stressExpectedDays.toFixed(0)} hari` : "data tidak mendukung dua rezim (BIC)"} />
              ) : null}
              {d.validation ? (
                <Kpi label="Validasi probabilitas" value={`skill ${d.validation.skill >= 0 ? "+" : ""}${(d.validation.skill * 100).toFixed(1)}%`} accent={d.validation.skill > 0 ? "text-up" : "text-down"} sub={`Brier ${d.validation.brier.toFixed(3)} vs dasar ${d.validation.brierBase.toFixed(3)} · uji ${d.validation.nTest}`} />
              ) : null}
              {d.tail ? <Kpi label="Rugi hari terburuk (ES)" value={pc(d.tail.es5, 1)} accent="text-down" sub={`rata-rata 5% hari terburuk · 1%: ${pc(d.tail.es1, 1)}`} /> : null}
              {d.redundancy ? <Kpi label="Faktor independen" value={`${d.redundancy.effective.toFixed(1)} / ${d.redundancy.active}`} sub="efektif / aktif (redundansi)" /> : null}
              {d.calibrated?.pEdge != null ? <Kpi label="P(edge > 0)" value={pc(d.calibrated.pEdge, 0)} sub="posterior Bayes, bukan p-value" /> : null}
            </div>
            <div className="border-t border-line/70 px-4 py-3 text-[12px]">
              <p className="leading-relaxed"><b>Cocok:</b> {d.regime.recommended.join(" · ")}</p>
              {d.regime.avoid.length > 0 && <p className="mt-1 leading-relaxed"><b>Hindari:</b> {d.regime.avoid.join(" · ")}</p>}
              {d.technical && <p className="mt-2 text-fg-dim">Pembanding teknikal intraday (15m–1d): {d.technical.decision} · keyakinan {d.technical.confidence ?? "–"} · validitas {d.technical.validity}</p>}
            </div>
          </Panel>
          <Panel title="Status data">
            <ul className="divide-y divide-line/60">
              {d.dataStatus.map((s) => (
                <li key={s.item} className="flex items-start justify-between gap-3 px-4 py-2 text-[12px]">
                  <span>{s.item}<span className="block text-[11px] text-fg-dim">{s.note}</span></span>
                  <span className={`shrink-0 font-semibold ${STATUS[s.status]}`}>{s.status}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}

      <Panel title="Pindai pair teratas" meta={scan ? `${scan.rows.length}/${scan.scanned} pair` : "16 pair volume terbesar"}>
        <div className="flex flex-wrap items-center gap-3 border-b border-line/70 px-4 py-2.5">
          <button className="btn btn-primary" onClick={runScan} disabled={scanBusy}>{scanBusy ? "Memindai… (±20–40 detik)" : "Jalankan pemindaian"}</button>
          <StyleTabs value={style} onChange={setStyle} />
        </div>
        <p className="border-b border-line/70 px-4 py-2 text-[12px] leading-relaxed text-fg-dim">Tiap koin dinilai dua cara. <b className="text-fg">Arah teknikal</b> memberi Bull, Bear, atau Sideways beserta zona masuk, stop, dan target menurut gayamu. <b className="text-fg">Bukti statistik</b> menguji apakah sinyal serupa benar-benar untung di sejarah, setelah biaya: <b className="text-up">Terbukti</b> (signifikan), <b className="text-tick">Indikatif</b> (positif tapi belum signifikan, pakai ukuran kecil), atau <b>Belum ada bukti</b>. Utamakan koin yang keduanya searah. Dibatasi 16 pair agar aman dari rate limit API publik.</p>
        {scanErr && <Notice error>{scanErr}</Notice>}
        {scan && (() => {
          const n = (k: DecisionRow["evidence"]) => scan.rows.filter((r) => (r.evidence ?? "tidak-ada") === k).length;
          const bull = scan.rows.filter((r) => tech[r.coin]?.by[style].bias === "Naik").length, bear = scan.rows.filter((r) => tech[r.coin]?.by[style].bias === "Turun").length;
          return <div className="grid grid-cols-2 gap-3 border-b border-line/70 p-4 lg:grid-cols-4">
            <Kpi label="Bull (teknikal)" value={Object.keys(tech).length ? bull : "–"} accent="text-up" sub={`gaya ${style}`} />
            <Kpi label="Bear (teknikal)" value={Object.keys(tech).length ? bear : "–"} accent="text-down" sub={`gaya ${style}`} />
            <Kpi label="Terbukti statistik" value={n("signifikan")} accent="text-up" sub="signifikan setelah biaya" />
            <Kpi label="Indikatif" value={n("indikatif")} accent="text-tick" sub="positif, belum signifikan" />
          </div>;
        })()}
        {scan && <DataTable rows={scan.rows} columns={scanCols} rowKey={(r) => r.coin} onSelect={(r) => setCoin(r.coin)} initialSort={{ key: "tech", dir: -1 }} />}
        {scan && scan.failed.length > 0 && <p className="border-t border-line/70 px-4 py-2 text-[11px] text-fg-dim">Gagal dimuat: {scan.failed.join(", ")}</p>}
      </Panel>
    </div>
  );
}


const VOL_TONE: Record<string, { word: string; cls: string; bar: string }> = {
  rendah: { word: "Rendah", cls: "text-up", bar: "bg-up" },
  normal: { word: "Normal", cls: "text-fg", bar: "bg-tick" },
  tinggi: { word: "Tinggi", cls: "text-warn", bar: "bg-warn" },
  ekstrem: { word: "Ekstrem", cls: "text-down", bar: "bg-down" },
};
const CHAR: Record<string, { word: string; hint: string }> = {
  trending: { word: "Cenderung searah", hint: "Arah harga cenderung berlanjut, tren lebih mudah diikuti." },
  "mean-reverting": { word: "Cenderung berbalik", hint: "Harga cenderung kembali ke rata-rata setelah bergerak jauh." },
  "acak/campuran": { word: "Acak, tanpa arah jelas", hint: "Arah harga tidak konsisten, sulit diikuti tren." },
};

/** Empat kartu rezim pasar. Teks dibiarkan turun baris di spasi (tidak dipotong di tengah kata), persentil ditampilkan sebagai batang. */
function RegimeCards({ r }: { r: VolAnalysis }) {
  const vol = VOL_TONE[r.regime] ?? VOL_TONE.normal;
  const ch = CHAR[r.trend.label] ?? CHAR["acak/campuran"];
  const pctl = Math.min(100, Math.max(0, r.percentile * 100));
  const card = "flex min-w-0 flex-col rounded-2xl border border-line/60 bg-raised/40 p-4";
  const lab = "text-[12px] font-medium leading-snug text-fg-dim";
  const val = "mt-2 text-[22px] font-bold leading-tight tracking-tight [overflow-wrap:normal] [word-break:normal]";
  const sub = "mt-2 text-[12.5px] leading-snug text-fg-dim";
  return (
    <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
      <div className={card}>
        <p className={lab}>Volatilitas</p>
        <p className={`${val} ${vol.cls}`}>{vol.word}</p>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line/60" role="img" aria-label={`Lebih tinggi dari ${pctl.toFixed(0)} persen hari sebelumnya`}><div className={`h-full rounded-full ${vol.bar}`} style={{ width: `${pctl}%` }} /></div>
        <p className={sub}>Lebih tinggi dari {pctl.toFixed(0)}% hari-hari sebelumnya</p>
      </div>
      <div className={card}>
        <p className={lab}>Perkiraan volatilitas 5 hari ke depan (setahun)</p>
        <p className={`${val} font-mono tabular-nums`}>{pc(r.forecast.d5, 0)}</p>
        <p className={sub}>Realisasi 30 hari terakhir {pc(r.realized.v30, 0)}</p>
      </div>
      <div className={card}>
        <p className={lab}>Karakter pasar</p>
        <p className={val}>{ch.word}</p>
        <p className={sub}>{ch.hint}</p>
      </div>
      <div className={card}>
        <p className={lab}>Rentang gerak 5 hari dibanding 50 hari</p>
        <p className={`${val} font-mono tabular-nums`}>{f2(r.atrRatio)}×</p>
        <p className={sub}>{r.expansion ? "Melebar (ekspansi): gerakan harian makin besar" : "Normal: tidak ada pelebaran yang menonjol"}</p>
      </div>
    </div>
  );
}
