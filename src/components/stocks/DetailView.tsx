"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Notice, Panel } from "@/components/ui";
import { FUND_LABEL, MONEY_KEYS, type FundKey } from "@/lib/stocks/fundamentals";
import { AiButton } from "./AiResult";
import { AutoForensicsPanel } from "./AutoForensics";
import { AutoValuationPanel } from "./AutoValuation";
import { DISCLAIMER, rp, sign, toneCls } from "./shared";
import { CodePicker, useDetail, type Detail } from "./useDetail";

const p1 = (x: number | null | undefined, d = 1) => (x == null || !Number.isFinite(x) ? "–" : x.toFixed(d));
const pc = (x: number | null | undefined, d = 1) => (x == null || !Number.isFinite(x) ? "–" : `${(x * 100).toFixed(d)}%`);
const rpf = (x: number | null | undefined) => (x == null ? "–" : `Rp${x.toLocaleString("id-ID", { maximumFractionDigits: 0 })}`);
const dt = (s: number) => new Date(s * 1000).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });

function Stat({ k, v, tone, hint }: { k: string; v: string; tone?: string; hint?: string }) {
  return (
    <div title={hint} className="min-w-0">
      <p className="truncate text-[11.5px] text-fg-dim">{k}</p>
      <p className={`font-mono text-[15px] font-semibold ${tone ?? ""}`}>{v}</p>
    </div>
  );
}

/** Grafik harga penutupan dengan SMA50 dan SMA200 (SVG). */
function PriceChart({ s }: { s: NonNullable<Detail["series"]> }) {
  const W = 760;
  const H = 220;
  const vals = s.flatMap((x) => [x.c, x.s50, x.s200]).filter((x): x is number => x != null);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const X = (i: number) => (i / (s.length - 1)) * W;
  const Y = (v: number) => H - 8 - ((v - lo) / (hi - lo || 1)) * (H - 16);
  const path = (f: (x: (typeof s)[number]) => number | null) => {
    let d = "";
    s.forEach((x, i) => { const v = f(x); if (v != null) d += `${d ? "L" : "M"}${X(i).toFixed(1)},${Y(v).toFixed(1)}`; });
    return d;
  };
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Grafik harga penutupan dengan SMA50 dan SMA200">
        <path d={path((x) => x.s200)} fill="none" stroke="currentColor" className="text-warn" strokeWidth="1.3" />
        <path d={path((x) => x.s50)} fill="none" stroke="currentColor" className="text-fg-faint" strokeWidth="1.3" />
        <path d={path((x) => x.c)} fill="none" stroke="currentColor" className="text-tick" strokeWidth="1.8" />
      </svg>
      <p className="mt-1 flex flex-wrap gap-x-4 text-[11.5px] text-fg-faint">
        <span><span className="text-tick">━</span> Penutupan</span><span>━ SMA50</span><span><span className="text-warn">━</span> SMA200</span>
        <span>{dt(s[0].t)} – {dt(s[s.length - 1].t)} ({s.length} hari bursa)</span>
      </p>
    </div>
  );
}

export function DetailView() {
  const params = useSearchParams();
  const router = useRouter();
  const code = (params.get("kode") ?? "").toUpperCase();
  const setCode = (c: string) => router.replace(c ? `/stocks?tab=detail&kode=${c}` : "/stocks?tab=detail", { scroll: false });
  const { data: d, error, loading } = useDetail(code);
  const q = d?.quant ?? null;

  return (
    <div className="flex flex-col gap-3">
      <Panel title="Pilih saham" meta="semua data dan hitungan diisi otomatis oleh sistem">
        <div className="space-y-2 p-4">
          <CodePicker value={code} onChange={setCode} />
          {!code && <p className="text-fg-dim">Ketik kode emiten (4 huruf). Harga, analisis kuantitatif, fundamental, valuasi, forensik, dan peringkat sektor dihitung otomatis.</p>}
        </div>
      </Panel>
      {loading && <Panel title="Memuat"><Notice>Mengambil harga, riwayat, dan fundamental {code}...</Notice></Panel>}
      {error && <Panel title="Tidak tersedia"><Notice error>{error}</Notice></Panel>}
      {d && (
        <>
          <Panel title={`${d.code} · ${d.row.name}`} meta={d.row.sector ?? "sektor tidak diketahui"}>
            <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4 lg:grid-cols-6">
              <Stat k="Harga" v={rpf(d.row.price)} />
              <Stat k="Hari ini" v={sign(d.row.ch)} tone={toneCls(d.row.ch)} />
              <Stat k="Market cap" v={rp(d.row.mcap)} />
              <Stat k="PER / PBV" v={`${p1(d.row.pe)}× / ${p1(d.row.pb, 2)}×`} />
              <Stat k="Dividen yield" v={d.row.dy == null ? "–" : `${p1(d.row.dy)}%`} />
              <Stat k="Skor kuantitatif" v={q?.score ? `${q.score.total}/100` : "–"} hint="Skor transparan 0–100, bukan prediksi" />
            </div>
            <p className="border-t border-line/70 px-4 py-2 text-[12px] text-fg-faint">
              Harga: screener TradingView (tidak resmi, tertunda ±10 menit), {new Date(d.at).toLocaleTimeString("id-ID")}. <Link href="/charts" className="underline">Buka grafik interaktif</Link>
            </p>
          </Panel>

          <Panel title="Analisis kuantitatif" meta={q ? `${q.n} hari bursa · ${dt(q.from)} – ${dt(q.to)} · Yahoo Finance (tidak resmi)` : "tidak tersedia"}>
            {!q ? (
              <Notice>{d.errors.quant ?? "Data tidak tersedia."} Ringkasan dari screener tetap ditampilkan di atas.</Notice>
            ) : (
              <div className="space-y-4 p-4">
                {d.series && <PriceChart s={d.series} />}
                <div>
                  <p className="mb-2 text-[12px] font-medium text-fg-dim">Return</p>
                  <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
                    {([["1 hari", q.ret.d1], ["1 minggu", q.ret.w1], ["1 bulan", q.ret.m1], ["3 bulan", q.ret.m3], ["6 bulan", q.ret.m6], ["1 tahun", q.ret.y1]] as const).map(([k, v]) => <Stat key={k} k={k} v={v == null ? "–" : sign(v * 100)} tone={toneCls(v)} />)}
                  </div>
                </div>
                <div>
                  <p className="mb-2 text-[12px] font-medium text-fg-dim">Risiko</p>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                    <Stat k="Volatilitas (thn)" v={pc(q.volAnn, 0)} hint="Simpangan baku return harian × √252" />
                    <Stat k="Drawdown maks 1 thn" v={pc(q.maxDD, 0)} tone="text-down" />
                    <Stat k="Drawdown saat ini" v={pc(q.curDD, 0)} tone="text-down" />
                    <Stat k="VaR 95% (1 hari)" v={pc(q.var95, 1)} hint="Kerugian harian yang dilampaui 5% hari, historis" />
                    <Stat k="CVaR 95%" v={pc(q.cvar95, 1)} hint="Rata-rata kerugian pada 5% hari terburuk" />
                    <Stat k={`Sharpe (rf ${(q.rf * 100).toFixed(1)}%)`} v={p1(q.sharpe, 2)} />
                    <Stat k="Beta vs IHSG" v={p1(q.beta, 2)} />
                    <Stat k="Korelasi vs IHSG" v={p1(q.corr, 2)} />
                    <Stat k="Alpha tahunan" v={q.alphaAnn == null ? "–" : sign(q.alphaAnn * 100)} tone={toneCls(q.alphaAnn)} />
                  </div>
                </div>
                <div>
                  <p className="mb-2 text-[12px] font-medium text-fg-dim">Teknikal</p>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                    <Stat k="Rezim tren" v={q.regime} />
                    <Stat k="SMA 20 / 50 / 200" v={`${p1(q.sma20, 0)} / ${p1(q.sma50, 0)} / ${p1(q.sma200, 0)}`} />
                    <Stat k="RSI 14" v={p1(q.rsi14)} tone={q.rsi14 != null && q.rsi14 > 70 ? "text-down" : q.rsi14 != null && q.rsi14 < 30 ? "text-up" : ""} />
                    <Stat k="MACD (hist)" v={q.macd ? `${q.macd.macd.toFixed(1)} (${q.macd.hist >= 0 ? "+" : ""}${q.macd.hist.toFixed(1)})` : "–"} />
                    <Stat k="ATR 14" v={q.atr14 == null ? "–" : `${q.atr14.toFixed(0)} (${pc(q.atrPct)})`} />
                    <Stat k="Bollinger %B" v={q.boll ? p1(q.boll.pctB, 2) : "–"} hint="0 = pita bawah, 1 = pita atas" />
                    <Stat k="Z-score vs SMA200" v={p1(q.z200, 2)} hint="Jarak harga dari rata-rata 200 hari dalam simpangan baku" />
                    <Stat k="Rentang 52 minggu" v={`${p1(q.lo52, 0)} – ${p1(q.hi52, 0)}`} />
                    <Stat k="Posisi di rentang" v={pc(q.pos52, 0)} />
                    <Stat k="Support terdekat" v={q.support == null ? "–" : p1(q.support, 0)} hint="Swing low terakhir di bawah harga (jendela 5 hari, 160 hari terakhir)" />
                    <Stat k="Resistance terdekat" v={q.resistance == null ? "–" : p1(q.resistance, 0)} hint="Swing high terakhir di atas harga" />
                    <Stat k="Nilai transaksi 20 hari" v={rp(q.avgValue20)} />
                  </div>
                </div>
                {q.flow && (
                  <div>
                    <p className="mb-2 text-[12px] font-medium text-fg-dim">Tekanan beli/jual: {q.flow.verdict}. Perkiraan dari harga dan volume harian, bukan data investor asing</p>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                      <Stat k="CMF 20 hari" v={p1(q.flow.cmf20, 2)} tone={toneCls(q.flow.cmf20)} hint="Chaikin Money Flow: −1 sampai +1" />
                      <Stat k="MFI 14" v={p1(q.flow.mfi14, 0)} hint="Money Flow Index 0–100" />
                      <Stat k="Volume naik/turun (20 hari)" v={p1(q.flow.upDownVol20, 2)} hint="Di atas 1 = volume lebih besar pada hari naik" />
                      <Stat k="Divergensi" v={q.flow.divergence === "bullish" ? "Bullish" : q.flow.divergence === "bearish" ? "Bearish" : "Tidak ada"} />
                    </div>
                    {q.flow.why.length > 0 && <ul className="mt-2 list-disc pl-5 text-[13px] text-fg-dim">{q.flow.why.map((w) => <li key={w}>{w}</li>)}</ul>}
                  </div>
                )}
                {q.score && (
                  <div>
                    <p className="mb-2 text-[12px] font-medium text-fg-dim">Skor kuantitatif {q.score.total}/100: aturan transparan, bukan prediksi</p>
                    <ul className="space-y-1 text-[13px]">
                      {q.score.parts.map((p) => (
                        <li key={p.name} className="flex flex-wrap items-baseline gap-x-2"><span className="w-36 font-medium">{p.name}</span><span className="font-mono">{p.pts}/{p.max}</span><span className="text-fg-dim">{p.why}</span></li>
                      ))}
                    </ul>
                  </div>
                )}
                {[...q.notes, ...(d.errors.bench ? [d.errors.bench] : [])].map((n) => <p key={n} className="text-[12px] text-warn">! {n}</p>)}
              </div>
            )}
          </Panel>

          <Panel title="Fundamental" meta={d.fund ? `screener TradingView${d.fund.currency ? ` · ${d.fund.currency}` : ""}` : "tidak tersedia"}>
            {!d.fund || !d.fund.usable ? (
              <Notice>{d.fund?.warnings.join(" ") || d.errors.fund || "Data fundamental tidak tersedia dari sumber."}</Notice>
            ) : (
              <div className="space-y-2 p-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                  {(Object.keys(FUND_LABEL) as FundKey[]).map((k) => {
                    const v = d.fund!.values[k];
                    return <Stat key={k} k={FUND_LABEL[k]} v={v == null ? "tidak ada" : MONEY_KEYS.includes(k) ? rp(v) : p1(v, 2)} tone={v == null ? "text-fg-faint" : ""} />;
                  })}
                </div>
                {d.fund.missing.length > 0 && <p className="text-[12px] text-fg-faint">{d.fund.missing.length} dari {Object.keys(FUND_LABEL).length} metrik tidak diberikan sumber untuk emiten ini; metode yang membutuhkannya dilewati, bukan diisi perkiraan.</p>}
                {d.fund.warnings.map((w) => <p key={w} className="text-[12px] text-warn">! {w}</p>)}
              </div>
            )}
          </Panel>

          <AutoValuationPanel d={d} />
          <AutoForensicsPanel d={d} />

          <Panel title="Peringkat di sektor" meta={`${d.peers.n} emiten · persentil 100 = terbaik`}>
            {d.peers.ranks.length === 0 ? <Notice>Sektor tidak diketahui.</Notice> : (
              <ul className="grid gap-x-8 gap-y-2 p-4 sm:grid-cols-2">
                {d.peers.ranks.map((r) => (
                  <li key={r.metric} className="text-[13px]">
                    <div className="flex justify-between"><span>{r.metric}</span><span className="font-mono text-fg-dim">{r.pctile == null ? "n/a" : `P${r.pctile}`}</span></div>
                    <div className="mt-1 h-1.5 rounded-full bg-raised"><div className="h-full rounded-full bg-tick" style={{ width: `${r.pctile ?? 0}%` }} /></div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Analisis AI" meta="menafsirkan angka di atas; tidak menghitung">
            <div className="p-4"><AiButton body={{ kind: "stock", kode: d.code }} label={`Analisis AI ${d.code}`} /></div>
          </Panel>
          <p className="px-1 text-[12px] text-fg-faint">{DISCLAIMER}</p>
        </>
      )}
    </div>
  );
}
