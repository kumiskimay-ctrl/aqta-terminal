"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Notice, Panel } from "@/components/ui";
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
  <div className="relative h-2 w-32 rounded-full bg-raised"><div className={`absolute top-0 h-full rounded-full ${s >= 0 ? "bg-up" : "bg-down"}`} style={{ left: s >= 0 ? "50%" : `${50 - Math.min(50, (Math.abs(s) / 2) * 50)}%`, width: `${Math.min(50, (Math.abs(s) / 2) * 50)}%` }} /></div>);

function Board({ onPick }: { onPick: (c: string) => void }) {
  const { d, e } = useJson<{ rows: BoardRow[] }>("/api/stocks/verdict");
  const [stance, setStance] = useState("Condong positif"); const [sector, setSector] = useState(""); const [minV, setMinV] = useState(1e9);
  const sectors = useMemo(() => [...new Set((d?.rows ?? []).map((r) => r.sector).filter(Boolean))].sort() as string[], [d]);
  const list = useMemo(() => (d?.rows ?? []).filter((r) => r.stance === stance && (!sector || r.sector === sector) && (r.value ?? 0) >= minV).sort((a, b) => (stance === "Condong negatif" ? a.score - b.score : b.score - a.score)).slice(0, 50), [d, stance, sector, minV]);
  if (e) return <Notice error>{e}</Notice>; if (!d) return <Notice>Menghitung papan penilaian untuk semua saham...</Notice>;
  const cnt = (s: string) => (d.rows ?? []).filter((r) => r.stance === s).length;
  return (
    <Panel title="Papan penilaian semua saham" meta={`${d.rows.length} saham · versi cepat dari data massal`}>
      <div className="flex flex-wrap items-center gap-2 border-b border-line/60 px-4 py-2 text-[12.5px]">
        {["Condong positif", "Netral", "Condong negatif", "Data belum cukup"].map((s) => <button key={s} className={`chip cursor-pointer ${stance === s ? "!border-tick !text-tick" : ""}`} onClick={() => setStance(s)}>{s} ({cnt(s)})</button>)}
        <select className="input" value={sector} onChange={(e) => setSector(e.target.value)}><option value="">Semua sektor</option>{sectors.map((s) => <option key={s}>{s}</option>)}</select>
        <select className="input" value={minV} onChange={(e) => setMinV(Number(e.target.value))}><option value={0}>Semua likuiditas</option><option value={1e9}>Transaksi ≥ Rp1 M/hari</option><option value={1e10}>Transaksi ≥ Rp10 M/hari</option></select>
      </div>
      <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-[12.5px]"><thead className="text-fg-dim"><tr className="text-left"><th className="px-4 py-1.5 font-normal">Saham</th><th className="text-right font-normal">Skor</th><th className="text-right font-normal">Data</th><th className="font-normal">Faktor paling menonjol</th></tr></thead>
        <tbody>{list.map((r) => <tr key={r.code} onClick={() => onPick(r.code)} className="cursor-pointer border-t border-line/60 hover:bg-raised/40"><td className="px-4 py-1.5"><span className="font-semibold">{r.code}</span> <span className="text-[11px] text-fg-faint">{r.sector ?? ""}</span></td><td className={`text-right font-mono ${r.score >= 60 ? "text-up" : r.score <= 40 ? "text-down" : ""}`}>{r.score}</td><td className="text-right font-mono text-fg-dim">{Math.round(r.coverage * 100)}%</td><td className="pr-4 text-fg-dim">{r.top}</td></tr>)}</tbody></table></div>
      <p className="border-t border-line/60 px-4 py-2 text-[11.5px] text-fg-faint">Papan cepat memakai data massal (valuasi, tren, arus asing, perubahan pemilik) sehingga cakupan datanya lebih kecil dari penilaian mendalam. Klik saham untuk penilaian lengkap. Hasil dihitung sekali dan dibagi ke semua pengguna.</p>
    </Panel>
  );
}


const QL: [keyof QRow["v"], string][] = [["rev", "Total pendapatan"], ["gp", "Laba kotor"], ["op", "Laba usaha"], ["ni", "Laba bersih"], ["eps", "EPS dasar"], ["cfo", "Arus kas operasi"], ["fcf", "Arus kas bebas"], ["assets", "Total aset"], ["liab", "Total liabilitas"], ["equity", "Total ekuitas"], ["cash", "Kas"], ["debt", "Total utang"]];
const QT: Record<string, string> = { bagus: "text-up", waspada: "text-down", info: "text-fg-dim" };
function Quarterly({ q }: { q: Detail["quarterly"] }) {
  if (!q) return <Panel title="Laporan keuangan per kuartal"><Notice>Sumber gratis tidak punya laporan kuartalan untuk saham ini (cakupan emiten IDX di sumber ini terbatas). Penilaian memakai dimensi lain.</Notice></Panel>;
  const cols = q.rows.slice(0, 6); const a = q.analysis;
  return (
    <Panel title="Laporan keuangan per kuartal" meta={`${q.source} · ${q.rows.length} kuartal`}>
      {a && <div className="border-b border-line/60 px-4 py-3"><p className="text-[13.5px] font-semibold">{a.conclusion}</p><ul className="mt-1.5 space-y-0.5 text-[12.5px]">{a.points.map((p) => <li key={p.text} className={QT[p.tone]}>• <span className="text-fg-dim">{p.text}</span></li>)}</ul></div>}
      <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-[12.5px]"><thead className="text-fg-dim"><tr className="text-left"><th className="px-4 py-1.5 font-normal"> </th>{cols.map((c) => <th key={c.date} className="text-right font-normal">{qLabel(c.date)}</th>)}</tr></thead>
        <tbody>{QL.filter(([k]) => cols.some((c) => c.v[k] != null)).map(([k, nm]) => <tr key={k} className="border-t border-line/60"><td className="px-4 py-1.5 text-fg-dim">{nm}</td>{cols.map((c) => { const v = c.v[k]; return <td key={c.date} className={`text-right font-mono ${v != null && v < 0 ? "text-down" : ""}`}>{v == null ? "–" : k === "eps" ? v.toFixed(2) : `${v < 0 ? "(" : ""}${big(Math.abs(v))}${v < 0 ? ")" : ""}`}</td>; })}</tr>)}</tbody></table></div>
      <p className="border-t border-line/60 px-4 py-2 text-[11.5px] text-fg-faint">Sumber tidak resmi dan cakupannya bisa tidak lengkap atau tertunda; cocokkan dengan laporan di idx.co.id sebelum memutuskan. Angka dalam rupiah (K = ribu, M = juta, B = miliar, T = triliun).</p>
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
      <Notice>Penilaian sistematis dari data, bukan nasihat investasi dan tidak mempertimbangkan kondisi keuangan Anda. Keputusan dan risikonya tetap milik Anda.</Notice>
      <div className="flex flex-wrap items-center gap-2">
        {START.map((c) => <button key={c} className={`chip cursor-pointer ${code === c ? "!border-tick !text-tick" : ""}`} onClick={() => { setCode(c); setText(c); }}>{c}</button>)}
        <input className="input w-28" value={text} placeholder="Kode" onChange={(ev) => { const t = ev.target.value.toUpperCase().slice(0, 4); setText(t); if (t.length === 4) setCode(t); }} />
      </div>
      {e && <Notice error>{e}</Notice>}{!d && !e && <Notice>Menghitung penilaian {code}...</Notice>}
      {d && v && (<>
        <div className={`rounded-2xl border p-5 ${SC[v.stance]}`}>
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1"><span className="text-[22px] font-semibold">{d.code} · {v.stance}</span><span className="text-[13px] opacity-90">{d.name}{d.sector ? ` · ${d.sector}` : ""}</span><span className="ml-auto font-mono text-[22px]">{v.score}<span className="text-[13px] opacity-70">/100</span></span></div>
          <p className="mt-1 text-[12.5px] opacity-90">Cakupan data {Math.round(v.coverage * 100)}%{v.coverage < 0.7 ? ": sebagian dimensi tidak punya data, jadi kesimpulan kurang kuat" : ""}.{v.conflict ? " Sinyal saling bertentangan: baca kedua sisi." : ""}</p>
        </div>
        <div className="grid gap-3 lg:grid-cols-3">
          <Panel title="Yang mendukung"><ul className="space-y-1 p-4 text-[12.5px]">{v.positives.length ? v.positives.map((x) => <li key={x} className="text-fg-dim">• {x}</li>) : <li className="text-fg-faint">Tidak ada faktor yang menonjol positif.</li>}</ul></Panel>
          <Panel title="Risiko & yang melemahkan"><ul className="space-y-1 p-4 text-[12.5px]">{v.risks.length ? v.risks.map((x) => <li key={x} className="text-fg-dim">• {x}</li>) : <li className="text-fg-faint">Tidak ada faktor yang menonjol negatif.</li>}</ul></Panel>
          <Panel title="Pantau & pembatal skenario"><ul className="space-y-1 p-4 text-[12.5px]">{v.watch.map((x) => <li key={x} className="text-fg-dim">• {x}</li>)}</ul></Panel>
        </div>
        <Panel title="Rincian delapan dimensi" meta="skor -2 sampai +2, bobot berbeda"><div className="divide-y divide-line/60">{v.dims.map((x) => (
          <div key={x.id} className="grid gap-1 px-4 py-2.5 sm:grid-cols-[170px_140px_1fr]"><div><div className="text-[13px] font-medium">{x.name}</div><div className="text-[11px] text-fg-faint">bobot {x.weight} · {x.source}</div></div><div className="flex items-center gap-2">{dimBar(x.score)}<span className={`font-mono text-[12px] ${tone(x.score)}`}>{x.score == null ? "" : f2(x.score)}</span></div><ul className="text-[12.5px] text-fg-dim">{x.why.length ? x.why.map((w) => <li key={w}>{w}</li>) : <li className="text-fg-faint">Tidak ada data untuk dinilai.</li>}</ul></div>))}</div></Panel>
        <Quarterly q={d.quarterly} />
        <div className="grid gap-3 lg:grid-cols-2">
          <Panel title="Statistik kunci" meta="dari screener, bukan laporan lengkap"><dl className="grid grid-cols-2 gap-x-4 gap-y-1 p-4 text-[12.5px]">{([["PER", d.keystats.pe == null ? "–" : `${f2(d.keystats.pe, 1)}×`, d.keystats.secPe == null ? "" : `sektor ${f2(d.keystats.secPe, 1)}×`], ["PBV", d.keystats.pb == null ? "–" : `${f2(d.keystats.pb)}×`, d.keystats.secPb == null ? "" : `sektor ${f2(d.keystats.secPb)}×`], ["Dividen", d.keystats.dy == null ? "–" : `${f2(d.keystats.dy, 1)}%`, ""], ["Kapitalisasi", d.keystats.mcap == null ? "–" : `Rp${big(d.keystats.mcap)}`, ""], ["Return YTD", d.keystats.ytd == null ? "–" : `${f2(d.keystats.ytd, 1)}%`, ""], ["Return 1 th", d.keystats.y1 == null ? "–" : `${f2(d.keystats.y1, 1)}%`, ""]] as const).map(([k, val, sub]) => <div key={k} className="flex justify-between border-b border-line/40 py-1"><dt className="text-fg-dim">{k}</dt><dd className="font-mono">{val} <span className="text-[11px] text-fg-faint">{sub}</span></dd></div>)}</dl></Panel>
          <Panel title="Perubahan pemegang >5% (gaya insider)" meta={d.ownersDate ? `KSEI ${d.ownersDate}` : "belum ada data"}>
            {d.insider.length === 0 ? <Notice>Tidak ada perubahan kepemilikan di atas 5% pada periode terakhir, atau data belum masuk. Transaksi insider di bawah 5% tidak tersedia gratis.</Notice> : (
              <div className="overflow-x-auto"><table className="w-full min-w-[420px] text-[12.5px]"><thead className="text-fg-dim"><tr className="text-left"><th className="px-4 py-1.5 font-normal">Nama</th><th className="font-normal">Aksi</th><th className="text-right font-normal">Sebelum → Sekarang</th><th className="pr-4 text-right font-normal">Perkiraan nilai</th></tr></thead>
                <tbody>{d.insider.map((x) => <tr key={x.name} className="border-t border-line/60"><td className="px-4 py-1.5">{x.name.slice(0, 28)}</td><td className={x.action === "BUY" ? "font-semibold text-up" : "font-semibold text-down"}>{x.action}</td><td className="text-right font-mono text-[11.5px]">{n0.format(x.prevShares)} → {n0.format(x.curShares)}</td><td className="pr-4 text-right font-mono">{x.estValue == null ? "–" : `Rp${big(x.estValue)}`}</td></tr>)}</tbody></table></div>)}
            <p className="border-t border-line/60 px-4 py-2 text-[11.5px] text-fg-faint">Perkiraan nilai = selisih lembar × harga sekarang, bukan harga transaksi.</p>
          </Panel>
        </div>
        <div className="flex flex-wrap gap-2"><button className="btn" onClick={() => router.push(`/stocks?tab=dossier&kode=${code}`)}>Dossier & titik terhubung</button><button className="btn" onClick={() => router.push(`/stocks?tab=detail&kode=${code}`)}>Detail saham</button><button className="btn" onClick={() => router.push(`/stocks?tab=bflow`)}>Broker Flow</button><button className="btn" onClick={() => router.push(`/stocks?tab=pemilik`)}>Pemilik saham</button></div>
      </>)}
      <Board onPick={(c) => { setCode(c); setText(c); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
    </div>
  );
}
void pc;
