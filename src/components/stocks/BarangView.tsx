"use client";

import { useEffect, useMemo, useState } from "react";
import { Notice } from "@/components/ui";
import { big } from "@/components/quant/fmt";
import type { BarangFull } from "@/lib/stocks/barang";

type Resp = { status: "ready"; rows: BarangFull[]; flowDays: number; ownerDate: string | null; withOwners: number } | { status: "building"; progress: { have: number; need: number } } | { status: "error"; error: string };
const lot = (v: number) => `${v < 0 ? "-" : "+"}${big(Math.abs(v))} lot`;
const TONE = { up: "text-up", down: "text-down", warn: "text-warn", dim: "text-fg-dim" } as const;
const PAL = ["bg-tick", "bg-warn", "bg-up", "bg-down", "bg-fg-dim", "bg-line-strong"];

function Split({ b }: { b: BarangFull }) {
  const h = b.hold; if (!h) return <p className="text-[12px] text-fg-faint">Pembagian saham dari laporan pemegang di atas 5% belum ada untuk saham ini.</p>;
  return (
    <div>
      <div className="flex h-5 overflow-hidden rounded-full bg-raised">{h.holders.map((x, i) => <div key={x.i} title={`${x.i}: ${x.pct.toFixed(1)}%`} className={PAL[i % PAL.length]} style={{ width: `${x.pct}%` }} />)}<div title={`Beredar (batas atas): ${h.floatPct.toFixed(1)}%`} className="bg-raised" style={{ width: `${h.floatPct}%` }} /></div>
      <ul className="mt-2 grid gap-x-4 gap-y-1 text-[12px] sm:grid-cols-2">{h.holders.map((x, i) => <li key={x.i} className="flex items-center gap-2"><span className={`h-2 w-2 shrink-0 rounded-full ${PAL[i % PAL.length]}`} /><span className="min-w-0 flex-1 truncate">{x.i}{x.s === "A" ? " (asing)" : ""}</span><span className="font-mono text-fg-dim">{x.pct.toFixed(1)}%</span></li>)}<li className="flex items-center gap-2"><span className="h-2 w-2 shrink-0 rounded-full border border-fg-faint" /><span className="flex-1">Beredar di publik (paling banyak)</span><span className="font-mono text-fg-dim">{h.floatPct.toFixed(1)}%</span></li></ul>
    </div>
  );
}

function Detail({ b }: { b: BarangFull }) {
  const mx = Math.max(...b.series.map((x) => Math.abs(x.v)), 1);
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-tick/30 bg-surface/50 p-4">
      <div className="flex flex-wrap items-baseline gap-3"><h3 className="text-[20px] font-semibold">{b.code}</h3><span className="text-[12px] text-fg-faint">{b.sector ?? ""}</span><span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-medium ${b.label === "Menumpuk" ? "bg-up/15 text-up" : b.label === "Melepas" ? "bg-down/15 text-down" : "bg-raised text-fg-dim"}`}>{b.label}</span></div>
      <p className={`text-[14px] font-medium ${TONE[b.tone]}`}>{b.verdict}</p>
      <div className="rounded-xl bg-canvas/50 p-3 text-[12.5px]"><div className="mb-1 flex flex-wrap items-center gap-1.5"><span className="font-medium">Indikasi:</span><span className={`rounded-full px-2 py-0.5 text-[10.5px] ${PW[b.power]}`}>{b.power}</span><Chk ok={b.agree60} yes="searah 60 hari" no="beda arah 60 hari" /><Chk ok={b.foreignAgree} yes="asing ikut" no="asing: berlawanan" /><span className="rounded-md bg-raised px-1.5 py-0.5 text-[10.5px] text-fg-dim">harga 20 hari {b.ret20 >= 0 ? "+" : ""}{(b.ret20 * 100).toFixed(1)}%</span></div><p className="text-fg-dim">{b.indikasi}</p></div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {([["Barang bersih 20 hari", lot(b.net20), `${b.pct20 >= 0 ? "+" : ""}${(b.pct20 * 100).toFixed(0)}% dari volume`], ["Perkiraan nilai", `${b.val20 < 0 ? "-" : "+"}Rp${big(Math.abs(b.val20))}`, "lot bersih x harga"], ["Dari asing", b.foreignLot20 == null ? "–" : lot(b.foreignLot20), b.foreignLot20 == null ? "riwayat IDX belum cukup" : "data nyata IDX"], ["Dari pihak lain", b.otherLot20 == null ? "–" : lot(b.otherLot20), "selisih dari perkiraan total"]] as [string, string, string][]).map(([k, v, s]) => <div key={k} className="rounded-xl bg-canvas/50 px-3 py-2"><div className="font-mono text-[16px] font-semibold">{v}</div><div className="mt-0.5 text-[12px]">{k}</div><div className="text-[11px] text-fg-faint">{s}</div></div>)}
      </div>
      <div><div className="mb-1.5 text-[12.5px] font-medium">Pembagian saham</div><Split b={b} /></div>
      {b.floatShares != null && <div className="grid gap-2 sm:grid-cols-2"><div className="rounded-xl bg-canvas/50 px-3 py-2 text-[12.5px]"><span className="text-fg-dim">Barang bersih 20 hari setara </span><b className={b.absorbedPctFloat != null && b.absorbedPctFloat >= 0 ? "text-up" : "text-down"}>{b.absorbedPctFloat == null ? "–" : `${b.absorbedPctFloat >= 0 ? "+" : ""}${b.absorbedPctFloat.toFixed(1)}%`}</b><span className="text-fg-dim"> dari saham beredar</span></div><div className="rounded-xl bg-canvas/50 px-3 py-2 text-[12.5px]"><span className="text-fg-dim">Saham beredar habis dalam </span><b>{b.daysToAbsorb == null ? "–" : `${Math.round(b.daysToAbsorb)} hari bursa`}</b><span className="text-fg-dim"> pada volume rata-rata</span></div></div>}
      <div><div className="mb-1 text-[12.5px] font-medium">Penumpukan kumulatif 60 hari</div><div className="flex h-20 items-center gap-px">{b.series.map((x) => <div key={x.d} title={`${x.d}: ${lot(x.v)}`} className="relative flex h-full flex-1 items-center"><div className="absolute inset-x-0 top-1/2 h-px bg-line/50" /><div className={`absolute inset-x-0 ${x.v >= 0 ? "bottom-1/2 bg-up/80" : "top-1/2 bg-down/80"}`} style={{ height: `${Math.max(2, (Math.abs(x.v) / mx) * 50)}%` }} /></div>)}</div></div>
      <p className="text-[11.5px] text-fg-faint">{b.note}</p>
    </div>
  );
}

const PW = { Kuat: "bg-up/15 text-up", Sedang: "bg-warn/15 text-warn", Lemah: "bg-raised text-fg-dim" } as const;
const Chk = ({ ok, yes, no }: { ok: boolean | null; yes: string; no: string }) => ok == null ? <span className="rounded-md bg-raised px-1.5 py-0.5 text-[10.5px] text-fg-faint">{no.split(":")[0]}: tidak ada data</span> : <span className={`rounded-md px-1.5 py-0.5 text-[10.5px] ${ok ? "bg-up/10 text-up" : "bg-warn/10 text-warn"}`}>{ok ? "✓ " + yes : "✗ " + no}</span>;

function Row({ b, on }: { b: BarangFull; on: (c: string) => void }) {
  const up = b.net20 >= 0;
  return (
    <li onClick={() => on(b.code)} className="cursor-pointer border-t border-line/50 px-4 py-3 transition hover:bg-raised/40">
      <div className="flex items-center gap-2"><span className="text-[15px] font-semibold">{b.code}</span><span className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${up ? "bg-up/15 text-up" : "bg-down/15 text-down"}`}>{up ? "DITUMPUK" : "DILEPAS"}</span><span className={`rounded-full px-2 py-0.5 text-[10.5px] ${PW[b.power]}`}>{b.power}</span><span className="ml-auto text-right font-mono text-[12.5px]"><span className={up ? "text-up" : "text-down"}>{lot(b.net20)}</span></span></div>
      <div className="mt-1.5 flex items-center gap-2"><div className="h-1.5 flex-1 overflow-hidden rounded-full bg-raised"><div className={`h-full rounded-full ${up ? "bg-up" : "bg-down"}`} style={{ width: `${Math.max(6, Math.min(100, Math.abs(b.pct20) * 100 * 2))}%` }} /></div><span className="w-28 text-right text-[11px] text-fg-dim">{Math.abs(b.pct20 * 100).toFixed(0)}% dari volume · harga {b.ret20 >= 0 ? "+" : ""}{(b.ret20 * 100).toFixed(0)}%</span></div>
      <div className="mt-1.5 flex flex-wrap gap-1"><Chk ok={b.agree60} yes="searah 60 hari" no="beda arah 60 hari" /><Chk ok={b.foreignAgree} yes="asing ikut" no="asing: berlawanan" />{b.hold ? <span className="rounded-md bg-raised px-1.5 py-0.5 text-[10.5px] text-fg-dim">pemegang besar {b.hold.lockedPct.toFixed(0)}% · beredar ≤{b.hold.floatPct.toFixed(0)}%</span> : <span className="rounded-md bg-raised px-1.5 py-0.5 text-[10.5px] text-fg-faint">pembagian saham belum ada</span>}</div>
      <p className="mt-1.5 text-[12px] leading-snug text-fg-dim">{b.indikasi}</p>
    </li>
  );
}

function Legend() {
  return (
    <details className="rounded-2xl border border-line bg-surface/60 px-4 py-3 text-[12.5px]" open>
      <summary className="cursor-pointer font-medium">Cara menentukan ditumpuk atau dilepas</summary>
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        <div className="rounded-xl bg-canvas/40 p-3"><div className="mb-1 font-medium text-fg">1. Parameter</div><p className="text-fg-dim">Selisih volume hari naik dan hari turun selama 20 hari, dibagi total volume. <b className="text-up">Di atas +15%</b> = ditumpuk, <b className="text-down">di bawah -15%</b> = dilepas, di antaranya = seimbang.</p></div>
        <div className="rounded-xl bg-canvas/40 p-3"><div className="mb-1 font-medium text-fg">2. Kekuatan</div><p className="text-fg-dim"><b className="text-up">Kuat</b>: selisih ≥30% dan ada konfirmasi. <b className="text-warn">Sedang</b>: selisih ≥20% atau ada satu konfirmasi. <b>Lemah</b>: sisanya. Konfirmasi = searah dengan 60 hari, dan asing searah.</p></div>
        <div className="rounded-xl bg-canvas/40 p-3"><div className="mb-1 font-medium text-fg">3. Indikasi</div><p className="text-fg-dim">Arti dibaca dari harga 20 hari: naik + ditumpuk = sehat; turun + ditumpuk = ditampung; naik + dilepas = waspada distribusi; turun + dilepas = tekanan jual.</p></div>
      </div>
    </details>
  );
}

export function BarangView() {
  const [r, setR] = useState<Resp | null>(null); const [pick, setPick] = useState(""); const [typed, setTyped] = useState("");
  useEffect(() => { let alive = true; let t: ReturnType<typeof setTimeout>; const load = async () => { try { const res = await fetch("/api/stocks/barang"); if (res.status === 401) { window.location.href = "/login"; return; } const b = (await res.json()) as Resp; if (!alive) return; setR(b); if (b.status === "building") t = setTimeout(load, 3000); } catch { if (alive) setR({ status: "error", error: "Tidak bisa menghubungi server." }); } }; load(); return () => { alive = false; clearTimeout(t); }; }, []);
  const rows = useMemo(() => (r && r.status === "ready" ? r.rows ?? [] : []), [r]);
  const acc = useMemo(() => rows.filter((x) => x.label === "Menumpuk").sort((a, b) => b.val20 - a.val20).slice(0, 12), [rows]);
  const rel = useMemo(() => rows.filter((x) => x.label === "Melepas").sort((a, b) => a.val20 - b.val20).slice(0, 12), [rows]);
  const tight = useMemo(() => rows.filter((x) => x.label === "Menumpuk" && x.hold && x.hold.floatPct < 30).length, [rows]);
  if (!r) return <Notice>Menghitung barang...</Notice>;
  if (r.status === "error") return <Notice error>{r.error}</Notice>;
  if (r.status === "building") return <Notice>Menyiapkan riwayat harga {r.progress.have}/{r.progress.need} saham. Halaman memperbarui diri.</Notice>;
  const sel = rows.find((x) => x.code === (pick || typed));
  const find = (v: string) => { const c = v.toUpperCase().slice(0, 4); setTyped(c); if (c.length === 4) setPick(c); };
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-2xl border border-line bg-gradient-to-br from-surface via-surface to-tick/10 p-5">
        <div className="text-[12px] font-medium text-tick">Hitung Barang</div>
        <p className="mt-1 max-w-3xl text-[19px] font-semibold leading-snug">{acc.length} saham sedang ditumpuk dan {rel.length} sedang dilepas{tight > 0 ? `; ${tight} di antaranya barang beredarnya tipis` : ""}.</p>
        <p className="mt-2 max-w-3xl text-[13px] leading-relaxed text-fg-dim">Sistem menghitung otomatis: berapa lot yang bersih terserap (dari volume dan arah harga), lalu membandingkannya dengan pembagian saham, yaitu berapa persen dipegang pemegang besar (KSEI di atas 5%) dan berapa yang tersisa di publik.</p>
        <div className="mt-3 flex flex-wrap gap-2 text-[11.5px] text-fg-dim"><span className="chip">{rows.length} saham likuid</span><span className="chip">pembagian saham: {r.withOwners} saham{r.ownerDate ? `, laporan ${r.ownerDate}` : ""}</span><span className="chip">arus asing: {r.flowDays} hari data</span></div>
      </div>

      <Legend />
      <div className="flex flex-wrap items-center gap-2"><span className="text-[14px] font-semibold">Cek satu saham</span><input className="input w-24" value={typed} placeholder="Kode" onChange={(e) => find(e.target.value)} />{typed.length === 4 && !sel && <span className="text-[12px] text-fg-faint">{typed} tidak ada di daftar saham likuid yang dipindai.</span>}</div>
      {sel && <Detail b={sel} />}

      <div className="grid gap-4 lg:grid-cols-2">
        {([["Paling banyak ditumpuk", acc, "▲", "text-up", "border-up/20"], ["Paling banyak dilepas", rel, "▼", "text-down", "border-down/20"]] as [string, BarangFull[], string, string, string][]).map(([t, list, ic, c, bd]) => (
          <section key={t} className={`overflow-hidden rounded-2xl border bg-surface ${bd}`}>
            <header className="flex items-baseline justify-between px-4 py-3"><div><h3 className="text-[14px] font-semibold">{t}</h3><p className="text-[11.5px] text-fg-faint">Perkiraan 20 hari. Klik untuk detail.</p></div><span className={`text-[18px] ${c}`}>{ic}</span></header>
            {list.length === 0 ? <Notice>Tidak ada saham pada kategori ini.</Notice> : <ul>{list.map((b) => <Row key={b.code} b={b} on={(k) => { setPick(k); setTyped(k); window.scrollTo({ top: 0, behavior: "smooth" }); }} />)}</ul>}
          </section>
        ))}
      </div>
      <Notice>Ini perkiraan dari data publik, bukan identitas bandar. Lot bersih dihitung dari volume hari naik dikurangi volume hari turun. Pembagian saham hanya mencakup pemegang di atas 5%, sehingga angka beredar adalah batas atas. Bukan nasihat investasi.</Notice>
    </div>
  );
}
