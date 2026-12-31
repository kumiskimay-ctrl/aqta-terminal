"use client";

import { useEffect, useMemo, useState } from "react";
import { publicSource } from "@/lib/sourceLabel";
import { useRouter } from "next/navigation";
import { Notice, Panel } from "@/components/ui";
import { PredictionCard } from "./PredictionCard";
import { f2, pc, tone, big } from "@/components/quant/fmt";
import type { Verdict } from "@/lib/stocks/verdict";
import type { BoardRow } from "@/server/verdictData";

import type { QAnalysis, QRow } from "@/lib/stocks/quarterly";
import { qLabel } from "@/lib/stocks/quarterly";
type Detail = { quarterly: { rows: QRow[]; analysis: QAnalysis | null; source: string; at: number } | null; code: string; name: string; sector: string | null; at: number; verdict: Verdict; insider: { name: string; status: string; action: "BUY" | "SELL"; prevShares: number; curShares: number; delta: number; pct: number | null; estValue: number | null }[]; ownersDate: string | null; keystats: { pe: number | null; pb: number | null; dy: number | null; mcap: number | null; price: number | null; secPe: number | null; secPb: number | null; y1: number | null; ytd: number | null }; error?: string };
const SC: Record<string, string> = { "Condong positif": "border-up/50 bg-up/10 text-up", Netral: "border-line bg-surface text-fg", "Condong negatif": "border-down/50 bg-down/10 text-down", "Data belum cukup": "border-warn/50 bg-warn/10 text-warn" };
const START = ["BBCA", "BBRI", "BMRI", "TLKM", "ASII", "GOTO", "ADRO", "AMMN"];
const n0 = new Intl.NumberFormat("id-ID");

function useJson<T>(url: string | null) {
  const [d, setD] = useState<T | null>(null); const [e, setE] = useState<string | null>(null);
  useEffect(() => { if (!url) return; let alive = true; setD(null); setE(null); fetch(url).then(async (r) => { if (r.status === 401) { window.location.href = "/login"; return; } const j = await r.json(); if (!alive) return; if (j.error) setE(j.error); else setD(j); }).catch(() => alive && setE("Tidak bisa menghubungi server.")); return () => { alive = false; }; }, [url]);
  return { d, e };
}
const dimBar = (s: number | null) => s == null ? <span className="text-[11px] text-fg-faint">data tidak ada</span> : (
  <div className="relative h-2 w-full rounded-full bg-raised"><div className="absolute inset-y-0 left-1/2 w-px bg-line-strong" /><div className={`absolute top-0 h-full rounded-full ${s >= 0 ? "bg-up" : "bg-down"}`} style={{ left: s >= 0 ? "50%" : `${50 - Math.min(50, (Math.abs(s) / 2) * 50)}%`, width: `${Math.min(50, (Math.abs(s) / 2) * 50)}%` }} /></div>);

function Gauge({ score, cls }: { score: number; cls: string }) {
  const r = 38, c = 2 * Math.PI * r, off = c * (1 - Math.max(0, Math.min(100, score)) / 100);
  return (
    <svg width="104" height="104" viewBox="0 0 104 104" className={cls} aria-label={`Skor ${score} dari 100`}>
      <circle cx="52" cy="52" r={r} fill="none" stroke="currentColor" strokeOpacity="0.15" strokeWidth="9" />
      <circle cx="52" cy="52" r={r} fill="none" stroke="currentColor" strokeWidth="9" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={off} transform="rotate(-90 52 52)" />
      <text x="52" y="52" textAnchor="middle" dominantBaseline="central" className="fill-current font-mono text-[26px] font-semibold">{score}</text>
      <text x="52" y="72" textAnchor="middle" className="fill-current text-[9px] opacity-60">dari 100</text>
    </svg>
  );
}
function Reasons({ title, tone: tn, items, empty, icon }: { title: string; tone: "up" | "down" | "tick"; items: string[]; empty?: string; icon: string }) {
  const c = tn === "up" ? "text-up bg-up/10" : tn === "down" ? "text-down bg-down/10" : "text-tick bg-tick/10";
  return (
    <section className="rounded-2xl border border-line bg-surface p-4">
      <h3 className="flex items-center gap-2 text-[14px] font-semibold"><span className={`grid h-6 w-6 place-items-center rounded-lg text-[13px] ${c}`}>{icon}</span>{title}</h3>
      <ul className="mt-3 space-y-2">{items.length ? items.map((x) => <li key={x} className="flex gap-2 text-[12.5px] leading-snug text-fg-dim"><span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${tn === "up" ? "bg-up" : tn === "down" ? "bg-down" : "bg-tick"}`} />{x}</li>) : <li className="text-[12.5px] text-fg-faint">{empty ?? "Tidak ada."}</li>}</ul>
    </section>
  );
}

function Board({ onPick }: { onPick: (c: string) => void }) {
  const { d, e } = useJson<{ rows: BoardRow[] }>("/api/stocks/verdict");
  const [stance, setStance] = useState("Condong positif"); const [sector, setSector] = useState(""); const [minV, setMinV] = useState(1e9);
  const sectors = useMemo(() => [...new Set((d?.rows ?? []).map((r) => r.sector).filter(Boolean))].sort() as string[], [d]);
  const list = useMemo(() => (d?.rows ?? []).filter((r) => r.stance === stance && (!sector || r.sector === sector) && (r.value ?? 0) >= minV).sort((a, b) => (stance === "Condong negatif" ? a.score - b.score : b.score - a.score)).slice(0, 48), [d, stance, sector, minV]);
  if (e) return <Notice error>{e}</Notice>; if (!d) return <Notice>Menghitung papan penilaian untuk semua saham...</Notice>;
  const cnt = (s: string) => (d.rows ?? []).filter((r) => r.stance === s).length;
  const SB: Record<string, string> = { "Condong positif": "text-up", Netral: "text-fg", "Condong negatif": "text-down", "Data belum cukup": "text-warn" };
  return (
    <section className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2"><div><h3 className="text-[15px] font-semibold">Papan penilaian semua saham</h3><p className="text-[11.5px] text-fg-faint">{d.rows.length} saham. Versi cepat dari data massal. Klik kartu untuk penilaian lengkap.</p></div></div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div className="inline-flex flex-wrap rounded-xl bg-raised p-1">{["Condong positif", "Netral", "Condong negatif", "Data belum cukup"].map((s) => <button key={s} className={`rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition ${stance === s ? `bg-surface shadow ${SB[s]}` : "text-fg-dim hover:text-fg"}`} onClick={() => setStance(s)}>{s} <span className="font-mono text-[11.5px] opacity-70">{cnt(s)}</span></button>)}</div>
        <select className="input" value={sector} onChange={(e) => setSector(e.target.value)}><option value="">Semua sektor</option>{sectors.map((s) => <option key={s}>{s}</option>)}</select>
        <select className="input" value={minV} onChange={(e) => setMinV(Number(e.target.value))}><option value={0}>Semua likuiditas</option><option value={1e9}>Transaksi ≥ Rp1 M/hari</option><option value={1e10}>Transaksi ≥ Rp10 M/hari</option></select>
      </div>
      {list.length === 0 ? <Notice>Tidak ada saham pada filter ini.</Notice> : <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{list.map((r) => (
        <button key={r.code} onClick={() => onPick(r.code)} className="group rounded-xl border border-line bg-canvas/40 p-3 text-left transition hover:-translate-y-0.5 hover:border-tick/50 hover:bg-raised/40">
          <div className="flex items-center justify-between"><div><span className="text-[15px] font-semibold">{r.code}</span> <span className="text-[11px] text-fg-faint">{r.sector ?? ""}</span></div><span className={`font-mono text-[18px] font-semibold ${r.score >= 60 ? "text-up" : r.score <= 40 ? "text-down" : ""}`}>{r.score}</span></div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised"><div className={`h-full rounded-full ${r.score >= 60 ? "bg-up" : r.score <= 40 ? "bg-down" : "bg-fg-dim"}`} style={{ width: `${Math.max(3, r.score)}%` }} /></div>
          <p className="mt-2 line-clamp-2 text-[12px] leading-snug text-fg-dim">{r.top}</p>
          <p className="mt-1 text-[10.5px] text-fg-faint">Data terisi {Math.round(r.coverage * 100)}%</p>
        </button>))}</div>}
    </section>
  );
}


const QL: [keyof QRow["v"], string][] = [["rev", "Total pendapatan"], ["gp", "Laba kotor"], ["op", "Laba usaha"], ["ni", "Laba bersih"], ["eps", "EPS dasar"], ["cfo", "Arus kas operasi"], ["fcf", "Arus kas bebas"], ["assets", "Total aset"], ["liab", "Total liabilitas"], ["equity", "Total ekuitas"], ["cash", "Kas"], ["debt", "Total utang"]];
const QT: Record<string, string> = { bagus: "text-up", waspada: "text-down", info: "text-fg-dim" };
function Quarterly({ q }: { q: Detail["quarterly"] }) {
  if (!q) return <Panel title="Laporan keuangan per kuartal"><Notice>Laporan kuartalan untuk saham ini belum tersedia. Penilaian memakai dimensi lain.</Notice></Panel>;
  const cols = q.rows.slice(0, 6); const a = q.analysis;
  return (
    <Panel title="Laporan keuangan per kuartal" meta={`${publicSource(q.source)} · ${q.rows.length} kuartal`}>
      {a && <div className="m-3 rounded-xl bg-canvas/50 px-4 py-3"><p className="text-[13.5px] font-semibold">{a.conclusion}</p><ul className="mt-1.5 space-y-0.5 text-[12.5px]">{a.points.map((p) => <li key={p.text} className={QT[p.tone]}>• <span className="text-fg-dim">{p.text}</span></li>)}</ul></div>}
      <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-[12.5px]"><thead className="text-fg-dim"><tr className="text-left"><th className="px-4 py-1.5 font-normal"> </th>{cols.map((c) => <th key={c.date} className="text-right font-normal">{qLabel(c.date)}</th>)}</tr></thead>
        <tbody>{QL.filter(([k]) => cols.some((c) => c.v[k] != null)).map(([k, nm]) => <tr key={k} className="border-t border-line/60"><td className="px-4 py-1.5 text-fg-dim">{nm}</td>{cols.map((c) => { const v = c.v[k]; return <td key={c.date} className={`text-right font-mono ${v != null && v < 0 ? "text-down" : ""}`}>{v == null ? "–" : k === "eps" ? v.toFixed(2) : `${v < 0 ? "(" : ""}${big(Math.abs(v))}${v < 0 ? ")" : ""}`}</td>; })}</tr>)}</tbody></table></div>
      <p className="border-t border-line/60 px-4 py-2 text-[11.5px] text-fg-faint">Data bukan dari sumber resmi dan bisa tidak lengkap atau tertunda; cocokkan dengan laporan resmi emiten sebelum memutuskan. Angka dalam rupiah (K = ribu, M = juta, B = miliar, T = triliun).</p>
    </Panel>
  );
}

export function VerdictView() {
  const router = useRouter();
  const k0 = typeof window !== "undefined" ? (new URLSearchParams(window.location.search).get("kode") ?? "").toUpperCase().slice(0, 4) : "";
  const [code, setCode] = useState(/^[A-Z]{4}$/.test(k0) ? k0 : "BBCA"); const [text, setText] = useState(/^[A-Z]{4}$/.test(k0) ? k0 : "BBCA");
  const { d, e } = useJson<Detail>(`/api/stocks/verdict?code=${code}`);
  const v = d?.verdict;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {START.map((c) => <button key={c} className={`chip cursor-pointer ${code === c ? "!bg-tick/15 !text-tick" : ""}`} onClick={() => { setCode(c); setText(c); }}>{c}</button>)}
        <input className="input w-28" value={text} placeholder="Kode saham" onChange={(ev) => { const t = ev.target.value.toUpperCase().slice(0, 4); setText(t); if (t.length === 4) setCode(t); }} />
      </div>
      {e && <Notice error>{e}</Notice>}{!d && !e && <Notice>Menghitung penilaian {code}...</Notice>}
      {d && v && (<>
        <div className={`flex flex-wrap items-center gap-5 rounded-2xl border p-5 ${SC[v.stance]}`}>
          <Gauge score={v.score} cls="shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-3"><span className="text-[26px] font-semibold leading-tight">{d.code}</span><span className="text-[13px] opacity-80">{d.name}{d.sector ? ` · ${d.sector}` : ""}</span></div>
            <div className="mt-0.5 text-[18px] font-semibold">{v.stance}</div>
            <div className="mt-2 flex flex-wrap gap-1.5 text-[11.5px]"><span className="rounded-full bg-canvas/40 px-2.5 py-0.5">Cakupan data {Math.round(v.coverage * 100)}%</span>{v.coverage < 0.7 && <span className="rounded-full bg-warn/15 px-2.5 py-0.5 text-warn">Sebagian dimensi tanpa data: kesimpulan kurang kuat</span>}{v.conflict && <span className="rounded-full bg-warn/15 px-2.5 py-0.5 text-warn">Sinyal bertentangan: baca kedua sisi</span>}</div>
            <p className="mt-2 text-[11.5px] opacity-70">Penilaian sistematis dari data, bukan nasihat investasi dan tidak mempertimbangkan kondisi keuangan Anda.</p>
          </div>
        </div>
        <PredictionCard code={code} />
        <div className="grid gap-3 lg:grid-cols-3">
          <Reasons title="Yang mendukung" tone="up" icon="↑" items={v.positives} empty="Tidak ada faktor yang menonjol positif." />
          <Reasons title="Risiko dan yang melemahkan" tone="down" icon="!" items={v.risks} empty="Tidak ada faktor yang menonjol negatif." />
          <Reasons title="Pantau dan pembatal skenario" tone="tick" icon="◎" items={v.watch} />
        </div>
        <section className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="text-[15px] font-semibold">Rincian delapan dimensi</h3><span className="text-[11.5px] text-fg-faint">Skor -2 sampai +2. Bobot berbeda tiap dimensi.</span></div>
          <div className="mt-3 grid gap-2 md:grid-cols-2">{v.dims.map((x) => (
            <div key={x.id} className="rounded-xl border border-line/70 bg-canvas/40 p-3">
              <div className="flex items-baseline justify-between gap-2"><span className="text-[13.5px] font-semibold">{x.name}</span><span className={`font-mono text-[13px] font-semibold ${tone(x.score)}`}>{x.score == null ? "–" : (x.score > 0 ? "+" : "") + f2(x.score)}</span></div>
              <div className="mt-2">{dimBar(x.score)}</div>
              <ul className="mt-2 space-y-0.5 text-[12px] leading-snug text-fg-dim">{x.why.length ? x.why.map((w) => <li key={w}>{w}</li>) : <li className="text-fg-faint">Tidak ada data untuk dinilai.</li>}</ul>
              <div className="mt-2 text-[10.5px] text-fg-faint">{publicSource(x.source)}</div>
            </div>))}</div>
        </section>
        <Quarterly q={d.quarterly} />
        <div className="grid gap-3 lg:grid-cols-2">
          <section className="rounded-2xl border border-line bg-surface p-4">
            <h3 className="text-[15px] font-semibold">Statistik kunci</h3><p className="mb-3 text-[11.5px] text-fg-faint">Dari screener, bukan laporan lengkap</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{([["PER", d.keystats.pe == null ? "–" : `${f2(d.keystats.pe, 1)}×`, d.keystats.secPe == null ? "" : `sektor ${f2(d.keystats.secPe, 1)}×`], ["PBV", d.keystats.pb == null ? "–" : `${f2(d.keystats.pb)}×`, d.keystats.secPb == null ? "" : `sektor ${f2(d.keystats.secPb)}×`], ["Dividen", d.keystats.dy == null ? "–" : `${f2(d.keystats.dy, 1)}%`, ""], ["Kapitalisasi", d.keystats.mcap == null ? "–" : `Rp${big(d.keystats.mcap)}`, ""], ["Return YTD", d.keystats.ytd == null ? "–" : `${f2(d.keystats.ytd, 1)}%`, ""], ["Return 1 tahun", d.keystats.y1 == null ? "–" : `${f2(d.keystats.y1, 1)}%`, ""]] as const).map(([k, val, sub]) => <div key={k} className="rounded-xl bg-canvas/50 px-3 py-2"><div className="text-[11.5px] text-fg-dim">{k}</div><div className="font-mono text-[16px] font-semibold">{val}</div><div className="h-4 text-[10.5px] text-fg-faint">{sub}</div></div>)}</div>
          </section>
          <section className="rounded-2xl border border-line bg-surface p-4">
            <div className="flex items-baseline justify-between"><h3 className="text-[15px] font-semibold">Perubahan pemegang di atas 5%</h3><span className="text-[11.5px] text-fg-faint">{d.ownersDate ? `data resmi ${d.ownersDate}` : "belum ada data"}</span></div>
            {d.insider.length === 0 ? <Notice>Tidak ada perubahan kepemilikan di atas 5% pada periode terakhir, atau data belum masuk. Transaksi insider di bawah 5% tidak tersedia gratis.</Notice> : (
              <ul className="mt-3 space-y-2">{d.insider.map((x) => <li key={x.name} className="flex items-center gap-3 rounded-xl bg-canvas/50 px-3 py-2 text-[12.5px]"><span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${x.action === "BUY" ? "bg-up/15 text-up" : "bg-down/15 text-down"}`}>{x.action === "BUY" ? "MENAMBAH" : "MENGURANGI"}</span><div className="min-w-0 flex-1"><div className="truncate font-medium">{x.name.slice(0, 32)}</div><div className="font-mono text-[11px] text-fg-faint">{n0.format(x.prevShares)} → {n0.format(x.curShares)}</div></div><span className="font-mono text-fg-dim">{x.estValue == null ? "–" : `Rp${big(x.estValue)}`}</span></li>)}</ul>)}
            <p className="mt-3 text-[11.5px] text-fg-faint">Perkiraan nilai = selisih lembar x harga sekarang, bukan harga transaksi.</p>
          </section>
        </div>
        <div className="flex flex-wrap gap-2"><span className="self-center text-[12px] text-fg-faint">Lanjut ke:</span><button className="btn" onClick={() => router.push(`/stocks?tab=dossier&kode=${code}`)}>Dossier dan titik terhubung</button><button className="btn" onClick={() => router.push(`/stocks?tab=detail&kode=${code}`)}>Detail saham</button><button className="btn" onClick={() => router.push(`/stocks?tab=barang`)}>Hitung Barang</button><button className="btn" onClick={() => router.push(`/stocks?tab=pemilik`)}>Pemilik saham</button></div>
      </>)}
      <Board onPick={(c) => { setCode(c); setText(c); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
    </div>
  );
}
void pc;
