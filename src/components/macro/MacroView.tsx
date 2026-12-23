"use client";

import { explainEvent } from "@/lib/calendarInfo";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import type { CurvePoint, MacroData, Quote } from "@/app/api/macro/route";
import { advancedConfig } from "@/components/ChartPanel";
import { TvWidget } from "@/components/TvWidget";
import { Notice, Panel, Pills, SkeletonRows, Tabs, freshness, useApi } from "@/components/ui";
import { price } from "@/lib/format";

type Tab = "markets" | "indicators" | "curve" | "calendar";
const TABS: [Tab, string][] = [
  ["markets", "Pasar global"],
  ["indicators", "Indikator ekonomi"],
  ["curve", "Kurva yield"],
  ["calendar", "Kalender ekonomi"],
];

const HEADLINE = ["IDX:COMPOSITE", "FX_IDC:USDIDR", "SP:SPX", "TVC:DXY", "TVC:GOLD", "TVC:US10Y", "NYMEX:CL1!", "BITSTAMP:BTCUSD"];

/** Sel persen dengan latar hijau/merah sesuai besarnya. */
function Heat({ v, scale = 10 }: { v: number | null; scale?: number }) {
  if (v == null) return <span className="text-fg-dim">–</span>;
  const a = Math.min(1, Math.abs(v) / scale) * 0.32 + 0.04;
  const bg = v >= 0 ? `rgba(34,211,154,${a})` : `rgba(255,79,107,${a})`;
  return (
    <span className={`inline-block min-w-[58px] rounded px-1.5 py-0.5 text-right font-mono text-[11.5px] ${v >= 0 ? "text-up" : "text-down"}`} style={{ background: bg }}>
      {v > 0 ? "+" : ""}
      {v.toFixed(2)}%
    </span>
  );
}

function ratingLabel(r: number | null): [string, string] {
  if (r == null) return ["–", "text-fg-dim"];
  if (r > 0.5) return ["Beli kuat", "text-up"];
  if (r > 0.1) return ["Beli", "text-up"];
  if (r < -0.5) return ["Jual kuat", "text-down"];
  if (r < -0.1) return ["Jual", "text-down"];
  return ["Netral", "text-fg-dim"];
}

/** Posisi harga dalam rentang 52 minggu. */
function Range52({ q }: { q: Quote }) {
  if (q.close == null || q.high52 == null || q.low52 == null || q.high52 <= q.low52) return <span className="text-fg-dim">–</span>;
  const p = Math.max(0, Math.min(100, ((q.close - q.low52) / (q.high52 - q.low52)) * 100));
  return (
    <span className="ml-auto block w-24" title={`${price(q.low52)} – ${price(q.high52)}`}>
      <span className="relative block h-1.5 rounded-full bg-gradient-to-r from-down/50 via-raised to-up/50">
        <span className="absolute top-1/2 h-3 w-1 -translate-y-1/2 rounded-full bg-fg" style={{ left: `calc(${p}% - 2px)` }} />
      </span>
    </span>
  );
}

function ChartBox({ symbol, label }: { symbol: string; label: string }) {
  const config = useMemo(() => advancedConfig(symbol, "D", { hide_side_toolbar: true }), [symbol]);
  return (
    <Panel title={label} meta={symbol} className="h-[440px] xl:h-[calc(100dvh-210px)]">
      <TvWidget key={symbol} script="embed-widget-advanced-chart" config={config} />
    </Panel>
  );
}

function Markets({ data }: { data: MacroData }) {
  const all = data.groups.flatMap((g) => g.quotes);
  const [sel, setSel] = useState<Quote>(all[0]);
  const head = HEADLINE.map((s) => all.find((q) => q.symbol === s)).filter((q): q is Quote => !!q);
  return (
    <div className="flex flex-col gap-3">
      <div className="no-scrollbar -mx-3 flex gap-2 overflow-x-auto px-3 sm:mx-0 sm:grid sm:grid-cols-4 sm:px-0 xl:grid-cols-8">
        {head.map((q) => (
          <button
            key={q.symbol}
            type="button"
            onClick={() => setSel(q)}
            aria-pressed={sel?.symbol === q.symbol}
            className="panel min-w-[150px] px-3 py-2.5 text-left transition hover:border-tick/40 aria-pressed:border-tick/60"
          >
            <p className="truncate text-[11.5px] text-fg-dim">{q.label}</p>
            <p className="mt-0.5 font-mono text-[16px] font-semibold">{price(q.close)}</p>
            <p className={`font-mono text-[11.5px] ${(q.ch1d ?? 0) >= 0 ? "text-up" : "text-down"}`}>
              {(q.ch1d ?? 0) > 0 ? "▲" : "▼"} {Math.abs(q.ch1d ?? 0).toFixed(2)}%
            </p>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-3">
          {data.groups.map((g) => (
            <Panel key={g.id} title={g.name} meta={freshness(data, null)}>
              <div className="overflow-x-auto">
                <table className="w-full text-[12.5px]">
                  <thead className="text-[11px] text-fg-dim">
                    <tr>
                      <th className="sticky left-0 bg-panel px-3 py-2 text-left font-medium">Nama</th>
                      <th className="px-2 py-2 text-right font-medium">Terakhir</th>
                      <th className="px-1 py-2 text-right font-medium">1H</th>
                      <th className="px-1 py-2 text-right font-medium">1M</th>
                      <th className="hidden px-1 py-2 text-right font-medium sm:table-cell">1B</th>
                      <th className="hidden px-1 py-2 text-right font-medium md:table-cell">YTD</th>
                      <th className="hidden px-1 py-2 text-right font-medium md:table-cell">1T</th>
                      <th className="hidden px-2 py-2 text-right font-medium lg:table-cell">52 mgg</th>
                      <th className="hidden px-3 py-2 text-right font-medium lg:table-cell">Teknikal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {g.quotes.map((q) => {
                      const [rl, rt] = ratingLabel(q.rating);
                      const active = sel?.symbol === q.symbol;
                      return (
                        <tr
                          key={q.symbol}
                          onClick={() => setSel(q)}
                          className={`cursor-pointer border-t border-line/50 transition hover:bg-hover ${active ? "bg-raised" : ""}`}
                        >
                          <td className={`sticky left-0 px-3 py-2 ${active ? "bg-raised" : "bg-panel"}`}>
                            <span className="block truncate font-medium">{q.label}</span>
                            <span className="block font-mono text-[10.5px] text-fg-dim">{q.symbol.split(":")[1]}</span>
                          </td>
                          <td className="px-2 py-2 text-right font-mono">{price(q.close)}</td>
                          <td className="px-1 py-2 text-right">
                            <Heat v={q.ch1d} scale={3} />
                          </td>
                          <td className="px-1 py-2 text-right">
                            <Heat v={q.ch1w} scale={6} />
                          </td>
                          <td className="hidden px-1 py-2 text-right sm:table-cell">
                            <Heat v={q.ch1m} scale={12} />
                          </td>
                          <td className="hidden px-1 py-2 text-right md:table-cell">
                            <Heat v={q.chYtd} scale={30} />
                          </td>
                          <td className="hidden px-1 py-2 text-right md:table-cell">
                            <Heat v={q.ch1y} scale={40} />
                          </td>
                          <td className="hidden px-2 py-2 lg:table-cell">
                            <Range52 q={q} />
                          </td>
                          <td className={`hidden px-3 py-2 text-right text-[12px] font-medium lg:table-cell ${rt}`}>{rl}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Panel>
          ))}
        </div>
        <div className="order-first xl:order-none">
          <div className="xl:sticky xl:top-3">{sel && <ChartBox symbol={sel.symbol} label={sel.label} />}</div>
        </div>
      </div>
    </div>
  );
}

function fmtInd(v: number | null, id: string) {
  if (v == null) return "–";
  if (id === "BOT") {
    const a = Math.abs(v);
    const s = a >= 1e9 ? `${(v / 1e9).toFixed(1)}M` : a >= 1e6 ? `${(v / 1e6).toFixed(0)}jt` : v.toFixed(0);
    return s;
  }
  return `${v.toFixed(Math.abs(v) >= 100 ? 0 : 2)}`;
}

/** Warna sel: arah perubahan vs rilis sebelumnya, dinilai baik/buruk per indikator. */
const HIGHER_IS_GOOD: Record<string, boolean | null> = { GDPYY: true, GDPQQ: true, INTR: null, IRYY: false, UR: false, GBP: true, GDG: false, CAG: true, BOT: true, RSYY: true };

function Indicators({ data }: { data: MacroData }) {
  const [sel, setSel] = useState<{ symbol: string; label: string }>({ symbol: "ECONOMICS:IDIRYY", label: "Indonesia · Inflasi YoY" });
  return (
    <div className="grid grid-cols-1 gap-3 2xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <Panel title="Indikator ekonomi 23 negara" meta={`rilis terbaru · klik sel untuk grafik historis · ${freshness(data, null)}`}>
        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px]">
            <thead className="text-[11px] text-fg-dim">
              <tr>
                <th className="sticky left-0 z-10 bg-panel px-3 py-2 text-left font-medium">Negara</th>
                {data.indicators.map((i) => (
                  <th key={i.id} className="px-2 py-2 text-right font-medium whitespace-nowrap">
                    {i.label}
                    <span className="block text-[10px] font-normal opacity-70">{i.unit}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.countries.map((c) => (
                <tr key={c.code} className={`border-t border-line/50 ${c.code === "ID" ? "bg-tick/[0.05]" : ""}`}>
                  <td className={`sticky left-0 z-10 px-3 py-2 whitespace-nowrap ${c.code === "ID" ? "bg-[#14130f]" : "bg-panel"}`}>
                    <span className="mr-2">{c.flag}</span>
                    <span className="font-medium">{c.name}</span>
                  </td>
                  {data.indicators.map((i) => {
                    const cell = c.cells[i.id];
                    const diff = cell.value != null && cell.previous != null ? cell.value - cell.previous : 0;
                    const good = HIGHER_IS_GOOD[i.id];
                    const t = Math.abs(diff) < 1e-9 || good == null ? "text-fg-dim" : diff > 0 === good ? "text-up" : "text-down";
                    const active = sel.symbol === cell.symbol;
                    return (
                      <td key={i.id} className="px-1 py-1 text-right">
                        <button
                          type="button"
                          disabled={cell.value == null}
                          onClick={() => setSel({ symbol: cell.symbol, label: `${c.name} · ${i.label}` })}
                          title={cell.previous != null ? `Sebelumnya: ${fmtInd(cell.previous, i.id)}` : undefined}
                          className={`w-full rounded-md px-1.5 py-1 text-right font-mono transition hover:bg-hover disabled:cursor-default ${active ? "bg-raised ring-1 ring-tick/60" : ""}`}
                        >
                          {fmtInd(cell.value, i.id)}
                          {Math.abs(diff) > 1e-9 && <span className={`ml-1 text-[10px] ${t}`}>{diff > 0 ? "▲" : "▼"}</span>}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-line/70 px-3 py-2 text-[11px] text-fg-dim">
          ▲▼ = arah vs rilis sebelumnya. Hijau = membaik, merah = memburuk (suku bunga netral). Neraca dagang dalam mata uang yang dilaporkan tiap negara (M = miliar).
        </p>
      </Panel>
      <div className="2xl:sticky 2xl:top-3 2xl:self-start">
        <ChartBox symbol={sel.symbol} label={sel.label} />
      </div>
    </div>
  );
}

/** Grafik kurva yield SVG: sekarang vs 1 bulan vs 1 tahun lalu. */
function CurveChart({ points }: { points: CurvePoint[] }) {
  const W = 760;
  const H = 320;
  const pad = { l: 44, r: 16, t: 16, b: 34 };
  const vals = points.flatMap((p) => [p.now, p.m1, p.y1]).filter((v): v is number => v != null);
  if (!vals.length) return <Notice>Data kurva tidak tersedia.</Notice>;
  const lo = Math.floor(Math.min(...vals) * 2) / 2 - 0.25;
  const hi = Math.ceil(Math.max(...vals) * 2) / 2 + 0.25;
  const x = (i: number) => pad.l + (i / Math.max(1, points.length - 1)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b);
  const line = (k: "now" | "m1" | "y1") =>
    points
      .map((p, i) => (p[k] == null ? null : `${x(i)},${y(p[k]!)}`))
      .filter(Boolean)
      .join(" ");
  const ticks: number[] = [];
  const step = hi - lo > 4 ? 1 : 0.5;
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(v);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Kurva yield">
      <defs>
        <linearGradient id="yc" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#ffab2e" stopOpacity="0.28" />
          <stop offset="1" stopColor="#ffab2e" stopOpacity="0" />
        </linearGradient>
      </defs>
      {ticks.map((v) => (
        <g key={v}>
          <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="rgba(255,255,255,0.05)" />
          <text x={pad.l - 8} y={y(v) + 4} textAnchor="end" className="fill-fg-dim font-mono text-[11px]">
            {v.toFixed(step < 1 ? 1 : 0)}%
          </text>
        </g>
      ))}
      {points.map((p, i) => (
        <text key={p.tenor} x={x(i)} y={H - 10} textAnchor="middle" className="fill-fg-dim font-mono text-[11px]">
          {p.tenor.replace(/^0/, "")}
        </text>
      ))}
      <polygon points={`${x(0)},${H - pad.b} ${line("now")} ${x(points.length - 1)},${H - pad.b}`} fill="url(#yc)" />
      <polyline points={line("y1")} fill="none" stroke="#9aa7a1" strokeWidth="1.5" strokeDasharray="2 4" />
      <polyline points={line("m1")} fill="none" stroke="#38d4f5" strokeWidth="1.5" strokeDasharray="6 4" />
      <polyline points={line("now")} fill="none" stroke="#ffab2e" strokeWidth="2.5" />
      {points.map((p, i) =>
        p.now == null ? null : (
          <g key={p.tenor}>
            <circle cx={x(i)} cy={y(p.now)} r="3.5" fill="#ffab2e" />
            <text x={x(i)} y={y(p.now) - 9} textAnchor="middle" className="fill-fg font-mono text-[10.5px]">
              {p.now.toFixed(2)}
            </text>
          </g>
        ),
      )}
    </svg>
  );
}

function Curve({ data }: { data: MacroData }) {
  const [code, setCode] = useState("US");
  const c = data.curves.find((k) => k.code === code) ?? data.curves[0];
  const get = (pts: CurvePoint[], t: string) => pts.find((p) => p.tenor === t)?.now ?? null;
  const spread = (pts: CurvePoint[]) => {
    const a = get(pts, "10Y");
    const b = get(pts, "02Y") ?? get(pts, "01Y");
    return a != null && b != null ? a - b : null;
  };
  const sp = spread(c.points);
  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <Panel title={`Kurva yield ${c.name}`} meta={freshness(data, null)}>
        <div className="border-b border-line/70 px-3 py-2">
          <Pills options={data.curves.map((k) => [k.code, k.name] as [string, string])} value={code} onChange={setCode} />
        </div>
        <div className="flex flex-wrap items-center gap-4 px-4 pt-3 text-[12px]">
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-5 bg-tick" /> Sekarang
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-0 w-5 border-t-2 border-dashed border-wallet" /> 1 bulan lalu
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-0 w-5 border-t-2 border-dotted border-fg-dim" /> 1 tahun lalu
          </span>
          {sp != null && (
            <span className={`ml-auto rounded-full px-2.5 py-0.5 font-mono text-[11.5px] ${sp < 0 ? "bg-down/15 text-down" : "bg-up/15 text-up"}`}>
              Spread 10Y−2Y {sp >= 0 ? "+" : ""}
              {(sp * 100).toFixed(0)} bps {sp < 0 ? "· TERBALIK" : ""}
            </span>
          )}
        </div>
        <div className="p-3">
          <CurveChart points={c.points} />
        </div>
      </Panel>
      <Panel title="Perbandingan negara">
        <table className="w-full text-[12.5px]">
          <thead className="text-[11px] text-fg-dim">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Negara</th>
              <th className="px-2 py-2 text-right font-medium">2Y</th>
              <th className="px-2 py-2 text-right font-medium">10Y</th>
              <th className="px-2 py-2 text-right font-medium">30Y</th>
              <th className="px-3 py-2 text-right font-medium">10Y−2Y</th>
            </tr>
          </thead>
          <tbody>
            {data.curves.map((k) => {
              const s = spread(k.points);
              return (
                <tr key={k.code} onClick={() => setCode(k.code)} className={`cursor-pointer border-t border-line/50 hover:bg-hover ${k.code === code ? "bg-raised" : ""}`}>
                  <td className="px-3 py-2 font-medium">{k.name}</td>
                  <td className="px-2 py-2 text-right font-mono">{(get(k.points, "02Y") ?? get(k.points, "01Y"))?.toFixed(2) ?? "–"}</td>
                  <td className="px-2 py-2 text-right font-mono">{get(k.points, "10Y")?.toFixed(2) ?? "–"}</td>
                  <td className="px-2 py-2 text-right font-mono">{get(k.points, "30Y")?.toFixed(2) ?? "–"}</td>
                  <td className={`px-3 py-2 text-right font-mono ${s == null ? "" : s < 0 ? "text-down" : "text-up"}`}>{s == null ? "–" : `${s >= 0 ? "+" : ""}${(s * 100).toFixed(0)}`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="border-t border-line/70 px-3 py-2 text-[11px] text-fg-dim">
          Kurva terbalik (yield jangka pendek &gt; jangka panjang) secara historis sering mendahului resesi. Indonesia memakai tenor 1Y bila 2Y tidak tersedia.
        </p>
      </Panel>
    </div>
  );
}

const CAL_COUNTRIES: [string, string][] = [
  ["id,us,cn,eu,jp,gb", "Utama + Indonesia"],
  ["id", "Indonesia"],
  ["us", "AS"],
  ["cn", "Tiongkok"],
  ["eu,de,fr", "Eropa"],
  ["jp,kr,sg,my,th,ph,in,au", "Asia Pasifik"],
];

interface CalRow {
  id: string;
  ts: number;
  country: string;
  title: string;
  period: string | null;
  importance: -1 | 0 | 1;
  actual: string | null;
  forecast: string | null;
  previous: string | null;
}
const CAL_NAME: Record<string, string> = { ID: "Indonesia", US: "AS", CN: "Tiongkok", EU: "Zona Euro", DE: "Jerman", FR: "Prancis", IT: "Italia", ES: "Spanyol", GB: "Inggris", JP: "Jepang", KR: "Korsel", SG: "Singapura", MY: "Malaysia", TH: "Thailand", PH: "Filipina", IN: "India", AU: "Australia", NZ: "Selandia Baru", HK: "Hong Kong", TW: "Taiwan", VN: "Vietnam", CA: "Kanada", CH: "Swiss", BR: "Brasil", MX: "Meksiko", TR: "Turki", ZA: "Afrika Selatan", SA: "Arab Saudi", RU: "Rusia" };
const dayFmt = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", weekday: "long", day: "numeric", month: "long" });
const timeFmt = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hour12: false });
const wibDay = (ms: number) => new Date(ms + 7 * 3_600_000).toISOString().slice(0, 10);
const numOf = (v: string | null) => (v === null ? NaN : parseFloat(v.replace(/,/g, "")));

function Calendar() {
  const [countries, setCountries] = useState(CAL_COUNTRIES[0][0]);
  const [imp, setImp] = useState("0,1");
  const { data, error } = useApi<{ at: number; events: CalRow[] }>(`/api/calendar?countries=${encodeURIComponent(countries)}&imp=${encodeURIComponent(imp)}`, 5 * 60_000);
  const now = Date.now();
  const today = wibDay(now);
  const groups = useMemo(() => {
    const g = new Map<string, CalRow[]>();
    for (const e of data?.events ?? []) {
      const k = wibDay(e.ts);
      const a = g.get(k) ?? [];
      a.push(e);
      g.set(k, a);
    }
    return [...g.entries()];
  }, [data]);
  const dot = (i: number) => (i === 1 ? "bg-down" : i === 0 ? "bg-tick" : "bg-fg-faint");
  return (
    <Panel title="Kalender ekonomi" meta="jadwal rilis, konsensus, aktual · WIB" className="h-[calc(100dvh-190px)] min-h-[560px]">
      <div className="flex flex-col gap-2 border-b border-line/70 px-3 py-2 sm:flex-row sm:items-center">
        <Pills options={CAL_COUNTRIES} value={countries} onChange={setCountries} />
        <div className="sm:ml-auto">
          <Pills
            options={[
              ["0,1", "Sedang & tinggi"],
              ["1", "Hanya penting"],
              ["-1,0,1", "Semua"],
            ]}
            value={imp}
            onChange={setImp}
          />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {error && <Notice error>Jadwal belum bisa dimuat. Coba lagi sebentar atau muat ulang halaman.</Notice>}
        {!data && !error && <SkeletonRows rows={10} />}
        {data && groups.length === 0 && <Notice>Tidak ada jadwal rilis untuk filter ini.</Notice>}
        {groups.map(([day, rows]) => (
          <section key={day}>
            <h3 className={`sticky top-0 z-10 bg-panel/95 px-4 py-2.5 text-[13px] font-semibold backdrop-blur ${day === today ? "text-tick" : "text-fg"}`}>
              {dayFmt.format(new Date(rows[0].ts))}
              {day === today ? " · hari ini" : ""}
            </h3>
            <div className="flex flex-col gap-1.5 px-2 pb-3">
              {rows.map((e) => {
                const past = e.ts < now;
                const a = numOf(e.actual);
                const f = numOf(e.forecast);
                const diff = Number.isFinite(a) && Number.isFinite(f) && a !== f ? (a > f ? "up" : "down") : null;
                const info = explainEvent(e.title);
                return (
                  <div key={e.id} className={`grid grid-cols-[3.2rem_minmax(0,1fr)] gap-x-3 gap-y-2 rounded-2xl bg-raised/30 px-4 py-3 text-[13px] transition hover:bg-raised/60 lg:grid-cols-[3.2rem_minmax(0,1fr)_17rem] ${past ? "opacity-80" : ""}`}>
                    <div className="pt-0.5">
                      <p className="font-mono text-[13px] font-semibold">{timeFmt.format(new Date(e.ts))}</p>
                      <span className={`mt-1.5 inline-block size-2 rounded-full ${dot(e.importance)}`} title={e.importance === 1 ? "Dampak tinggi" : e.importance === 0 ? "Dampak sedang" : "Dampak rendah"} />
                    </div>
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="rounded-md bg-surface px-1.5 py-0.5 font-mono text-[11px] font-semibold text-fg-dim" title={CAL_NAME[e.country] ?? e.country}>{e.country}</span>
                        <span className="text-[14px] font-semibold">{info?.name ?? e.title}</span>
                        {e.period && <span className="text-[11.5px] text-fg-faint">{e.period}</span>}
                      </p>
                      {info ? (
                        <p className="mt-1 text-[12.5px] leading-relaxed text-fg-dim">
                          {info.about} <span className="text-fg-faint">{info.why}</span>
                        </p>
                      ) : (
                        <p className="mt-1 text-[12px] text-fg-faint">{e.title}</p>
                      )}
                      {info && info.name !== e.title && <p className="mt-0.5 text-[11px] text-fg-faint">{e.title}</p>}
                    </div>
                    <div className="col-span-2 grid grid-cols-3 gap-2 rounded-xl bg-canvas/40 px-3 py-2 text-center lg:col-span-1 lg:self-center">
                      <div>
                        <p className="text-[10.5px] text-fg-faint">Aktual</p>
                        <p className="font-mono text-[14px] font-bold tabular-nums">{e.actual ?? <span className="font-normal text-fg-faint">–</span>}</p>
                      </div>
                      <div>
                        <p className="text-[10.5px] text-fg-faint">Perkiraan</p>
                        <p className="font-mono text-[13px] tabular-nums text-fg-dim">{e.forecast ?? "–"}</p>
                      </div>
                      <div>
                        <p className="text-[10.5px] text-fg-faint">Sebelumnya</p>
                        <p className="font-mono text-[13px] tabular-nums text-fg-dim">{e.previous ?? "–"}</p>
                      </div>
                      {diff && (
                        <p className={`col-span-3 rounded-md px-2 py-0.5 text-[11px] font-medium ${diff === "up" ? "bg-tick/15 text-tick" : "bg-warn/15 text-warn"}`}>
                          {diff === "up" ? "Di atas perkiraan" : "Di bawah perkiraan"}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </Panel>
  );
}

/**
 * Makro ala Trading Economics: pasar global, indikator 23 negara, kurva yield, kalender ekonomi.
 * Dipakai di halaman Makro (`/macro?tab=`) dan di dalam ekosistem saham (`/stocks?tab=makro&m=`).
 */
export function MacroView({ basePath = "/macro", param = "tab", fixed }: { basePath?: string; param?: string; fixed?: Record<string, string> }) {
  const params = useSearchParams();
  const router = useRouter();
  const tab = (TABS.find(([id]) => id === params.get(param))?.[0] ?? "markets") as Tab;
  const go = (t: Tab) => {
    const q = new URLSearchParams({ ...(fixed ?? {}), [param]: t });
    router.replace(`${basePath}?${q.toString()}`, { scroll: false });
  };
  const { data, error } = useApi<MacroData>(tab === "calendar" ? null : "/api/macro", 120_000);
  return (
    <div className="flex flex-col gap-3">
      <Tabs tabs={TABS} value={tab} onChange={go} className="self-start max-w-full" />
      {tab === "calendar" ? (
        <Calendar />
      ) : !data ? (
        error ? (
          <Notice error>{error}</Notice>
        ) : (
          <div className="panel">
            <SkeletonRows rows={12} />
          </div>
        )
      ) : tab === "markets" ? (
        <Markets data={data} />
      ) : tab === "indicators" ? (
        <Indicators data={data} />
      ) : (
        <Curve data={data} />
      )}
    </div>
  );
}
