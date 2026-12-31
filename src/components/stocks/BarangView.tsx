"use client";

import { useEffect, useMemo, useState } from "react";
import { Notice } from "@/components/ui";
import { big } from "@/components/quant/fmt";
import type { BarangFull } from "@/lib/stocks/barang";

type Resp = { status: "ready"; rows: BarangFull[]; flowDays: number; ownerDate: string | null; withOwners: number } | { status: "building"; progress: { have: number; need: number } } | { status: "error"; error: string };
const lot = (v: number) => `${v < 0 ? "-" : "+"}${big(Math.abs(v))} lot`;
/** Porsi volume saat harga naik vs turun, dari selisih bersih (pct20 = (naik - turun) / total). */
const split = (pct: number) => { const buy = Math.round(((1 + pct) / 2) * 100); return { buy, sell: 100 - buy }; };
const WORD = { Menumpuk: "Akumulasi", Melepas: "Distribusi", Seimbang: "Seimbang" } as const;
function BuySell({ pct }: { pct: number }) {
  const { buy, sell } = split(pct);
  return (
    <div>
      <div className="flex h-2.5 overflow-hidden rounded-full bg-raised"><div className="bg-up" style={{ width: `${buy}%` }} /><div className="bg-down" style={{ width: `${sell}%` }} /></div>
      <div className="mt-1 flex justify-between text-[11px]"><span className="text-up">Pembeli {buy}%</span><span className="text-down">Penjual {sell}%</span></div>
    </div>
  );
}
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

const MV = { BARU: ["Masuk baru", "bg-up/15 text-up"], NAIK: ["Menambah", "bg-up/15 text-up"], TURUN: ["Mengurangi", "bg-down/15 text-down"], KELUAR: ["Keluar (<5%)", "bg-down/15 text-down"] } as const;
const sh = (v: number) => `${v < 0 ? "-" : "+"}${big(Math.abs(v))} lembar`;

/** Siapa pelakunya: asing (data harian IDX), pemegang besar (laporan kepemilikan) dan sisanya. */
function Pelaku({ b }: { b: BarangFull }) {
  const f = b.foreignLot20, o = b.otherLot20;
  const side = (v: number | null) => (v == null ? "–" : v > 0 ? "Akumulasi" : v < 0 ? "Distribusi" : "Netral");
  const cls = (v: number | null) => (v == null ? "text-fg-faint" : v > 0 ? "text-up" : v < 0 ? "text-down" : "text-fg-dim");
  const buy = b.movers.filter((m) => m.kind === "BARU" || m.kind === "NAIK"), sell = b.movers.filter((m) => m.kind === "TURUN" || m.kind === "KELUAR");
  return (
    <div className="rounded-xl bg-canvas/50 p-3">
      <div className="mb-2 text-[12.5px] font-medium">Siapa yang akumulasi, siapa yang distribusi?</div>
      <div className="grid gap-2 sm:grid-cols-3">
        <div className="rounded-lg bg-surface/60 p-2.5"><div className="text-[11.5px] text-fg-dim">Investor asing · 20 hari</div><div className={`text-[15px] font-semibold ${cls(f)}`}>{side(f)}</div><div className="font-mono text-[12px] text-fg-dim">{f == null ? "riwayat belum cukup" : lot(f)}</div><div className="mt-0.5 text-[10.5px] text-fg-faint">data nyata bursa (beli dikurangi jual)</div></div>
        <div className="rounded-lg bg-surface/60 p-2.5"><div className="text-[11.5px] text-fg-dim">Lokal dan lainnya · 20 hari</div><div className={`text-[15px] font-semibold ${cls(o)}`}>{side(o)}</div><div className="font-mono text-[12px] text-fg-dim">{o == null ? "riwayat belum cukup" : lot(o)}</div><div className="mt-0.5 text-[10.5px] text-fg-faint">perkiraan: total dikurangi asing. Nama pelaku tidak diumumkan</div></div>
        <div className="rounded-lg bg-surface/60 p-2.5"><div className="text-[11.5px] text-fg-dim">Pemegang besar (&gt;5%)</div><div className={`text-[15px] font-semibold ${buy.length > sell.length ? "text-up" : sell.length > buy.length ? "text-down" : "text-fg-dim"}`}>{b.movers.length === 0 ? "Tidak berubah" : buy.length > sell.length ? "Cenderung menambah" : sell.length > buy.length ? "Cenderung mengurangi" : "Campuran"}</div><div className="font-mono text-[12px] text-fg-dim">{b.movers.length === 0 ? "sejak laporan sebelumnya" : `${buy.length} menambah · ${sell.length} mengurangi`}</div><div className="mt-0.5 text-[10.5px] text-fg-faint">laporan bulanan resmi</div></div>
      </div>
      {b.movers.length > 0 ? (
        <ul className="mt-2 divide-y divide-line/40 text-[12px]">
          {b.movers.slice(0, 8).map((m) => (
            <li key={m.i} className="flex flex-wrap items-center gap-2 py-1.5">
              <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${MV[m.kind][1]}`}>{MV[m.kind][0]}</span>
              <span className="min-w-0 flex-1 truncate font-medium">{m.i}{m.s === "A" ? " (asing)" : ""}</span>
              <span className="font-mono text-fg-dim">{m.pct != null ? `${m.pct.toFixed(2)}%` : "<5%"}</span>
              <span className={`w-24 text-right font-mono ${m.dPct >= 0 ? "text-up" : "text-down"}`}>{m.dPct >= 0 ? "+" : ""}{m.dPct.toFixed(2)} poin</span>
              <span className="hidden w-32 text-right font-mono text-fg-faint sm:inline">{m.dSh ? sh(m.dSh) : ""}</span>
            </li>
          ))}
        </ul>
      ) : <p className="mt-2 text-[12px] text-fg-faint">Tidak ada pemegang di atas 5% yang berubah di laporan kepemilikan terbaru, atau datanya belum ada untuk saham ini.</p>}
      <p className="mt-2 text-[11px] text-fg-faint">Nama hanya tersedia untuk pemegang di atas 5% (laporan bulanan, bukan harian). Pembeli dan penjual harian di bawah itu tidak diumumkan bursa, jadi hanya bisa diperkirakan sebagai "asing" dan "lokal dan lainnya".</p>
    </div>
  );
}

function Detail({ b }: { b: BarangFull }) {
  const mx = Math.max(...b.series.map((x) => Math.abs(x.v)), 1);
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-tick/30 bg-surface/50 p-4">
      <div className="flex flex-wrap items-baseline gap-3"><h3 className="text-[20px] font-semibold">{b.code}</h3><span className="text-[12px] text-fg-faint">{b.sector ?? ""}</span><span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-medium ${b.label === "Menumpuk" ? "bg-up/15 text-up" : b.label === "Melepas" ? "bg-down/15 text-down" : "bg-raised text-fg-dim"}`}>{WORD[b.label]}</span></div>
      <div className="rounded-xl bg-canvas/50 p-3"><div className="mb-1.5 text-[12.5px] font-medium">Siapa yang lebih unggul dalam 20 hari terakhir?</div><BuySell pct={b.pct20} /></div>
      <p className={`text-[14px] font-medium ${TONE[b.tone]}`}>{b.verdict}</p>
      <Pelaku b={b} />
      <div className="rounded-xl bg-canvas/50 p-3 text-[12.5px]"><div className="mb-1 flex flex-wrap items-center gap-1.5"><span className="font-medium">Artinya:</span><span className={`rounded-full px-2 py-0.5 text-[10.5px] ${PW[b.power]}`}>{PWT[b.power]}</span><Chk ok={b.agree60} yes="sama dengan tren 60 hari" no="beda dengan tren 60 hari" /><Chk ok={b.foreignAgree} yes="asing searah" no="asing: berlawanan" /><span className="rounded-md bg-raised px-1.5 py-0.5 text-[10.5px] text-fg-dim">harga 20 hari {b.ret20 >= 0 ? "+" : ""}{(b.ret20 * 100).toFixed(1)}%</span></div><p className="text-fg-dim">{b.indikasi}</p></div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {([["Selisih beli dan jual", lot(b.net20), `${b.pct20 >= 0 ? "+" : ""}${(b.pct20 * 100).toFixed(0)}% dari total volume (1 lot = 100 lembar)`], ["Setara uang", `${b.val20 < 0 ? "-" : "+"}Rp${big(Math.abs(b.val20))}`, "selisih lot x harga"], ["Investor asing", b.foreignLot20 == null ? "–" : lot(b.foreignLot20), b.foreignLot20 == null ? "riwayat IDX belum cukup" : "beli bersih (+) atau jual bersih (-), data IDX"], ["Selain asing", b.otherLot20 == null ? "–" : lot(b.otherLot20), "lokal dan lainnya (perkiraan)"]] as [string, string, string][]).map(([k, v, s]) => <div key={k} className="rounded-xl bg-canvas/50 px-3 py-2"><div className="font-mono text-[16px] font-semibold">{v}</div><div className="mt-0.5 text-[12px]">{k}</div><div className="text-[11px] text-fg-faint">{s}</div></div>)}
      </div>
      <div><div className="mb-1.5 text-[12.5px] font-medium">Pembagian saham</div><Split b={b} /></div>
      {b.floatShares != null && <div className="grid gap-2 sm:grid-cols-2"><div className="rounded-xl bg-canvas/50 px-3 py-2 text-[12.5px]"><span className="text-fg-dim">Selisih beli dan jual 20 hari setara </span><b className={b.absorbedPctFloat != null && b.absorbedPctFloat >= 0 ? "text-up" : "text-down"}>{b.absorbedPctFloat == null ? "–" : `${b.absorbedPctFloat >= 0 ? "+" : ""}${b.absorbedPctFloat.toFixed(1)}%`}</b><span className="text-fg-dim"> dari saham beredar</span></div><div className="rounded-xl bg-canvas/50 px-3 py-2 text-[12.5px]"><span className="text-fg-dim">Butuh waktu </span><b>{b.daysToAbsorb == null ? "–" : `${Math.round(b.daysToAbsorb)} hari bursa`}</b><span className="text-fg-dim"> untuk memborong semua saham yang beredar, pada volume rata-rata</span></div></div>}
      <div><div className="mb-1 text-[12.5px] font-medium">Selisih beli dan jual yang menumpuk, 60 hari (hijau = pembeli unggul, merah = penjual unggul)</div><div className="flex h-20 items-center gap-px">{b.series.map((x) => <div key={x.d} title={`${x.d}: ${lot(x.v)}`} className="relative flex h-full flex-1 items-center"><div className="absolute inset-x-0 top-1/2 h-px bg-line/50" /><div className={`absolute inset-x-0 ${x.v >= 0 ? "bottom-1/2 bg-up/80" : "top-1/2 bg-down/80"}`} style={{ height: `${Math.max(2, (Math.abs(x.v) / mx) * 50)}%` }} /></div>)}</div></div>
      <p className="text-[11.5px] text-fg-faint">{b.note}</p>
    </div>
  );
}

const PWT = { Kuat: "Sinyal kuat", Sedang: "Sinyal sedang", Lemah: "Sinyal lemah" } as const;
const PW = { Kuat: "bg-up/15 text-up", Sedang: "bg-warn/15 text-warn", Lemah: "bg-raised text-fg-dim" } as const;
const Chk = ({ ok, yes, no }: { ok: boolean | null; yes: string; no: string }) => ok == null ? <span className="rounded-md bg-raised px-1.5 py-0.5 text-[10.5px] text-fg-faint">{no.split(":")[0]}: tidak ada data</span> : <span className={`rounded-md px-1.5 py-0.5 text-[10.5px] ${ok ? "bg-up/10 text-up" : "bg-warn/10 text-warn"}`}>{ok ? "✓ " + yes : "✗ " + no}</span>;

function Row({ b, on }: { b: BarangFull; on: (c: string) => void }) {
  const up = b.net20 >= 0;
  return (
    <li onClick={() => on(b.code)} className="cursor-pointer border-t border-line/50 px-4 py-3 transition hover:bg-raised/40">
      <div className="flex items-center gap-2"><span className="text-[15px] font-semibold">{b.code}</span><span className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${up ? "bg-up/15 text-up" : "bg-down/15 text-down"}`}>{up ? "AKUMULASI" : "DISTRIBUSI"}</span><span className={`rounded-full px-2 py-0.5 text-[10.5px] ${PW[b.power]}`}>{PWT[b.power]}</span><span className="ml-auto text-right text-[11.5px] text-fg-dim">harga 20 hari <b className={b.ret20 >= 0 ? "text-up" : "text-down"}>{b.ret20 >= 0 ? "+" : ""}{(b.ret20 * 100).toFixed(0)}%</b></span></div>
      <div className="mt-2"><BuySell pct={b.pct20} /></div>
      <p className="mt-1.5 text-[12px] leading-snug text-fg-dim">{b.indikasi}</p>
      <div className="mt-1.5 flex flex-wrap gap-1"><Chk ok={b.agree60} yes="sama dengan tren 60 hari" no="beda dengan tren 60 hari" /><Chk ok={b.foreignAgree} yes="asing searah" no="asing: berlawanan" />{b.hold ? <span className="rounded-md bg-raised px-1.5 py-0.5 text-[10.5px] text-fg-dim">pemegang besar {b.hold.lockedPct.toFixed(0)}% · di publik ≤{b.hold.floatPct.toFixed(0)}%</span> : null}<span className="rounded-md bg-raised px-1.5 py-0.5 text-[10.5px] text-fg-dim">selisih {lot(b.net20)}</span></div>
      <div className="mt-1.5 flex flex-wrap gap-1 text-[11px]">{b.foreignLot20 != null && b.foreignLot20 !== 0 && <span className={`rounded-md px-1.5 py-0.5 ${b.foreignLot20 > 0 ? "bg-up/10 text-up" : "bg-down/10 text-down"}`}>Asing {b.foreignLot20 > 0 ? "akumulasi" : "distribusi"} {lot(b.foreignLot20)}</span>}{b.movers.slice(0, 2).map((m) => <span key={m.i} className={`max-w-[16rem] truncate rounded-md px-1.5 py-0.5 ${m.kind === "BARU" || m.kind === "NAIK" ? "bg-up/10 text-up" : "bg-down/10 text-down"}`}>{m.i}: {MV[m.kind][0].toLowerCase()} {m.dPct >= 0 ? "+" : ""}{m.dPct.toFixed(2)} poin</span>)}</div>
    </li>
  );
}

function Legend() {
  return (
    <details className="rounded-2xl border border-line bg-surface/60 px-4 py-3 text-[12.5px]" open>
      <summary className="cursor-pointer font-medium">Cara membaca halaman ini (30 detik)</summary>
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        <div className="rounded-xl bg-canvas/40 p-3"><div className="mb-1 font-medium text-fg">1. Siapa yang unggul?</div><p className="text-fg-dim">Kami bandingkan volume saat harga <b className="text-up">naik</b> (dianggap pembeli) dengan saat harga <b className="text-down">turun</b> (dianggap penjual) selama 20 hari. Pembeli unggul lebih dari 15% = <b className="text-up">Akumulasi</b> (pembeli mengumpulkan saham). Penjual unggul lebih dari 15% = <b className="text-down">Distribusi</b> (penjual melepas saham). Di antaranya = seimbang.</p></div>
        <div className="rounded-xl bg-canvas/40 p-3"><div className="mb-1 font-medium text-fg">2. Seberapa bisa dipercaya?</div><p className="text-fg-dim"><b className="text-up">Sinyal kuat</b> bila unggulnya besar dan didukung tren 60 hari atau investor asing. <b className="text-warn">Sedang</b> bila sebagian terpenuhi. <b>Lemah</b> bila belum ada dukungan.</p></div>
        <div className="rounded-xl bg-canvas/40 p-3"><div className="mb-1 font-medium text-fg">3. Harga ikut bergerak?</div><p className="text-fg-dim">Harga naik + akumulasi = sehat. Harga turun + akumulasi = ada yang menampung. Harga naik + distribusi = hati-hati. Harga turun + distribusi = tekanan jual.</p></div>
      </div>
      <p className="mt-2 text-fg-faint">Istilah: akumulasi = saham dikumpulkan pembeli, distribusi = saham dilepas penjual. "Barang" = saham. 1 lot = 100 lembar. Ini perkiraan dari volume dan arah harga, bukan data siapa yang membeli.</p>
    </details>
  );
}

export function BarangView() {
  const [r, setR] = useState<Resp | null>(null); const k0 = typeof window !== "undefined" ? (new URLSearchParams(window.location.search).get("kode") ?? "").toUpperCase().slice(0, 4) : ""; const [pick, setPick] = useState(/^[A-Z]{4}$/.test(k0) ? k0 : ""); const [typed, setTyped] = useState(/^[A-Z]{4}$/.test(k0) ? k0 : "");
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
        <p className="mt-1 max-w-3xl text-[19px] font-semibold leading-snug">Dari {rows.length} saham likuid, {acc.length} sedang akumulasi (dikumpulkan pembeli) dan {rel.length} sedang distribusi (dilepas penjual){tight > 0 ? `. ${tight} saham akumulasi itu jumlah sahamnya di publik sudah tipis` : ""}.</p>
        <p className="mt-2 max-w-3xl text-[13px] leading-relaxed text-fg-dim">Dalam 20 hari terakhir, apakah pembeli atau penjual yang lebih unggul? Dihitung dari volume saat harga naik dan saat harga turun, lalu dibandingkan dengan berapa persen saham yang dipegang pemegang besar (di atas 5%) dan berapa yang beredar di publik.</p>
        <div className="mt-3 flex flex-wrap gap-2 text-[11.5px] text-fg-dim"><span className="chip">{rows.length} saham likuid</span><span className="chip">pembagian saham: {r.withOwners} saham{r.ownerDate ? `, laporan ${r.ownerDate}` : ""}</span><span className="chip">arus asing: {r.flowDays} hari data</span></div>
      </div>

      <Legend />
      <div className="flex flex-wrap items-center gap-2"><span className="text-[14px] font-semibold">Cek satu saham</span><input className="input w-24" value={typed} placeholder="Kode" onChange={(e) => find(e.target.value)} />{typed.length === 4 && !sel && <span className="text-[12px] text-fg-faint">{typed} tidak ada di daftar saham likuid yang dipindai.</span>}</div>
      {sel && <Detail b={sel} />}

      <div className="grid gap-4 lg:grid-cols-2">
        {([["Akumulasi terbesar", acc, "▲", "text-up", "border-up/20"], ["Distribusi terbesar", rel, "▼", "text-down", "border-down/20"]] as [string, BarangFull[], string, string, string][]).map(([t, list, ic, c, bd]) => (
          <section key={t} className={`overflow-hidden rounded-2xl border bg-surface ${bd}`}>
            <header className="flex items-baseline justify-between px-4 py-3"><div><h3 className="text-[14px] font-semibold">{t}</h3><p className="text-[11.5px] text-fg-faint">Urut dari nilai terbesar, 20 hari terakhir. Klik untuk detail.</p></div><span className={`text-[18px] ${c}`}>{ic}</span></header>
            {list.length === 0 ? <Notice>Tidak ada saham pada kategori ini.</Notice> : <ul>{list.map((b) => <Row key={b.code} b={b} on={(k) => { setPick(k); setTyped(k); window.scrollTo({ top: 0, behavior: "smooth" }); }} />)}</ul>}
          </section>
        ))}
      </div>
      <Notice>Ini perkiraan dari data publik, bukan identitas bandar. Selisih beli dan jual dihitung dari volume hari harga naik dikurangi volume hari harga turun. Pembagian saham hanya mencakup pemegang di atas 5%, sehingga angka saham beredar adalah batas atas. Bukan nasihat investasi.</Notice>
    </div>
  );
}
