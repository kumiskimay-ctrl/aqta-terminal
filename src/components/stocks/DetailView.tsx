"use client";

import Link from "next/link";
import { LinkedCard } from "./LinkedCard";
import { useRouter, useSearchParams } from "next/navigation";
import { Notice, Panel } from "@/components/ui";
import { FUND_LABEL, MONEY_KEYS, type FundKey } from "@/lib/stocks/fundamentals";
import { AiButton } from "./AiResult";
import { AutoForensicsPanel } from "./AutoForensics";
import { AutoValuationPanel } from "./AutoValuation";
import { QuantBody, Tile } from "./QuantPanel";
import { DISCLAIMER, rp, sign, toneCls } from "./shared";
import { CodePicker, useDetail, type Detail } from "./useDetail";

const p1 = (x: number | null | undefined, d = 1) => (x == null || !Number.isFinite(x) ? "–" : x.toFixed(d));
const rpf = (x: number | null | undefined) => (x == null ? "–" : `Rp${x.toLocaleString("id-ID", { maximumFractionDigits: 0 })}`);
const dt = (s: number) => new Date(s * 1000).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });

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
    <div className="rounded-xl border border-line bg-canvas/40 p-3">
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
            <div className="grid grid-cols-2 gap-2 p-4 sm:grid-cols-3 lg:grid-cols-6">
              <Tile label="Harga" value={rpf(d.row.price)} tone="text-[19px]" />
              <Tile label="Hari ini" value={sign(d.row.ch)} tone={toneCls(d.row.ch)} />
              <Tile label="Market cap" value={rp(d.row.mcap)} />
              <Tile label="PER / PBV" value={`${p1(d.row.pe)}× / ${p1(d.row.pb, 2)}×`} />
              <Tile label="Dividen yield" value={d.row.dy == null ? "–" : `${p1(d.row.dy)}%`} />
              <Tile label="Skor kuantitatif" value={q?.score ? `${q.score.total}/100` : "–"} hint="Skor transparan 0–100, bukan prediksi" />
            </div>
            <p className="border-t border-line/70 px-4 py-2 text-[12px] text-fg-faint">
              Harga: screener TradingView (tidak resmi, tertunda ±10 menit), {new Date(d.at).toLocaleTimeString("id-ID")}. <Link href="/charts" className="underline">Buka grafik interaktif</Link>
            </p>
          </Panel>

          <Panel title="Analisis kuantitatif" meta={q ? `${q.n} hari bursa · ${dt(q.from)} – ${dt(q.to)} · Yahoo Finance (tidak resmi)` : "tidak tersedia"}>
            {!q ? (
              <Notice>{d.errors.quant ?? "Data tidak tersedia."} Ringkasan dari screener tetap ditampilkan di atas.</Notice>
            ) : (
              <QuantBody q={q} chart={d.series ? <PriceChart s={d.series} /> : undefined} notes={[...q.notes, ...(d.errors.bench ? [d.errors.bench] : [])]} />
            )}
          </Panel>

          <Panel title="Fundamental" meta={d.fund ? `screener TradingView${d.fund.currency ? ` · ${d.fund.currency}` : ""}` : "tidak tersedia"}>
            {!d.fund || !d.fund.usable ? (
              <Notice>{d.fund?.warnings.join(" ") || d.errors.fund || "Data fundamental tidak tersedia dari sumber."}</Notice>
            ) : (
              <div className="space-y-2 p-4">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                  {(Object.keys(FUND_LABEL) as FundKey[]).map((k) => {
                    const v = d.fund!.values[k];
                    return <Tile key={k} label={FUND_LABEL[k]} value={v == null ? "tidak ada" : MONEY_KEYS.includes(k) ? rp(v) : p1(v, 2)} tone={v == null ? "text-fg-faint !text-[14px]" : ""} />;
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

          <LinkedCard code={d.code} />

          <Panel title="Analisis AI" meta="menafsirkan angka di atas; tidak menghitung">
            <div className="p-4"><AiButton body={{ kind: "stock", kode: d.code }} label={`Analisis AI ${d.code}`} /></div>
          </Panel>
          <p className="px-1 text-[12px] text-fg-faint">{DISCLAIMER}</p>
        </>
      )}
    </div>
  );
}
