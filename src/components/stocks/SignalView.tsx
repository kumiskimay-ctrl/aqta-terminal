"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Eye, Info, TrendingDown, TrendingUp, Users, type LucideIcon } from "lucide-react";
import { Notice, Panel } from "@/components/ui";
import { pc } from "@/components/quant/fmt";
import type { SignalRow } from "@/lib/stocks/flowSignals";

type Resp = { status: "ready"; rows: SignalRow[]; flowDays: number; asOf: number } | { status: "building"; progress: { have: number; need: number } } | { status: "error"; error: string };
type Mode = "acc" | "dist" | "bandar" | "retail";

interface ModeDef {
  id: Mode;
  name: string;
  icon: LucideIcon;
  /** satu kalimat awam: apa artinya */
  plain: string;
  /** apa yang dicari sistem */
  how: string;
  tone: { text: string; ring: string; hover: string; bg: string; bar: string };
}
const MODES: ModeDef[] = [
  { id: "acc", name: "Akumulasi", icon: TrendingUp, plain: "Barang diam-diam dikumpulkan", how: "Volume saat harga naik jauh lebih besar daripada saat turun, atau ada volume sangat besar tetapi harga nyaris tidak bergerak.", tone: { text: "text-up", hover: "hover:border-up/50", ring: "border-up/50", bg: "bg-up/10", bar: "bg-up" } },
  { id: "dist", name: "Distribusi", icon: TrendingDown, plain: "Barang pelan-pelan dilepas", how: "Harga sudah di dekat puncak tetapi volume tidak mendukung, atau volume saat harga turun lebih dominan.", tone: { text: "text-down", hover: "hover:border-down/50", ring: "border-down/50", bg: "bg-down/10", bar: "bg-down" } },
  { id: "bandar", name: "Jejak pelaku besar", icon: Eye, plain: "Transaksi besar tanpa harga bergerak", how: "Volume besar tanpa kenaikan harga, dengan nilai rata-rata per transaksi yang besar (ciri pembelian institusi).", tone: { text: "text-violet", hover: "hover:border-violet/50", ring: "border-violet/50", bg: "bg-violet/10", bar: "bg-violet" } },
  { id: "retail", name: "Ritel sedang ramai", icon: Users, plain: "Ramai dikejar investor kecil", how: "Harga dan volume melonjak dengan transaksi kecil-kecil, sementara asing tidak ikut membeli.", tone: { text: "text-[#f0b90b]", hover: "hover:border-[#f0b90b]/50", ring: "border-[#f0b90b]/50", bg: "bg-[#f0b90b]/10", bar: "bg-[#f0b90b]" } },
];

const rpm = (x: number | null) => (x == null ? "–" : x >= 1e6 ? `Rp${(x / 1e6).toFixed(1)} jt` : `Rp${(x / 1e3).toFixed(0)} rb`);
const inMode = (m: Mode, x: SignalRow) => (m === "acc" ? x.label === "Akumulasi" : m === "dist" ? x.label === "Distribusi" : m === "bandar" ? x.bandar : x.retail);
const PAGE = 24;

/** Kalimat awam yang merangkum satu saham sesuai mode yang dipilih. */
function summary(m: Mode, x: SignalRow): string {
  const move = `Harga ${x.ret20 >= 0 ? "naik" : "turun"} ${Math.abs(x.ret20 * 100).toFixed(1)}% dalam 20 hari`;
  const foreign = x.foreignNet20 == null ? "" : x.foreignNet20 >= 0 ? `, asing beli bersih ${(x.foreignNet20 * 100).toFixed(1)}%` : `, asing jual bersih ${Math.abs(x.foreignNet20 * 100).toFixed(1)}%`;
  if (m === "acc") return `${move}${foreign}. Pola volume condong ke pembelian, jadi ada kemungkinan barang sedang dikumpulkan.`;
  if (m === "dist") return `${move}${foreign}. Pola volume condong ke penjualan atau tidak mendukung harga, jadi ada kemungkinan barang sedang dilepas.`;
  if (m === "bandar") return `${move}. Ada hari-hari dengan volume sangat besar dan nilai per transaksi besar, ciri yang sering muncul saat pelaku besar bertransaksi.`;
  return `${move}${foreign}. Lonjakan terjadi dengan transaksi kecil-kecil, ciri keramaian investor ritel yang bisa cepat berbalik.`;
}

function Strength({ pts, bar }: { pts: number; bar: string }) {
  const n = Math.max(1, Math.min(5, Math.round(pts)));
  return (
    <div className="flex items-center gap-1.5" title={`Kekuatan sinyal ${n} dari 5`}>
      <div className="flex gap-0.5">
        {Array.from({ length: 5 }, (_, i) => (
          <span key={i} className={`h-1.5 w-4 rounded-full ${i < n ? bar : "bg-raised"}`} />
        ))}
      </div>
      <span className="text-[11px] text-fg-faint">{n <= 2 ? "lemah" : n <= 3 ? "sedang" : "kuat"}</span>
    </div>
  );
}

function Stat({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-lg bg-panel/70 px-2.5 py-1.5" title={hint}>
      <p className="text-[10.5px] text-fg-faint">{label}</p>
      <div className="font-mono text-[13px] font-semibold">{children}</div>
    </div>
  );
}

function StockCard({ x, m, onOpen }: { x: SignalRow; m: ModeDef; onOpen: () => void }) {
  const pts = m.id === "dist" ? x.distPts : x.accPts;
  const posPct = Math.round(x.pos60 * 100);
  return (
    <article role="button" tabIndex={0} onClick={onOpen} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onOpen()} className={`group flex cursor-pointer flex-col gap-3 rounded-2xl border border-line bg-raised/40 p-3.5 transition ${m.tone.hover} hover:bg-raised/70 focus-visible:outline-2 focus-visible:outline-tick`}>
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-baseline gap-2">
            <span className="text-[16px] font-bold">{x.code}</span>
            <span className="truncate text-[11.5px] text-fg-faint">{x.sector ?? ""}</span>
          </p>
          <p className="font-mono text-[12px] text-fg-dim">Rp{x.price.toLocaleString("id-ID")}</p>
        </div>
        <Strength pts={pts} bar={m.tone.bar} />
      </header>

      <p className="text-[12.5px] leading-relaxed text-fg">{summary(m.id, x)}</p>

      <ul className="space-y-1">
        {x.reasons.slice(0, 3).map((t) => (
          <li key={t} className="flex gap-1.5 text-[12px] leading-snug text-fg-dim">
            <Check className={`mt-0.5 size-3.5 shrink-0 ${m.tone.text}`} aria-hidden />
            {t}
          </li>
        ))}
      </ul>

      <div className="mt-auto grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        <Stat label="Harga 20 hari"><span className={x.ret20 >= 0 ? "text-up" : "text-down"}>{pc(x.ret20, 1)}</span></Stat>
        <Stat label="Posisi harga 3 bln" hint="0% = terendah, 100% = tertinggi dalam 60 hari terakhir">
          <div className="flex items-center gap-1.5">
            <span>{posPct}%</span>
            <span className="relative h-1.5 w-full overflow-hidden rounded-full bg-raised"><span className={`absolute inset-y-0 left-0 rounded-full ${m.tone.bar}`} style={{ width: `${Math.max(3, posPct)}%` }} /></span>
          </div>
        </Stat>
        <Stat label="Asing 20 hari" hint="Beli bersih (+) atau jual bersih (−) investor asing sebagai porsi volume">
          {x.foreignNet20 == null ? <span className="text-fg-faint">tak ada data</span> : <span className={x.foreignNet20 >= 0 ? "text-up" : "text-down"}>{pc(x.foreignNet20, 1)}</span>}
        </Stat>
        <Stat label="Rata-rata transaksi" hint="Nilai rata-rata per transaksi 5 hari terakhir; makin besar, makin condong ke pemain besar">{rpm(x.avgTrade)}</Stat>
      </div>
      <p className={`flex items-center gap-1 text-[11.5px] opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100 ${m.tone.text}`}>
        Buka dossier lengkap <ArrowRight className="size-3.5" aria-hidden />
      </p>
    </article>
  );
}

export function SignalView() {
  const router = useRouter();
  const [r, setR] = useState<Resp | null>(null);
  const [mode, setMode] = useState<Mode>("acc");
  const [shown, setShown] = useState(PAGE);
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        const res = await fetch("/api/stocks/signals");
        if (res.status === 401) {
          window.location.href = "/login";
          return;
        }
        const b = (await res.json()) as Resp;
        if (!alive) return;
        setR(b);
        if (b.status === "building") timer = setTimeout(load, 3000);
      } catch {
        if (alive) setR({ status: "error", error: "Tidak bisa menghubungi server." });
      }
    };
    load();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, []);
  const list = useMemo(() => {
    if (!r || r.status !== "ready") return [];
    const f = (r.rows ?? []).filter((x) => inMode(mode, x));
    return f.sort((a, b) => (mode === "dist" ? b.distPts - a.distPts : b.accPts - a.accPts) || b.absorption - a.absorption);
  }, [r, mode]);

  if (!r) return <Panel title="Bandar & ritel"><Notice>Memuat…</Notice></Panel>;
  if (r.status === "error") return <Panel title="Bandar & ritel"><Notice error>{r.error}</Notice></Panel>;
  if (r.status === "building") return <Panel title="Bandar & ritel" meta="menyiapkan data otomatis"><Notice>Mengambil riwayat harga {r.progress.have}/{r.progress.need} saham. Halaman memperbarui diri.</Notice></Panel>;

  const cur = MODES.find((m) => m.id === mode)!;
  const Icon = cur.icon;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start gap-2.5 rounded-xl border border-line bg-raised/40 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-fg-dim">
        <Info className="mt-0.5 size-4 shrink-0 text-tick" aria-hidden />
        <p>
          <b className="text-fg">Cara membacanya:</b> sistem memindai {r.rows.length} saham dan mencari pola dari harga, volume, ukuran transaksi, dan arus asing. Ini <b className="text-fg">dugaan pola, bukan data siapa yang membeli</b> (IDX tidak membuka identitas broker per saham secara gratis). Pakai sebagai bahan telaah, lalu cek dossier saham sebelum memutuskan.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {MODES.map((m) => {
          const n = (r.rows ?? []).filter((x) => inMode(m.id, x)).length;
          const MI = m.icon;
          const active = mode === m.id;
          return (
            <button key={m.id} type="button" onClick={() => { setMode(m.id); setShown(PAGE); }} aria-pressed={active} className={`flex flex-col gap-1 rounded-2xl border p-3 text-left transition ${active ? `${m.tone.ring} ${m.tone.bg}` : "border-line bg-surface hover:border-line-strong"}`}>
              <span className={`flex items-center gap-1.5 text-[12.5px] font-semibold ${active ? m.tone.text : "text-fg-dim"}`}>
                <MI className="size-4" aria-hidden />
                {m.name}
              </span>
              <span className="font-mono text-[26px] leading-none font-semibold">{n}</span>
              <span className="text-[11.5px] leading-snug text-fg-faint">{m.plain}</span>
            </button>
          );
        })}
      </div>

      <Panel title={cur.name} meta={`${list.length} dari ${r.rows.length} saham · riwayat harga 5 th · ${r.flowDays} hari data IDX`}>
        <div className="flex items-start gap-2 border-b border-line/60 px-4 py-2.5 text-[12.5px] text-fg-dim">
          <Icon className={`mt-0.5 size-4 shrink-0 ${cur.tone.text}`} aria-hidden />
          <p><b className="text-fg">Yang dicari:</b> {cur.how}</p>
        </div>
        {list.length === 0 ? (
          <Notice>Tidak ada saham yang memenuhi pola ini saat ini. Itu hasil normal; sistem tidak memaksa sinyal.</Notice>
        ) : (
          <>
            <div className="grid gap-3 p-3 sm:p-4 xl:grid-cols-2">
              {list.slice(0, shown).map((x) => (
                <StockCard key={x.code} x={x} m={cur} onOpen={() => router.push(`/stocks?tab=dossier&kode=${x.code}`)} />
              ))}
            </div>
            {list.length > shown && (
              <div className="border-t border-line/60 p-3 text-center">
                <button type="button" className="btn h-8 text-[12px]" onClick={() => setShown((n) => n + PAGE)}>Tampilkan {Math.min(PAGE, list.length - shown)} saham lagi</button>
              </div>
            )}
          </>
        )}
        <p className="border-t border-line/60 px-4 py-2 text-[11.5px] text-fg-faint">Kekuatan sinyal dihitung dari jumlah ciri yang terpenuhi (1–5 batang). Klik kartu untuk membuka dossier. Cakupan: 150 emiten terbesar.</p>
      </Panel>
    </div>
  );
}
