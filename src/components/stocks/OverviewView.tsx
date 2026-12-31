"use client";

import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { Calculator, Flame, Microscope, Newspaper, ScanSearch, Telescope, type LucideIcon } from "lucide-react";
import { Panel, useApi } from "@/components/ui";
import { sectorStats, volumeSignals, type SectorStat } from "@/lib/stocks/market";
import type { NewsData } from "@/lib/stocks/newsApi";
import { SentimentChip, sentimentOf } from "./NewsAnalysis";
import { Gate, SourceBar, rp, sign, toneCls, useIdx } from "./shared";

const go = (tab: string, extra = "") => `/stocks?tab=${tab}${extra}`;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));

function Kpi({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: string }) {
  return (
    <div className="min-w-0 rounded-2xl border border-line bg-panel/40 p-4">
      <p className="text-[11.5px] uppercase tracking-wider text-fg-dim">{label}</p>
      <p className={`mt-1 truncate font-mono text-[24px] font-semibold leading-tight ${tone ?? ""}`}>{value}</p>
      {sub && <p className="mt-0.5 truncate text-[12px] text-fg-faint">{sub}</p>}
    </div>
  );
}

/** Warna sel heatmap sektor menurut perubahan harian berbobot (±3% = penuh). */
function heat(v: number | null) {
  if (v == null) return { background: "var(--color-raised)" };
  const a = clamp(Math.abs(v) / 3) * 0.55 + 0.08;
  return { background: `color-mix(in srgb, var(${v >= 0 ? "--color-up" : "--color-down"}) ${Math.round(a * 100)}%, var(--color-canvas))` };
}

function SectorStrip({ stats }: { stats: SectorStat[] }) {
  const top = stats.filter((s) => s.count >= 3).slice(0, 12);
  return (
    <div className="grid grid-cols-2 gap-1.5 p-3 sm:grid-cols-3 lg:grid-cols-4">
      {top.map((s) => (
        <Link key={s.sector} href={go("sektor")} style={heat(s.chW)} className="min-w-0 rounded-lg border border-line/60 p-2.5 transition hover:border-tick">
          <p className="truncate text-[12px] font-medium">{s.sector}</p>
          <p className={`font-mono text-[15px] font-semibold ${toneCls(s.chW)}`}>{sign(s.chW, 2)}</p>
          <p className="truncate text-[11px] text-fg-dim">{s.phase} · {s.breadth == null ? "–" : `${s.breadth.toFixed(0)}% naik`}</p>
        </Link>
      ))}
    </div>
  );
}

function StockList({ rows, metric }: { rows: { code: string; name?: string; price?: number | null; ch: number | null; extra?: string }[]; metric?: (r: { ch: number | null; extra?: string }) => ReactNode }) {
  if (!rows.length) return <p className="px-4 py-4 text-fg-dim">Belum ada data.</p>;
  return (
    <ul className="divide-y divide-line/60">
      {rows.map((r) => (
        <li key={r.code}>
          <Link href={go("detail", `&kode=${r.code}`)} className="flex items-center gap-3 px-4 py-2 transition hover:bg-raised/60">
            <span className="w-12 shrink-0 font-semibold">{r.code}</span>
            <span className="min-w-0 flex-1 truncate text-[12px] text-fg-faint">{r.name}</span>
            {r.extra && <span className="shrink-0 font-mono text-[12px] text-fg-dim">{r.extra}</span>}
            <span className={`w-16 shrink-0 text-right font-mono text-[13px] ${toneCls(r.ch)}`}>{metric ? metric(r) : sign(r.ch, 2)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

const SHORTCUTS: { label: string; desc: string; href: string; icon: LucideIcon }[] = [
  { label: "Screener IDX", desc: "Semua saham BEI", href: go("screener"), icon: ScanSearch },
  { label: "Detail saham", desc: "Quant, valuasi, forensik", href: go("detail"), icon: Microscope },
  { label: "Opportunity", desc: "Kandidat berskor", href: go("peluang"), icon: Telescope },
  { label: "Top Movers", desc: "Gainer, loser, scanner", href: go("movers"), icon: Flame },
  { label: "Berita + AI", desc: "IDX dan media", href: go("berita"), icon: Newspaper },
  { label: "Kalkulator", desc: "Average, rights, dividen", href: go("kalkulator"), icon: Calculator },
];

/** Ringkasan pasar: breadth, sektor, gainer/loser, nilai transaksi, volume tak biasa, dan berita beranalisis AI. Semua dari data yang sudah ada. */
export function OverviewView() {
  const { data, error } = useIdx();
  const news = useApi<NewsData>("/api/stocks/news", 300_000);
  const m = useMemo(() => {
    const rows = (data?.rows ?? []).filter((r) => r.ch != null);
    const up = rows.filter((r) => (r.ch ?? 0) > 0.0001).length;
    const down = rows.filter((r) => (r.ch ?? 0) < -0.0001).length;
    const flat = rows.length - up - down;
    const liquid = rows.filter((r) => (r.value ?? 0) >= 1e9 && (r.price ?? 0) >= 50);
    const cap = rows.filter((r) => r.mcap && r.mcap > 0);
    const capSum = cap.reduce((a, r) => a + r.mcap!, 0);
    const chW = capSum ? cap.reduce((a, r) => a + r.ch! * r.mcap!, 0) / capSum : null;
    const byCh = [...liquid].sort((a, b) => (b.ch ?? 0) - (a.ch ?? 0));
    return {
      n: rows.length, up, down, flat, chW,
      value: rows.reduce((a, r) => a + (r.value ?? 0), 0),
      gainers: byCh.filter((r) => (r.ch ?? 0) > 0).slice(0, 6),
      losers: [...byCh].reverse().filter((r) => (r.ch ?? 0) < 0).slice(0, 6),
      active: [...rows].sort((a, b) => (b.value ?? 0) - (a.value ?? 0)).slice(0, 6),
      sectors: sectorStats(data?.rows ?? []),
      vol: volumeSignals(data?.rows ?? []).slice(0, 5),
    };
  }, [data]);

  const items = (news.data?.items ?? []).slice(0, 6);
  const ai = news.data?.ai ?? {};
  const sent = useMemo(() => {
    const c = { positif: 0, netral: 0, negatif: 0 };
    for (const i of news.data?.items ?? []) c[sentimentOf(i, ai[i.link])]++;
    return c;
  }, [news.data, ai]);
  const sentTotal = sent.positif + sent.netral + sent.negatif;

  return (
    <Gate data={data} error={error}>
      <div className="flex flex-col gap-3">
        <SourceBar data={data} error={error} />

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi label="Perubahan pasar" value={sign(m.chW, 2)} tone={toneCls(m.chW)} sub="proksi, bukan IHSG" />
          <Kpi label="Naik / Turun" value={<><span className="text-up">{m.up}</span><span className="text-fg-faint"> / </span><span className="text-down">{m.down}</span></>} sub={`${m.flat} tetap · ${m.n} saham`} />
          <Kpi label="Nilai transaksi" value={rp(m.value)} sub="semua saham, hari ini" />
          <Kpi label="Sentimen berita" value={sentTotal ? `${Math.round((sent.positif / sentTotal) * 100)}% positif` : "–"} sub={sentTotal ? `${sent.negatif} negatif · ${sentTotal} berita` : "menunggu berita"} />
        </div>

        <div className="rounded-2xl border border-line bg-panel/40 p-4">
          <div className="flex items-baseline justify-between text-[12px] text-fg-dim"><span>Breadth pasar</span><span>{m.n ? `${((m.up / m.n) * 100).toFixed(0)}% saham naik` : ""}</span></div>
          <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-raised" role="img" aria-label={`${m.up} naik, ${m.flat} tetap, ${m.down} turun`}>
            <span className="bg-up" style={{ width: `${m.n ? (m.up / m.n) * 100 : 0}%` }} />
            <span className="bg-fg-faint/60" style={{ width: `${m.n ? (m.flat / m.n) * 100 : 0}%` }} />
            <span className="bg-down" style={{ width: `${m.n ? (m.down / m.n) * 100 : 0}%` }} />
          </div>
        </div>

        <div className="grid gap-3 lg:grid-cols-3">
          <Panel title="Top gainer" meta="nilai ≥ Rp1M"><StockList rows={m.gainers} /></Panel>
          <Panel title="Top loser" meta="nilai ≥ Rp1M"><StockList rows={m.losers} /></Panel>
          <Panel title="Paling aktif" meta="nilai transaksi"><StockList rows={m.active.map((r) => ({ ...r, extra: rp(r.value) }))} /></Panel>
        </div>

        <div className="grid gap-3 lg:grid-cols-[3fr_2fr]">
          <Panel title="Peta sektor" meta="perubahan harian berbobot · klik untuk detail"><SectorStrip stats={m.sectors} /></Panel>
          <Panel title="Volume tak biasa" meta="proksi, bukan data broker">
            <StockList rows={m.vol.map((v) => ({ code: v.code, name: v.label, ch: v.ch, extra: `${v.rvol.toFixed(1)}×` }))} />
            <Link href={go("volume")} className="border-t border-line/60 px-4 py-2 text-[12px] text-tick hover:underline">Lihat semua →</Link>
          </Panel>
        </div>

        <Panel title="Berita terbaru" meta={news.data?.aiStatus ? `${news.data.aiStatus.analyzed}/${news.data.aiStatus.total} dianalisis AI` : "IDX + media"}>
          {sentTotal > 0 && (
            <div className="flex h-1.5 overflow-hidden bg-raised" aria-hidden>
              <span className="bg-up" style={{ width: `${(sent.positif / sentTotal) * 100}%` }} /><span className="bg-fg-faint/50" style={{ width: `${(sent.netral / sentTotal) * 100}%` }} /><span className="bg-down" style={{ width: `${(sent.negatif / sentTotal) * 100}%` }} />
            </div>
          )}
          {items.length === 0 ? <p className="px-4 py-4 text-fg-dim">{news.error ?? "Memuat berita..."}</p> : (
            <ul className="divide-y divide-line/60">
              {items.map((i) => (
                <li key={i.link}>
                  <Link href={go("berita")} className="flex items-start gap-3 px-4 py-2.5 transition hover:bg-raised/60">
                    <span className="mt-0.5 shrink-0"><SentimentChip value={sentimentOf(i, ai[i.link])} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-1 text-[13.5px]">{i.title}</span>
                      <span className="line-clamp-1 text-[12px] text-fg-faint">{ai[i.link]?.ringkasan ?? i.source}</span>
                    </span>
                    <span className="shrink-0 text-[11.5px] text-fg-faint">{i.kind === "idx" ? "IDX" : i.source.split(" ")[0]}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Link href={go("berita")} className="border-t border-line/60 px-4 py-2 text-[12px] text-tick hover:underline">Semua berita dan analisis →</Link>
        </Panel>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {SHORTCUTS.map((s) => (
            <Link key={s.label} href={s.href} className="group rounded-2xl border border-line bg-panel/40 p-3 transition hover:border-tick">
              <s.icon className="h-5 w-5 text-tick" aria-hidden />
              <p className="mt-2 text-[13px] font-semibold">{s.label}</p>
              <p className="text-[11.5px] text-fg-faint">{s.desc}</p>
            </Link>
          ))}
        </div>
        <p className="px-1 text-[12px] text-fg-faint">Bukan saran investasi. Data tertunda ±10 menit dari sumber tidak resmi; periksa ulang sebelum mengambil keputusan.</p>
      </div>
    </Gate>
  );
}
