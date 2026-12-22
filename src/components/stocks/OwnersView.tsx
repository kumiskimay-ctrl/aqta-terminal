"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { IDX_STOCKS } from "@/data/idx";
import { Notice, Panel, Pills, useApi } from "@/components/ui";
import type { Owner, OwnerSet } from "@/server/idxOwners";

type Mode = "saham" | "investor" | "perubahan";
const NAME = new Map(IDX_STOCKS);
const CHIP = "rounded-full border border-line-strong bg-panel px-3 py-1.5 text-[12.5px] text-fg-dim outline-none transition hover:border-tick hover:text-fg focus-visible:ring-2 focus-visible:ring-fg aria-pressed:border-tick aria-pressed:bg-raised aria-pressed:text-fg";
const n0 = new Intl.NumberFormat("id-ID");
const compact = new Intl.NumberFormat("id-ID", { notation: "compact", maximumFractionDigits: 1 });
const pct = (v: number | null) => (v == null ? "–" : `${v.toFixed(2)}%`);
const delta = (o: Owner) => (o.psh == null ? null : o.sh - o.psh);
const dTone = (d: number | null) => (d == null || d === 0 ? "text-fg-faint" : d > 0 ? "text-up" : "text-down");
const dTxt = (d: number | null) => (d == null ? "baru" : d === 0 ? "tetap" : `${d > 0 ? "+" : "-"}${compact.format(Math.abs(d))}`);
const START = ["BBCA", "BBRI", "BMRI", "TLKM", "ASII", "BREN", "AMMN", "GOTO", "UNVR", "ADRO"];

function StatusChip({ s }: { s: Owner["s"] }) {
  return <span className={`chip ${s === "A" ? "text-warn" : "text-fg-dim"}`}>{s === "A" ? "asing" : s === "L" ? "lokal" : "–"}</span>;
}

/** Pemegang saham di atas 5% (KSEI) per saham dan per investor, plus perubahan harian. */

type OwnHist = { code: string; archiveDates: number; history: { date: string; holders: { i: string; s: string; sh: number; pct: number | null }[] }[] };
/** Riwayat kepemilikan satu emiten dari arsip harian; hanya menampilkan tanggal ketika ada perubahan. */
function OwnerHistoryPanel({ code }: { code: string }) {
  const { data, error } = useApi<OwnHist>(`/api/stocks/owners/history?code=${code}`, 3600_000);
  if (error) return <Panel title="Riwayat kepemilikan"><Notice error>{error}</Notice></Panel>;
  if (!data) return <Panel title="Riwayat kepemilikan"><Notice>Memuat...</Notice></Panel>;
  const sig = (h: OwnHist["history"][number]) => h.holders.map((x) => `${x.i}|${x.pct}`).sort().join(";");
  const rows = (data.history ?? []).filter((h, i) => i === 0 || sig(h) !== sig((data.history ?? [])[i - 1]));
  const investors = [...new Set((data.history ?? []).flatMap((h) => h.holders.map((x) => x.i)))];
  return (
    <Panel title={`Riwayat kepemilikan ${code}`} meta={`${(data.history ?? []).length} tanggal arsip`}>
      {(data.history ?? []).length < 2 ? <Notice>Arsip baru {(data.history ?? []).length} tanggal. Riwayat bertambah tiap hari bursa mulai 18 Des 2026; data sebelum itu tidak tersedia dan tidak dikarang.</Notice> : (
        <div className="overflow-x-auto"><table className="w-full min-w-[520px] text-[12.5px]">
          <thead className="text-fg-dim"><tr className="text-left"><th className="px-4 py-1.5 font-normal">Tanggal</th>{investors.map((i) => <th key={i} className="text-right font-normal">{i.slice(0, 22)}</th>)}</tr></thead>
          <tbody>{rows.map((h) => <tr key={h.date} className="border-t border-line/60"><td className="px-4 py-1.5 font-mono">{h.date}</td>{investors.map((i) => { const x = h.holders.find((y) => y.i === i); return <td key={i} className="text-right font-mono">{x ? (x.pct == null ? "–" : x.pct.toFixed(2) + "%") : <span className="text-fg-faint">&lt;5%</span>}</td>; })}</tr>)}</tbody>
        </table></div>)}
      {(data.history ?? []).length >= 2 && rows.length === 1 && <p className="px-4 py-2 text-[11.5px] text-fg-faint">Tidak ada perubahan di atas 5% sepanjang arsip.</p>}
    </Panel>
  );
}

export function OwnersView() {
  const { data, error } = useApi<{ data: OwnerSet | null }>("/api/stocks/owners", 3600_000);
  const set = data?.data ?? null;
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("saham");
  const [code, setCode] = useState("BBCA");
  const [investor, setInvestor] = useState<string | null>(null);
  const [text, setText] = useState("");

  const byCode = useMemo(() => { const m = new Map<string, Owner[]>(); for (const r of set?.rows ?? []) (m.get(r.c) ?? m.set(r.c, []).get(r.c)!).push(r); for (const l of m.values()) l.sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0)); return m; }, [set]);
  const byInv = useMemo(() => { const m = new Map<string, Owner[]>(); for (const r of set?.rows ?? []) (m.get(r.i) ?? m.set(r.i, []).get(r.i)!).push(r); return m; }, [set]);
  const topInv = useMemo(() => [...byInv.entries()].map(([i, l]) => ({ i, l })).sort((a, b) => b.l.length - a.l.length || a.i.localeCompare(b.i)).slice(0, 25), [byInv]);
  const movers = useMemo(() => (set?.rows ?? []).map((r) => ({ r, d: delta(r) })).filter((x) => x.d != null && x.d !== 0).sort((a, b) => Math.abs(b.d!) * 1 - Math.abs(a.d!) * 1).slice(0, 60), [set]);
  const codes = useMemo(() => [...byCode.keys()].sort(), [byCode]);
  const invNames = useMemo(() => [...byInv.keys()].sort(), [byInv]);

  const holders = byCode.get(code) ?? [];
  const sumAll = holders.reduce((a, h) => a + (h.pct ?? 0), 0);
  const sumForeign = holders.filter((h) => h.s === "A").reduce((a, h) => a + (h.pct ?? 0), 0);
  const holdings = investor ? (byInv.get(investor) ?? []).slice().sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0)) : [];

  if (error) return <Notice error>{error}</Notice>;
  if (!set) return <Panel title="Pemilik saham"><Notice>{data ? "Data kepemilikan belum masuk. Data ini dikirim otomatis dari idx.co.id (sumber KSEI) setiap sore oleh admin." : "Memuat..."}</Notice></Panel>;

  return (
    <div className="flex flex-col gap-3">
      <Panel title="Pemilik saham di atas 5%" meta={`data KSEI per ${set.date} · ${n0.format(set.rows.length)} posisi · ${codes.length} emiten`}>
        <div className="space-y-3 p-4">
          <p className="text-[12px] text-fg-dim">Siapa pemegang besar tiap saham, apakah asing atau lokal, dan bagaimana posisinya berubah dari hari sebelumnya. Hanya kepemilikan tanpa warkat yang tercatat di KSEI.</p>
          <Pills<Mode> value={mode} onChange={(m) => { setMode(m); setInvestor(null); }} options={[["saham", "Per saham"], ["investor", "Per investor"], ["perubahan", "Perubahan hari ini"]]} />
        </div>
      </Panel>

      {mode === "saham" && (
        <>
          <div className="flex flex-wrap gap-2">
            {START.filter((c) => byCode.has(c)).map((c) => <button key={c} type="button" aria-pressed={code === c} className={CHIP} onClick={() => { setCode(c); setText(""); }}>{c}</button>)}
          </div>
          <label className="block">
            <span className="sr-only">Cari emiten</span>
            <input list="own-codes" value={text} placeholder="Emiten lain: ketik kode atau nama, lalu pilih" className="input w-full max-w-sm" onChange={(e) => { const v = e.target.value; setText(v); const c = v.trim().toUpperCase().slice(0, 4); if (byCode.has(c) && (v.length === 4 || v.includes(" "))) { setCode(c); setText(""); } }} />
            <datalist id="own-codes">{codes.map((c) => <option key={c} value={`${c} · ${NAME.get(c) ?? ""}`} />)}</datalist>
          </label>
          <div><button type="button" className={CHIP} onClick={() => router.push(`/stocks?tab=detail&kode=${code}`)}>Buka detail saham {code}</button></div>
          <OwnerHistoryPanel code={code} />
          <Panel title={`${code} · ${NAME.get(code) ?? ""}`} meta={holders.length ? `${holders.length} pemegang di atas 5% · total ${sumAll.toFixed(1)}% · asing ${sumForeign.toFixed(1)}%` : "tidak ada pemegang di atas 5%"}>
            {holders.length === 0 ? <p className="px-4 py-4 text-fg-dim">Tidak ada investor tunggal di atas 5% pada berkas ini. Sisanya tersebar di publik.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-[13px]">
                  <thead className="text-fg-faint"><tr>{["Pemegang", "Status", "Domisili", "Saham", "%", "Perubahan"].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
                  <tbody className="divide-y divide-line/70">
                    {holders.map((h) => (
                      <tr key={h.i}>
                        <td className="px-3 py-2"><button type="button" className="text-left hover:underline" onClick={() => { setInvestor(h.i); setMode("investor"); }}>{h.i}</button></td>
                        <td className="px-3 py-2"><StatusChip s={h.s} /></td>
                        <td className="px-3 py-2 text-fg-dim">{h.d || "–"}</td>
                        <td className="px-3 py-2 font-mono">{n0.format(h.sh)}</td>
                        <td className="px-3 py-2 font-mono">{pct(h.pct)}</td>
                        <td className={`px-3 py-2 font-mono ${dTone(delta(h))}`}>{dTxt(delta(h))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </>
      )}

      {mode === "investor" && (
        <>
          <p className="text-[12px] text-fg-dim">Investor dengan posisi di atas 5% di paling banyak emiten. Klik untuk melihat seluruh portofolionya, ini cara melihat grup yang dikendalikan satu pemilik.</p>
          <div className="flex flex-wrap gap-2">
            {topInv.map(({ i, l }) => <button key={i} type="button" aria-pressed={investor === i} className={CHIP} onClick={() => setInvestor(i)}>{i} <span className="font-mono text-tick">{l.length}</span></button>)}
          </div>
          <label className="block">
            <span className="sr-only">Cari investor</span>
            <input list="own-inv" value={text} placeholder="Cari nama investor lalu pilih" className="input w-full max-w-md" onChange={(e) => { const v = e.target.value; setText(v); if (byInv.has(v)) { setInvestor(v); setText(""); } }} />
            <datalist id="own-inv">{invNames.map((n) => <option key={n} value={n} />)}</datalist>
          </label>
          {investor && (
            <Panel title={investor} meta={`${holdings.length} emiten`}>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-[13px]">
                  <thead className="text-fg-faint"><tr>{["Emiten", "Nama", "Status", "%", "Perubahan"].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
                  <tbody className="divide-y divide-line/70">
                    {holdings.map((h) => (
                      <tr key={h.c}>
                        <td className="px-3 py-2 font-semibold"><button type="button" className="hover:underline" onClick={() => { setCode(h.c); setMode("saham"); }}>{h.c}</button></td>
                        <td className="max-w-[16rem] truncate px-3 py-2 text-fg-dim">{NAME.get(h.c) ?? ""}</td>
                        <td className="px-3 py-2"><StatusChip s={h.s} /></td>
                        <td className="px-3 py-2 font-mono">{pct(h.pct)}</td>
                        <td className={`px-3 py-2 font-mono ${dTone(delta(h))}`}>{dTxt(delta(h))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          )}
        </>
      )}

      {mode === "perubahan" && (
        <Panel title="Perubahan kepemilikan terbesar" meta={`dibanding hari bursa sebelumnya · ${movers.length} teratas`}>
          {movers.length === 0 ? <p className="px-4 py-4 text-fg-dim">Tidak ada perubahan posisi di atas 5% pada berkas ini.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-[13px]">
                <thead className="text-fg-faint"><tr>{["Emiten", "Pemegang", "Status", "Perubahan saham", "% sekarang"].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
                <tbody className="divide-y divide-line/70">
                  {movers.map(({ r, d }) => (
                    <tr key={r.c + r.i}>
                      <td className="px-3 py-2 font-semibold"><button type="button" className="hover:underline" onClick={() => { setCode(r.c); setMode("saham"); }}>{r.c}</button></td>
                      <td className="px-3 py-2"><button type="button" className="text-left hover:underline" onClick={() => { setInvestor(r.i); setMode("investor"); }}>{r.i}</button></td>
                      <td className="px-3 py-2"><StatusChip s={r.s} /></td>
                      <td className={`px-3 py-2 font-mono ${dTone(d)}`}>{dTxt(d)}</td>
                      <td className="px-3 py-2 font-mono">{pct(r.pct)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="border-t border-line/70 px-4 py-2 text-[12px] text-fg-faint">Perubahan menunjukkan pergerakan di rekening KSEI, bukan niat. Bisa berupa penjualan, pembelian, pemindahan antar rekening, atau penjaminan. Bukan saran investasi.</p>
        </Panel>
      )}
      <p className="text-[12px] text-fg-faint">Sumber: KSEI melalui idx.co.id. BEI dan KSEI tidak menjamin keakuratan data; hanya kepemilikan tanpa warkat dengan satu investor di atas 5%.</p>
    </div>
  );
}
