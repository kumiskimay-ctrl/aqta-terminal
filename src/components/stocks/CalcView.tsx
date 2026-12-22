"use client";

import { useState, type ReactNode } from "react";
import { BarChart3, FileText, Gift, TrendingDown, Wallet, type LucideIcon } from "lucide-react";
import { Panel } from "@/components/ui";
import { allocate, averageDown, dividendSim, lotsForTarget, recoveryFromLoss, recoveryFromPrices, rightsIssue } from "@/lib/stocks/calc";
import { Field, toneCls } from "./shared";

const n = (s: string) => (s.trim() === "" ? NaN : Number(s));
const num = (x: number | null | undefined, d = 0) => (x == null || !Number.isFinite(x) ? "–" : x.toLocaleString("id-ID", { maximumFractionDigits: d, minimumFractionDigits: d }));
const rupiah = (x: number | null | undefined, d = 0) => (x == null || !Number.isFinite(x) ? "–" : `Rp${num(x, d)}`);
const pct = (x: number | null | undefined, d = 2) => (x == null || !Number.isFinite(x) ? "–" : `${x > 0 ? "+" : ""}${num(x, d)}%`);

function Out({ label, value, tone, big }: { label: string; value: ReactNode; tone?: number | null; big?: boolean }) {
  return (
    <div className="rounded-lg border border-line bg-canvas/40 px-3 py-2">
      <div className="text-[11.5px] text-fg-dim">{label}</div>
      <div className={`font-mono ${big ? "text-[18px]" : "text-[14px]"} font-semibold ${tone != null ? toneCls(tone) : ""}`}>{value}</div>
    </div>
  );
}
const Hint = ({ children }: { children: ReactNode }) => <p className="text-[12px] text-fg-faint">{children}</p>;
const Empty = () => <p className="text-fg-dim">Isi semua kolom bertanda wajib dengan angka yang valid untuk melihat hasil.</p>;

function Average() {
  const [f, setF] = useState({ lots0: "", price0: "", lots1: "", price1: "", fee: "0", last: "", target: "" });
  const s = (k: keyof typeof f) => (v: string) => setF((o) => ({ ...o, [k]: v }));
  const r = averageDown({ lots0: n(f.lots0), price0: n(f.price0), lots1: n(f.lots1), price1: n(f.price1), fee: n(f.fee) || 0, last: n(f.last) });
  const need = lotsForTarget(n(f.lots0), n(f.price0), n(f.price1), n(f.target));
  return (
    <div className="grid gap-4 p-4 lg:grid-cols-2">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Lot dimiliki *" value={f.lots0} onChange={s("lots0")} />
        <Field label="Harga rata-rata sekarang *" value={f.price0} onChange={s("price0")} />
        <Field label="Lot tambahan *" value={f.lots1} onChange={s("lots1")} />
        <Field label="Harga beli tambahan *" value={f.price1} onChange={s("price1")} />
        <Field label="Biaya beli (%)" value={f.fee} onChange={s("fee")} hint="Isi sesuai broker Anda; 0 = diabaikan" />
        <Field label="Harga pasar sekarang" value={f.last} onChange={s("last")} hint="Opsional, untuk untung/rugi" />
        <div className="col-span-2"><Field label="Target harga rata-rata" value={f.target} onChange={s("target")} hint="Opsional: berapa lot yang dibutuhkan pada harga tambahan di atas" /></div>
      </div>
      <div className="space-y-2">
        {r ? (
          <>
            <Out big label="Harga rata-rata baru" value={rupiah(r.avg, 2)} />
            <div className="grid grid-cols-2 gap-2">
              <Out label="Total lot" value={num(r.lots)} />
              <Out label="Total lembar" value={num(r.shares)} />
              <Out label="Total modal" value={rupiah(r.cost)} />
              <Out label="Untung/rugi" value={r.plPct == null ? "–" : `${pct(r.plPct)} (${rupiah(r.plRp)})`} tone={r.plPct} />
            </div>
          </>
        ) : <Empty />}
        {f.target.trim() !== "" && (need != null ? <Out label={`Lot tambahan agar rata-rata ≤ ${rupiah(n(f.target))}`} value={`${num(need)} lot (≈ ${rupiah(need * 100 * n(f.price1))})`} /> : <Hint>Target harus lebih rendah dari rata-rata sekarang dan lebih tinggi dari harga beli tambahan.</Hint>)}
        <Hint>1 lot = 100 lembar.</Hint>
      </div>
    </div>
  );
}

function Rights() {
  const [f, setF] = useState({ price: "", old: "", neu: "", exercise: "", shares: "", avg: "" });
  const s = (k: keyof typeof f) => (v: string) => setF((o) => ({ ...o, [k]: v }));
  const r = rightsIssue({ price: n(f.price), old: n(f.old), neu: n(f.neu), exercise: n(f.exercise), shares: n(f.shares), avg: n(f.avg) });
  return (
    <div className="grid gap-4 p-4 lg:grid-cols-2">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Harga cum-rights *" value={f.price} onChange={s("price")} />
        <Field label="Harga tebus (pelaksanaan) *" value={f.exercise} onChange={s("exercise")} />
        <Field label="Rasio: saham lama *" value={f.old} onChange={s("old")} hint="Contoh 4 dari rasio 4 : 1" />
        <Field label="Rasio: saham baru *" value={f.neu} onChange={s("neu")} hint="Contoh 1 dari rasio 4 : 1" />
        <Field label="Jumlah lembar dimiliki *" value={f.shares} onChange={s("shares")} />
        <Field label="Harga rata-rata Anda" value={f.avg} onChange={s("avg")} hint="Opsional" />
      </div>
      <div className="space-y-2">
        {r ? (
          <>
            <div className="grid grid-cols-2 gap-2">
              <Out big label="Harga teoritis (TERP)" value={rupiah(r.terp, 2)} />
              <Out big label="Nilai HMETD teoritis" value={rupiah(r.rightValue, 2)} />
              <Out label="Saham baru bila ditebus" value={`${num(r.newShares)} lembar`} />
              <Out label="Dana tebus" value={rupiah(r.payment)} />
              <Out label="Perubahan harga (dilusi)" value={pct(r.dilutionPct)} tone={r.dilutionPct} />
              <Out label="Rata-rata baru bila ditebus" value={rupiah(r.newAvg, 2)} />
            </div>
            {r.plAtTerp != null && <Out label="Untung/rugi di harga TERP (setelah menebus)" value={pct(r.plAtTerp)} tone={r.plAtTerp} />}
            <Hint>TERP = (lama × harga cum + baru × harga tebus) ÷ (lama + baru). Ini nilai teoritis; harga pasar bisa berbeda. Tanpa menebus, Anda bisa menjual HMETD, tetapi nilai jualnya ditentukan pasar.</Hint>
          </>
        ) : <Empty />}
      </div>
    </div>
  );
}

function Recovery() {
  const [mode, setMode] = useState<"loss" | "price">("price");
  const [f, setF] = useState({ loss: "", buy: "", now: "" });
  const s = (k: keyof typeof f) => (v: string) => setF((o) => ({ ...o, [k]: v }));
  const p = recoveryFromPrices(n(f.buy), n(f.now));
  const gain = mode === "loss" ? recoveryFromLoss(n(f.loss)) : p && p.lossPct > 0 ? p.gainPct : null;
  return (
    <div className="grid gap-4 p-4 lg:grid-cols-2">
      <div className="space-y-3">
        <div className="flex gap-2 text-[12.5px]">
          {([["price", "Dari harga"], ["loss", "Dari % rugi"]] as const).map(([k, l]) => (
            <button key={k} onClick={() => setMode(k)} className={`rounded-lg border px-3 py-1.5 ${mode === k ? "border-tick text-tick" : "border-line-strong text-fg-dim"}`}>{l}</button>
          ))}
        </div>
        {mode === "price" ? (
          <div className="grid grid-cols-2 gap-3"><Field label="Harga beli / rata-rata *" value={f.buy} onChange={s("buy")} /><Field label="Harga sekarang *" value={f.now} onChange={s("now")} /></div>
        ) : <Field label="Rugi saat ini (%) *" value={f.loss} onChange={s("loss")} hint="Contoh 30 untuk rugi 30%" />}
      </div>
      <div className="space-y-2">
        {gain != null ? (
          <>
            <Out big label="Kenaikan dibutuhkan untuk balik modal" value={pct(gain)} tone={1} />
            {mode === "price" && p && <Out label="Rugi saat ini" value={pct(-p.lossPct)} tone={-1} />}
          </>
        ) : <p className="text-fg-dim">{mode === "price" && p && p.lossPct <= 0 ? "Harga sekarang tidak di bawah harga beli, jadi tidak ada yang perlu dipulihkan." : "Isi angka valid untuk melihat hasil."}</p>}
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full text-[12.5px]"><thead className="text-fg-faint"><tr><th className="px-3 py-1.5 text-left font-medium">Rugi</th>{[10, 20, 30, 40, 50, 70].map((x) => <th key={x} className="px-2 py-1.5 font-mono">{x}%</th>)}</tr></thead>
            <tbody><tr><td className="px-3 py-1.5 text-fg-dim">Perlu naik</td>{[10, 20, 30, 40, 50, 70].map((x) => <td key={x} className="px-2 py-1.5 text-center font-mono">{num(recoveryFromLoss(x), 1)}%</td>)}</tr></tbody></table>
        </div>
        <Hint>Biaya jual-beli dan pajak tidak dihitung. Semakin dalam rugi, semakin besar kenaikan yang dibutuhkan (rugi 50% perlu naik 100%).</Hint>
      </div>
    </div>
  );
}

function Dividend() {
  const [f, setF] = useState({ lots: "", price: "", dps: "", years: "10", dg: "0", pg: "0", tax: "10" });
  const [re, setRe] = useState(true);
  const s = (k: keyof typeof f) => (v: string) => setF((o) => ({ ...o, [k]: v }));
  const r = dividendSim({ lots: n(f.lots), price: n(f.price), dps: n(f.dps), years: n(f.years), divGrowth: n(f.dg), priceGrowth: n(f.pg), tax: n(f.tax), reinvest: re });
  const last = r?.rows[r.rows.length - 1];
  return (
    <div className="space-y-4 p-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Lot dimiliki *" value={f.lots} onChange={s("lots")} />
          <Field label="Harga saham *" value={f.price} onChange={s("price")} />
          <Field label="Dividen per lembar (Rp) *" value={f.dps} onChange={s("dps")} hint="Dividen tahunan terakhir" />
          <Field label="Lama simulasi (tahun) *" value={f.years} onChange={s("years")} hint="1–40" />
          <Field label="Pertumbuhan dividen/thn (%)" value={f.dg} onChange={s("dg")} hint="Asumsi Anda" />
          <Field label="Pertumbuhan harga/thn (%)" value={f.pg} onChange={s("pg")} hint="Asumsi Anda" />
          <Field label="Pajak dividen (%)" value={f.tax} onChange={s("tax")} hint="10% = pajak final umum; sesuaikan kondisi Anda" />
          <label className="flex items-end gap-2 pb-2 text-[12.5px] text-fg-dim"><input type="checkbox" checked={re} onChange={(e) => setRe(e.target.checked)} /> Dividen dibelikan saham lagi</label>
        </div>
        <div className="space-y-2">
          {r && last ? (
            <>
              <div className="grid grid-cols-2 gap-2">
                <Out big label="Dividen bersih tahun 1" value={rupiah(r.rows[0].net)} />
                <Out big label={`Dividen bersih tahun ${last.year}`} value={rupiah(last.net)} />
                <Out label="Total dividen bersih" value={rupiah(r.totalNet)} />
                <Out label="Yield thn 1 (atas harga)" value={`${num(r.rows[0].yieldOnPrice, 2)}%`} />
                <Out label="Lot di akhir" value={`${num(last.shares / 100, 1)} lot`} />
                <Out label="Dividen bisa beli 1 lot" value={r.firstLotYear ? `Tahun ke-${r.firstLotYear}` : "Belum dalam periode"} />
              </div>
              <Hint>Simulasi dari asumsi Anda, bukan prediksi. Dividen tidak dijamin dan harga bisa turun.</Hint>
            </>
          ) : <Empty />}
        </div>
      </div>
      {r && (
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full min-w-[560px] text-left text-[12.5px]">
            <thead className="text-fg-faint"><tr>{["Thn", "Lot", "Harga", "Dividen bruto", "Dividen bersih", "Nilai saham", "Lot dari dividen"].map((h) => <th key={h} className="px-3 py-1.5 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line/70">{r.rows.map((x) => (
              <tr key={x.year}><td className="px-3 py-1.5">{x.year}</td><td className="px-3 py-1.5 font-mono">{num(x.shares / 100, 1)}</td><td className="px-3 py-1.5 font-mono">{num(x.price, 0)}</td><td className="px-3 py-1.5 font-mono">{rupiah(x.gross)}</td><td className="px-3 py-1.5 font-mono">{rupiah(x.net)}</td><td className="px-3 py-1.5 font-mono">{rupiah(x.value)}</td><td className="px-3 py-1.5 font-mono">{x.lotsFromDiv}</td></tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Alloc() {
  const [cap, setCap] = useState("");
  const [items, setItems] = useState([{ name: "Inti", weight: "50", price: "" }, { name: "Pertumbuhan", weight: "30", price: "" }, { name: "Cadangan", weight: "20", price: "" }]);
  const set = (i: number, k: "name" | "weight" | "price", v: string) => setItems((a) => a.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const r = allocate({ capital: n(cap), items: items.map((x) => ({ name: x.name || "Tanpa nama", weight: n(x.weight), price: x.price.trim() === "" ? undefined : n(x.price) })) });
  return (
    <div className="space-y-4 p-4">
      <div className="max-w-xs"><Field label="Total modal (Rp) *" value={cap} onChange={setCap} /></div>
      <div className="space-y-2">
        {items.map((x, i) => (
          <div key={i} className="grid grid-cols-[1fr_5rem_6.5rem_auto] items-end gap-2">
            <label className="block min-w-0"><span className="mb-1 block text-[11.5px] text-fg-dim">Strategi / saham</span><input value={x.name} onChange={(e) => set(i, "name", e.target.value)} className="h-9 w-full rounded-lg border border-line-strong bg-canvas/60 px-2.5 text-[13px] outline-none focus:border-tick" /></label>
            <Field label="Bobot" value={x.weight} onChange={(v) => set(i, "weight", v)} />
            <Field label="Harga/lembar" value={x.price} onChange={(v) => set(i, "price", v)} />
            <button onClick={() => setItems((a) => a.filter((_, j) => j !== i))} disabled={items.length <= 1} className="h-9 rounded-lg border border-line-strong px-2 text-fg-dim disabled:opacity-40" aria-label="Hapus baris">×</button>
          </div>
        ))}
        <button onClick={() => setItems((a) => (a.length < 12 ? [...a, { name: "", weight: "10", price: "" }] : a))} className="rounded-lg border border-line-strong px-3 py-1.5 text-[12.5px] text-fg-dim">+ Tambah baris</button>
      </div>
      {r ? (
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full min-w-[480px] text-left text-[12.5px]">
            <thead className="text-fg-faint"><tr>{["Strategi", "Porsi", "Dana", "Lot", "Terpakai", "Sisa"].map((h) => <th key={h} className="px-3 py-1.5 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line/70">{r.rows.map((x, i) => (
              <tr key={i}><td className="px-3 py-1.5">{x.name}</td><td className="px-3 py-1.5 font-mono">{num(x.pct, 1)}%</td><td className="px-3 py-1.5 font-mono">{rupiah(x.amount)}</td><td className="px-3 py-1.5 font-mono">{x.lots == null ? "–" : num(x.lots)}</td><td className="px-3 py-1.5 font-mono">{x.used == null ? "–" : rupiah(x.used)}</td><td className="px-3 py-1.5 font-mono">{x.lots == null ? "–" : rupiah(x.left)}</td></tr>
            ))}</tbody>
          </table>
          <p className="border-t border-line px-3 py-2 text-[12px] text-fg-faint">Bobot dinormalkan (jumlah bobot Anda {num(r.sumWeight, 1)}). {r.rows.some((x) => x.lots != null) ? `Sisa dana akibat pembulatan lot: ${rupiah(r.leftover)}.` : "Isi harga per lembar untuk menghitung lot bulat."}</p>
        </div>
      ) : <Empty />}
    </div>
  );
}

const CALCS: { id: string; title: string; desc: string; icon: LucideIcon; view: () => ReactNode }[] = [
  { id: "avg", title: "Kalkulator Average Saham", desc: "Hitung harga rata-rata baru setelah membeli saham tambahan secara akurat.", icon: BarChart3, view: Average },
  { id: "rights", title: "Kalkulator Rights Issue", desc: "Hitung HMETD, harga teoritis (TERP), dan dampak setelah menebus rights issue.", icon: FileText, view: Rights },
  { id: "rec", title: "Kalkulator Recovery", desc: "Hitung gain yang dibutuhkan untuk balik modal setelah cutloss atau floating loss.", icon: TrendingDown, view: Recovery },
  { id: "div", title: "Kalkulator Dividen", desc: "Simulasi efek bola salju dividen dan kapan dividen bisa membeli 1 lot.", icon: Gift, view: Dividend },
  { id: "alloc", title: "Kalkulator Alokasi Dana", desc: "Bagi modal ke tiap strategi atau saham secara proporsional, lengkap dengan lot.", icon: Wallet, view: Alloc },
];

/** Kalkulator investasi. Murni hitungan dari angka yang Anda isi; tidak memakai data pasar dan tidak menyimpan apa pun. */
export function CalcView() {
  const [id, setId] = useState(CALCS[0].id);
  const cur = CALCS.find((c) => c.id === id) ?? CALCS[0];
  const View = cur.view;
  return (
    <div className="grid gap-3 lg:grid-cols-[18rem_1fr]">
      <div className="flex flex-col gap-2">
        {CALCS.map((c) => (
          <button key={c.id} onClick={() => setId(c.id)} aria-pressed={c.id === id} className={`flex items-start gap-3 rounded-2xl border p-3 text-left transition ${c.id === id ? "border-tick bg-tick/5" : "border-line bg-panel/40 hover:border-line-strong"}`}>
            <c.icon className="mt-0.5 h-5 w-5 shrink-0 text-tick" aria-hidden />
            <span className="min-w-0"><span className="block text-[13.5px] font-semibold">{c.title}</span><span className="mt-0.5 block text-[12px] text-fg-dim">{c.desc}</span></span>
          </button>
        ))}
      </div>
      <Panel title={cur.title} meta="gratis"><View /></Panel>
    </div>
  );
}
