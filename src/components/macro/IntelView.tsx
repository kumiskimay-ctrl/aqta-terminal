"use client";

import type { IntelData } from "@/app/api/intel/route";
import type { Insight, Regime } from "@/lib/intel";
import { Notice, Panel, SkeletonRows, useApi } from "@/components/ui";

const OVERALL: Record<string, string> = { "Konfluensi risk-on": "Semua pasar searah: berani ambil risiko", "Konfluensi risk-off": "Semua pasar searah: cenderung menghindar", "Divergen antar pasar": "Antar pasar berlawanan arah", Campuran: "Campuran", "Data kurang": "Data belum cukup" };
type Look = { title: string; pos: string; neg: string; neu: string };
const LOOK: Record<string, Look> = {
  "S&P 500": { title: "Bursa Amerika", pos: "Naik: investor global percaya diri", neg: "Turun: investor global waspada", neu: "Datar" },
  VIX: { title: "Indeks ketakutan (VIX)", pos: "Rendah: pasar tenang", neg: "Tinggi: pasar tegang", neu: "Normal" },
  "Indeks dolar (DXY)": { title: "Dolar AS", pos: "Melemah: menguntungkan aset berisiko", neg: "Menguat: menekan aset berisiko dan negara berkembang", neu: "Datar" },
  "Yield AS 10 th": { title: "Bunga obligasi AS", pos: "Turun: biaya modal lebih ringan", neg: "Naik: biaya modal lebih mahal", neu: "Stabil" },
  Bitcoin: { title: "Bitcoin", pos: "Tren naik", neg: "Tren turun", neu: "Menyamping" },
  "Breadth kripto 7 hari": { title: "Koin yang ikut naik (7 hari)", pos: "Mayoritas koin naik: kenaikan merata", neg: "Sedikit koin yang naik", neu: "Terbagi rata" },
  "Altcoin vs BTC 30 hari": { title: "Altcoin lawan Bitcoin", pos: "Altcoin lebih kuat dari Bitcoin", neg: "Altcoin tertinggal dari Bitcoin", neu: "Seimbang" },
  "Fear & Greed": { title: "Rasa takut atau serakah", pos: "Pelaku pasar serakah", neg: "Pelaku pasar takut", neu: "Netral" },
  IHSG: { title: "IHSG", pos: "Tren naik", neg: "Tren turun", neu: "Menyamping" },
  "Breadth IDX hari ini": { title: "Saham yang naik hari ini", pos: "Mayoritas saham naik", neg: "Mayoritas saham turun", neu: "Terbagi rata" },
  "USD/IDR": { title: "Rupiah", pos: "Menguat: arus asing lebih mudah masuk", neg: "Melemah: menekan arus asing", neu: "Stabil" },
};
const STATE = {
  "Risk-on": { name: "Pasar berani", say: "Investor sedang agresif membeli aset berisiko.", text: "text-up", bg: "bg-up/10 border-up/30", bar: "bg-up", icon: "↗" },
  "Risk-off": { name: "Pasar hati-hati", say: "Investor cenderung menghindari risiko dan berlindung.", text: "text-down", bg: "bg-down/10 border-down/30", bar: "bg-down", icon: "↘" },
  Campuran: { name: "Belum searah", say: "Sinyal positif dan negatif seimbang, belum ada arah yang tegas.", text: "text-warn", bg: "bg-warn/10 border-warn/30", bar: "bg-warn", icon: "→" },
  "Data kurang": { name: "Data belum cukup", say: "Belum bisa dinilai.", text: "text-fg-dim", bg: "bg-raised/40 border-line", bar: "bg-fg-faint", icon: "·" },
} as const;

function Gauge({ score }: { score: number | null }) {
  if (score == null) return null;
  const pos = Math.min(100, Math.max(0, (score + 1) * 50));
  return (
    <div>
      <div className="relative h-2 rounded-full bg-gradient-to-r from-down/60 via-raised to-up/60">
        <span className="absolute top-1/2 h-4 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-sm bg-fg shadow" style={{ left: `${pos}%` }} />
      </div>
      <div className="mt-1 flex justify-between text-[10.5px] text-fg-faint"><span>Hati-hati</span><span>Berani</span></div>
    </div>
  );
}

function MarketCard({ r }: { r: Regime }) {
  const st = STATE[r.label];
  const sorted = [...r.components].sort((a, b) => b.score - a.score);
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface/70 p-4">
      <div className="flex items-start justify-between gap-2">
        <div><div className="text-[12px] uppercase tracking-wide text-fg-dim">{r.market}</div><div className={`mt-0.5 text-[20px] font-semibold ${st.text}`}>{st.icon} {st.name}</div></div>
        <span className={`rounded-full border px-2.5 py-0.5 text-[11px] ${st.bg} ${st.text}`}>{r.n} indikator</span>
      </div>
      <Gauge score={r.score} />
      <p className="text-[12.5px] leading-snug text-fg-dim">{st.say}</p>
      <ul className="flex flex-col gap-2 border-t border-line/60 pt-3">
        {sorted.map((c) => {
          const lk = LOOK[c.name];
          const tone = c.score > 0.15 ? "up" : c.score < -0.15 ? "down" : "neu";
          const meaning = lk ? lk[tone === "up" ? "pos" : tone === "down" ? "neg" : "neu"] : c.text;
          return (
            <li key={c.name} className="flex items-start gap-2.5">
              <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold ${tone === "up" ? "bg-up/15 text-up" : tone === "down" ? "bg-down/15 text-down" : "bg-raised text-fg-faint"}`}>{tone === "up" ? "+" : tone === "down" ? "−" : "·"}</span>
              <div className="min-w-0">
                <div className="text-[13px] font-medium">{lk?.title ?? c.name}</div>
                <div className="text-[12px] text-fg-dim">{meaning}</div>
                <div className="mt-0.5 text-[11px] text-fg-faint">{c.text}</div>
              </div>
            </li>
          );
        })}
        {!r.components.length && <li className="text-[12px] text-fg-faint">Data belum cukup.</li>}
      </ul>
    </div>
  );
}

const wib = (ms: number | null) => (ms == null ? "–" : new Date(ms).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) + " WIB");
const r2 = (x: number | null | undefined) => (x == null ? "–" : x.toFixed(2));

function InsightCard({ x }: { x: Insight }) {
  const c = x.tone === "positif" ? "text-up" : x.tone === "negatif" ? "text-down" : "text-warn";
  return (
    <div className="rounded-lg border border-line/70 bg-raised/40 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <b className={`text-[14px] ${c}`}>{x.title}</b>
        <span className="chip">{x.markets.join(" × ")}</span>
        <span className="chip">keyakinan {x.confidence}/100</span>
        <span className="chip">{x.timeframe}</span>
      </div>
      <p className="mt-1.5 text-[13px] text-fg-dim">{x.summary}</p>
      <ul className="mt-2 space-y-1 text-[12.5px]">
        {x.evidence.map((e) => (
          <li key={e.text} className="text-fg-dim"><b className="font-medium text-fg">{e.kind === "aktual" ? "Data" : "Hitungan"}:</b> {e.text} <span className="text-fg-faint">({e.source}{e.asOf ? `, ${wib(e.asOf)}` : ""})</span></li>
        ))}
      </ul>
      <p className="mt-2 text-[12px] text-fg-faint">Dasar keyakinan: {x.confidenceWhy}.</p>
      <div className="mt-2 grid gap-2 text-[12.5px] sm:grid-cols-3">
        <div><p className="font-medium">Risiko</p><ul className="mt-0.5 list-disc pl-4 text-fg-dim">{x.risks.map((r) => <li key={r}>{r}</li>)}</ul></div>
        <div><p className="font-medium">Skenario alternatif</p><p className="mt-0.5 text-fg-dim">{x.alternative}</p></div>
        <div><p className="font-medium">Batal bila</p><ul className="mt-0.5 list-disc pl-4 text-fg-dim">{x.invalidation.map((r) => <li key={r}>{r}</li>)}</ul></div>
      </div>
    </div>
  );
}

type Corr = IntelData["correlations"][number];
type CorrCell = Corr["r30"];

function corrVerdict(c: Corr): { text: string; tone: string } {
  const x = c.r90 ?? c.r180 ?? c.r30;
  if (!x) return { text: "Data belum cukup", tone: "text-fg-faint" };
  if (!x.sig) return { text: "Belum ada hubungan yang jelas", tone: "text-fg-dim" };
  const a = Math.abs(x.r);
  const arah = x.r > 0 ? "searah" : "berlawanan";
  if (a >= 0.5) return { text: `Cenderung kuat ${arah}`, tone: x.r > 0 ? "text-up" : "text-down" };
  if (a >= 0.3) return { text: `Cenderung ${arah}`, tone: x.r > 0 ? "text-up" : "text-down" };
  return { text: `Hubungan lemah, sedikit ${arah}`, tone: "text-fg-dim" };
}

/** Bar arah: pusat = 0, kanan = searah (hijau), kiri = berlawanan (merah). */
function CorrBar({ label, x }: { label: string; x: CorrCell }) {
  if (!x) return <div className="grid grid-cols-[3.2rem_1fr_3.2rem] items-center gap-2 text-[12px] text-fg-faint"><span>{label}</span><span className="h-1.5 rounded-full bg-raised/50" /><span className="text-right">–</span></div>;
  const w = Math.min(Math.abs(x.r), 1) * 50;
  return (
    <div className={`grid grid-cols-[3.2rem_1fr_3.2rem] items-center gap-2 text-[12px] ${x.sig ? "" : "opacity-45"}`} title={`${x.n} hari data${x.sig ? "" : "; belum signifikan"}`}>
      <span className="text-fg-dim">{label}</span>
      <span className="relative h-1.5 rounded-full bg-raised/60">
        <span className="absolute inset-y-[-2px] left-1/2 w-px bg-line" />
        <span className={`absolute inset-y-0 rounded-full ${x.r >= 0 ? "bg-up" : "bg-down"}`} style={x.r >= 0 ? { left: "50%", width: `${w}%` } : { right: "50%", width: `${w}%` }} />
      </span>
      <span className={`text-right font-mono tabular-nums ${x.sig ? "font-semibold text-fg" : "text-fg-dim"}`}>{x.r > 0 ? "+" : x.r < 0 ? "−" : ""}{Math.abs(x.r).toFixed(2)}</span>
    </div>
  );
}

function CorrCard({ c }: { c: Corr }) {
  const v = corrVerdict(c);
  const shift = c.r30 && c.r180 && c.r30.sig && Math.abs(c.r30.r - (c.r180?.r ?? 0)) > 0.4;
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-line/60 bg-surface/60 p-4">
      <div>
        <p className="text-[14px] font-semibold">{c.pair.replace("-", " dan ")}</p>
        <p className={`mt-0.5 text-[13px] font-medium ${v.tone}`}>{v.text}</p>
      </div>
      <div className="flex flex-col gap-1.5">
        <CorrBar label="30 hari" x={c.r30} />
        <CorrBar label="90 hari" x={c.r90} />
        <CorrBar label="180 hari" x={c.r180} />
      </div>
      <div className="mt-auto flex flex-col gap-1 text-[12px] leading-snug text-fg-dim">
        <p>{c.lead ? `Satu pasar cenderung bergerak lebih dulu sehari sebelum yang lain (r ${r2(c.lead.c.r)}).` : "Tidak ada bukti satu pasar mendahului yang lain."}</p>
        {shift && <p className="text-warn">Hubungan 30 hari jauh berbeda dari 180 hari: kemungkinan sedang berganti suasana.</p>}
        {c.note && !shift && <p>{c.note}</p>}
      </div>
    </div>
  );
}

/** Intelijen lintas pasar: rezim tiap pasar, konfluensi, divergensi, korelasi yang diuji signifikansinya, kualitas data. */
export function IntelView() {
  const { data, error } = useApi<IntelData>("/api/intel", 300_000);
  if (!data) return error ? <Notice error>{error}</Notice> : <div className="panel"><SkeletonRows rows={10} /></div>;
  return (
    <div className="flex flex-col gap-3">
      <Panel title="Suasana pasar saat ini" meta={data.stale ? "data lama" : undefined}>
        <div className="space-y-4 p-4">
          <div className="rounded-2xl border border-line bg-gradient-to-br from-surface via-surface to-tick/10 p-4">
            <div className="text-[18px] font-semibold">{OVERALL[data.overall.label] ?? data.overall.label}</div>
            <p className="mt-1 text-[13px] text-fg-dim">{data.overall.note}</p>
            <div className="mt-3 flex flex-wrap gap-2 text-[12px]">
              <span className="rounded-full border border-up/30 bg-up/10 px-3 py-1 text-up">{data.overall.align} pasar berani</span>
              <span className="rounded-full border border-warn/30 bg-warn/10 px-3 py-1 text-warn">{data.regimes.filter((r) => r.label === "Campuran").length} belum searah</span>
              <span className="rounded-full border border-down/30 bg-down/10 px-3 py-1 text-down">{data.overall.against} pasar hati-hati</span>
            </div>
          </div>
          <div className="grid gap-3 lg:grid-cols-3">{data.regimes.map((r) => <MarketCard key={r.market} r={r} />)}</div>
          <p className="text-[11.5px] leading-snug text-fg-faint">Berani berarti investor agresif membeli aset berisiko; hati-hati berarti sebaliknya. Skala dihitung dari rata-rata indikator di atas. Informasi riset, bukan saran investasi.</p>
        </div>
      </Panel>

      <Panel title="Temuan penting" meta={`${data.insights.length} temuan`}>
        <div className="space-y-3 p-4">
          {data.insights.length ? data.insights.map((x) => <InsightCard key={x.id} x={x} />) : <Notice>Saat ini tidak ada pola lintas pasar yang menonjol. Temuan hanya ditampilkan bila ada bukti yang cukup.</Notice>}
          {data.anomalies.length > 0 && (
            <div className="rounded-lg border border-warn/40 p-3">
              <p className="text-[13px] font-medium text-warn">Perlu diperhatikan</p>
              <ul className="mt-1 list-disc space-y-1 pl-4 text-[12.5px] text-fg-dim">{data.anomalies.map((a) => <li key={a}>{a}</li>)}</ul>
            </div>
          )}
        </div>
      </Panel>

      <Panel title="Seberapa searah antar pasar" meta="korelasi harian">
        <div className="p-4">
          {data.correlations.length ? (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{data.correlations.map((c) => <CorrCard key={c.pair} c={c} />)}</div>
          ) : <Notice>Riwayat harga belum cukup untuk menghitung korelasi.</Notice>}
          <p className="mt-4 text-[12px] leading-relaxed text-fg-faint">Bar ke kanan berarti dua pasar cenderung naik-turun bersama, ke kiri berarti berlawanan, di tengah berarti tidak berkaitan. Bar yang redup belum cukup kuat dijadikan acuan. Korelasi bukan sebab-akibat.</p>
        </div>
      </Panel>

      <Panel title="Sumber dan kesegaran data">
        <div className="space-y-3 p-4">
          <div className="overflow-x-auto"><table className="w-full text-left text-[12.5px]"><tbody className="divide-y divide-line/70">
            {data.quality.map((q) => <tr key={q.name}><td className="px-2 py-1.5 font-medium">{q.name}</td><td className={`px-2 py-1.5 ${q.status === "segar" ? "text-up" : q.status === "usang" ? "text-warn" : "text-down"}`}>{q.status}</td><td className="px-2 py-1.5 font-mono text-fg-dim">{q.asOf ? wib(q.asOf) : "–"}</td><td className="px-2 py-1.5 text-fg-dim">{q.note}</td></tr>)}
          </tbody></table></div>
          <ul className="list-disc space-y-1 pl-4 text-[12.5px] text-fg-dim">{data.limits.map((l) => <li key={l}>{l}</li>)}</ul>
        </div>
      </Panel>
    </div>
  );
}
