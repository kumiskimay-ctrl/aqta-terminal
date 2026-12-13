"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { DataTable, Kpi, Notice, Panel, useApi, type Column } from "@/components/ui";
import { canShort, execCost, maxLeverage, type Market } from "@/lib/paperExec";
import { parseKey } from "@/lib/priceKey";
import { useLocal } from "@/lib/useLocal";
import type { Quote } from "@/server/prices";
import { Field, SideToggle, fmt, money, num, toneOf } from "./shared";

interface Pos {
  id: number;
  coin: string;
  side: "LONG" | "SHORT";
  qty: number;
  entry: number;
  lev: number;
  margin: number;
  feeOpen: number;
  sl: number | null;
  tp: number | null;
  t: number;
  /** kunci harga (simbol, alamat kontrak, atau cg:id); akun lama memakai `coin` */
  key?: string;
  label?: string;
  venue?: Market["venue"];
  perp?: boolean;
  slipOpenBps?: number;
}
interface Closed {
  id: number;
  coin: string;
  side: "LONG" | "SHORT";
  entry: number;
  exit: number;
  pnl: number;
  reason: string;
  t: number;
  tClose: number;
}
interface Acct {
  start: number;
  cash: number;
  positions: Pos[];
  history: Closed[];
}
const FEE = 0.0005;
const DEFAULT: Acct = { start: 10000, cash: 10000, positions: [], history: [] };

const unreal = (p: Pos, price: number) => (p.side === "LONG" ? 1 : -1) * (price - p.entry) * p.qty;
const pkey = (p: Pos) => p.key ?? p.coin;
const VENUE: Record<Market["venue"], string> = { "cex-perp": "perp", "cex-spot": "spot", dex: "DEX", aggregator: "agregat" };
const mkt = (q: Quote | null | undefined, p?: Pos): Market =>
  q ? { venue: q.venue, perp: q.perp, liquidityUsd: q.liquidityUsd, volumeUsd: q.volumeUsd } : { venue: p?.venue ?? "cex-perp", perp: p?.perp ?? true, liquidityUsd: null, volumeUsd: null };
/** Harga eksekusi sisi lawan: membeli lebih mahal, menjual lebih murah sebesar slippage. */
const slipped = (px: number, buy: boolean, bps: number) => px * (1 + (buy ? 1 : -1) * (bps / 10_000));

function QuoteInfo({ q, loading, side }: { q: Quote | null | undefined; loading: boolean; side: "LONG" | "SHORT" }) {
  if (!q) return <p className="border-t border-line/70 px-4 py-2.5 text-[12px] text-fg-dim">{loading ? "Mencari harga…" : "Tidak ditemukan di bursa, CoinGecko, maupun DEX. Coba simbol lain, tempel alamat kontrak token, atau gunakan cg:<id>."}</p>;
  const warn: string[] = [];
  if (!q.perp) warn.push(`Tidak ada pasar perpetual: hanya LONG, leverage 1×${side === "SHORT" ? " (SHORT akan ditolak)" : ""}.`);
  if (q.venue === "dex") warn.push(`Dipilih otomatis dari pool berlikuiditas terbesar${q.address ? ` (kontrak ${q.address.slice(0, 6)}…${q.address.slice(-4)})` : ""}. Beberapa token memakai simbol yang sama: pastikan kontraknya benar, atau tempel alamat kontrak.`);
  if (q.venue === "dex" && (q.liquidityUsd ?? 0) < 50_000) warn.push("Likuiditas rendah: slippage besar dan risiko rug pull.");
  if (q.freshness === "delayed") warn.push("Harga agregator tertunda beberapa menit; SL/TP bisa meleset.");
  return (
    <div className="border-t border-line/70 px-4 py-2.5 text-[12px]">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <b className="text-[13px]">{q.symbol}</b>
        <span className="font-mono">{fmt(q.price, 8)}</span>
        <span className="chip text-fg-dim">{VENUE[q.venue]}</span>
        <span className="text-fg-dim">{q.sources.join(" + ")}{q.detail ? ` · ${q.detail}` : ""}</span>
        <span className={q.freshness === "realtime" ? "text-up" : "text-tick"}>{q.freshness === "realtime" ? "real-time (poll 8 dtk)" : "tertunda"}</span>
        {q.liquidityUsd != null && <span className="text-fg-dim">likuiditas ${fmt(q.liquidityUsd, 0)}</span>}
        {q.volumeUsd != null && <span className="text-fg-dim">vol 24j ${fmt(q.volumeUsd, 0)}</span>}
      </p>
      {warn.map((w) => <p key={w} className="mt-1 text-tick">{w}</p>)}
    </div>
  );
}

/** Paper trading: akun simulasi $10.000. Tidak ada koneksi ke bursa dan tidak ada order sungguhan. */
export function Paper({ init }: { init: { coin?: string; side?: string; sl?: string; tp?: string } }) {
  const [acct, setAcct] = useLocal<Acct>("aqta:paper:v1", DEFAULT);
  const [f, setF] = useState({ coin: init.coin ?? "BTC", side: (init.side === "SHORT" ? "SHORT" : "LONG") as "LONG" | "SHORT", margin: "500", lev: "5", sl: init.sl ?? "", tp: init.tp ?? "" });
  const [msg, setMsg] = useState<string | null>(null);

  const formKey = parseKey(f.coin)?.key ?? "";
  const coins = useMemo(() => [...new Set([formKey, ...acct.positions.map(pkey)].filter(Boolean))].sort().join(","), [formKey, acct.positions]);
  const { data, error } = useApi<{ prices: Record<string, number | null>; quotes: Record<string, Quote | null>; source: string; at: number }>(coins ? `/api/analyst/prices?coins=${encodeURIComponent(coins)}` : null, 8_000);
  const prices = data?.prices ?? {};
  const quotes = data?.quotes ?? {};
  const fq = formKey ? quotes[formKey] : undefined;

  // Tutup otomatis saat SL/TP/likuidasi tersentuh (berdasarkan harga yang di-poll; bukan tick demi tick)
  const lastAt = useRef(0);
  useEffect(() => {
    if (!data || data.at === lastAt.current) return;
    lastAt.current = data.at;
    setAcct((a) => {
      let cash = a.cash;
      const keep: Pos[] = [];
      const done: Closed[] = [];
      for (const p of a.positions) {
        const q = data.quotes?.[pkey(p)];
        const px = q?.price ?? data.prices[pkey(p)];
        if (px == null) {
          keep.push(p);
          continue;
        }
        const up = unreal(p, px);
        let reason: string | null = null;
        let exit = px;
        const bps = execCost(mkt(q, p), p.qty * px).bps;
        if (up <= -p.margin * 0.95) reason = "Likuidasi (simulasi)";
        else if (p.sl != null && (p.side === "LONG" ? px <= p.sl : px >= p.sl)) { reason = "Stop loss"; exit = slipped(p.sl, p.side === "SHORT", bps); }
        else if (p.tp != null && (p.side === "LONG" ? px >= p.tp : px <= p.tp)) { reason = "Take profit"; exit = p.tp; }
        if (!reason) {
          keep.push(p);
          continue;
        }
        const gross = reason.startsWith("Likuidasi") ? -p.margin : (p.side === "LONG" ? 1 : -1) * (exit - p.entry) * p.qty;
        const feeClose = p.qty * exit * FEE;
        cash += Math.max(0, p.margin + gross - feeClose);
        done.push({ id: p.id, coin: p.label ?? p.coin, side: p.side, entry: p.entry, exit, pnl: gross - feeClose - p.feeOpen, reason, t: p.t, tClose: Date.now() });
      }
      if (!done.length) return a;
      return { ...a, cash, positions: keep, history: [...done, ...a.history].slice(0, 200) };
    });
  }, [data, setAcct]);

  const open = () => {
    const pk = parseKey(f.coin);
    if (!pk) return setMsg("Isi simbol koin, alamat kontrak token, atau cg:<id CoinGecko>.");
    const q = quotes[pk.key];
    const margin = num(f.margin);
    if (!q) return setMsg("Harga tidak ditemukan di bursa, CoinGecko, maupun DEX. Coba simbol lain, tempel alamat kontrak token, atau pakai cg:<id>.");
    const m = mkt(q);
    if (f.side === "SHORT" && !canShort(m)) return setMsg("SHORT tidak tersedia: koin ini tidak punya pasar perpetual di bursa yang dipantau (hanya spot/DEX), jadi tidak realistis di-short.");
    const lev = Math.min(Math.max(num(f.lev), 1), maxLeverage(m));
    if (margin <= 0) return setMsg("Margin harus lebih dari 0.");
    const notional = margin * lev;
    const ex = execCost(m, notional);
    if (ex.refuse) return setMsg(ex.refuse);
    const px = q.price;
    const entry = slipped(px, f.side === "LONG", ex.bps);
    const feeOpen = notional * FEE;
    if (margin + feeOpen > acct.cash) return setMsg("Saldo simulasi tidak cukup.");
    const sl = num(f.sl) || null;
    const tp = num(f.tp) || null;
    if (sl != null && (f.side === "LONG" ? sl >= px : sl <= px)) return setMsg("SL harus di sisi yang benar dari harga pasar.");
    if (tp != null && (f.side === "LONG" ? tp <= px : tp >= px)) return setMsg("TP harus di sisi yang benar dari harga pasar.");
    setAcct((a) => ({ ...a, cash: a.cash - margin - feeOpen, positions: [{ id: Date.now(), coin: q.symbol, key: pk.key, label: q.symbol, side: f.side, qty: notional / entry, entry, lev, margin, feeOpen, sl, tp, t: Date.now(), venue: q.venue, perp: q.perp, slipOpenBps: ex.bps }, ...a.positions] }));
    setMsg(`Posisi ${f.side} ${q.symbol} dibuka di ${fmt(entry, 8)} (harga pasar ${fmt(px, 8)} + slippage ${ex.bps.toFixed(1)} bps, simulasi).`);
  };

  const closeNow = (p: Pos) => {
    const q = quotes[pkey(p)];
    const mark = q?.price ?? prices[pkey(p)];
    if (mark == null) return setMsg("Harga belum tersedia.");
    const px = slipped(mark, p.side === "SHORT", execCost(mkt(q, p), p.qty * mark).bps);
    const gross = (p.side === "LONG" ? 1 : -1) * (px - p.entry) * p.qty;
    const feeClose = p.qty * px * FEE;
    setAcct((a) => ({
      ...a,
      cash: a.cash + Math.max(0, p.margin + gross - feeClose),
      positions: a.positions.filter((x) => x.id !== p.id),
      history: [{ id: p.id, coin: p.label ?? p.coin, side: p.side, entry: p.entry, exit: px, pnl: gross - feeClose - p.feeOpen, reason: "Ditutup manual", t: p.t, tClose: Date.now() }, ...a.history].slice(0, 200),
    }));
  };

  const equity = acct.cash + acct.positions.reduce((s, p) => s + p.margin + (prices[pkey(p)] != null ? unreal(p, prices[pkey(p)]!) : 0), 0);
  const realized = acct.history.reduce((s, h) => s + h.pnl, 0);
  const wins = acct.history.filter((h) => h.pnl > 0).length;

  const posCols: Column<Pos>[] = [
    { key: "coin", label: "Koin", value: (r) => r.coin, render: (r) => <span className="font-semibold">{r.label ?? r.coin} <span className={r.side === "LONG" ? "text-up" : "text-down"}>{r.side} {r.lev}x</span>{r.venue && <span className="chip ml-2 text-fg-dim">{VENUE[r.venue]}</span>}</span> },
    { key: "en", label: "Entry", align: "right", value: (r) => r.entry, render: (r) => <span className="font-mono">{fmt(r.entry, 6)}</span> },
    { key: "now", label: "Kini", align: "right", value: (r) => prices[pkey(r)] ?? null, render: (r) => <span className="font-mono">{prices[pkey(r)] != null ? fmt(prices[pkey(r)]!, 8) : "–"}</span> },
    { key: "pnl", label: "PnL", align: "right", value: (r) => (prices[pkey(r)] != null ? unreal(r, prices[pkey(r)]!) : null), render: (r) => { const v = prices[pkey(r)] != null ? unreal(r, prices[pkey(r)]!) : 0; return <span className={`font-mono ${toneOf(v)}`}>{money(v)}</span>; } },
    { key: "sltp", label: "SL / TP", align: "right", value: (r) => r.sl, render: (r) => <span className="font-mono text-[12px] text-fg-dim">{r.sl ? fmt(r.sl, 4) : "–"} / {r.tp ? fmt(r.tp, 4) : "–"}</span>, hideMobile: true },
    { key: "x", label: "", value: () => null, render: (r) => <button type="button" className="btn h-7" onClick={(e) => { e.stopPropagation(); closeNow(r); }}>Tutup</button> },
  ];
  const histCols: Column<Closed>[] = [
    { key: "t", label: "Ditutup", value: (r) => r.tClose, render: (r) => <span className="text-fg-dim">{new Date(r.tClose).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" })}</span> },
    { key: "coin", label: "Koin", value: (r) => r.coin, render: (r) => <span className="font-semibold">{r.coin} <span className={r.side === "LONG" ? "text-up" : "text-down"}>{r.side}</span></span> },
    { key: "en", label: "Entry → Exit", align: "right", value: (r) => r.entry, render: (r) => <span className="font-mono text-[12px]">{fmt(r.entry, 4)} → {fmt(r.exit, 4)}</span>, hideMobile: true },
    { key: "pnl", label: "PnL", align: "right", value: (r) => r.pnl, render: (r) => <span className={`font-mono ${toneOf(r.pnl)}`}>{money(r.pnl)}</span> },
    { key: "why", label: "Alasan", value: (r) => r.reason, render: (r) => <span className="text-[12px] text-fg-dim">{r.reason}</span>, hideMobile: true },
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Ekuitas simulasi" value={money(equity)} accent={toneOf(equity - acct.start)} sub={`modal awal ${money(acct.start)}`} />
        <Kpi label="Saldo tersedia" value={money(acct.cash)} />
        <Kpi label="PnL terealisasi" value={money(realized)} accent={toneOf(realized)} />
        <Kpi label="Win rate" value={acct.history.length ? `${((wins / acct.history.length) * 100).toFixed(0)}%` : "–"} sub={`${acct.history.length} trade selesai`} />
      </div>
      <Panel title="Buka posisi simulasi" meta={data ? `harga: ${data.source}` : error ?? ""}>
        <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4 lg:grid-cols-7">
          <Field label="Koin / alamat kontrak" value={f.coin} onChange={(v) => setF({ ...f, coin: v })} placeholder="BTC, PEPE, 0x…, cg:id" text />
          <div className="col-span-2 sm:col-span-1">
            <p className="mb-1 text-[11.5px] text-fg-dim">Arah</p>
            <SideToggle side={f.side} onChange={(s) => setF({ ...f, side: s })} />
          </div>
          <Field label="Margin (USDT)" value={f.margin} onChange={(v) => setF({ ...f, margin: v })} />
          <Field label="Leverage" value={f.lev} onChange={(v) => setF({ ...f, lev: v })} suffix="x" />
          <Field label="Stop loss" value={f.sl} onChange={(v) => setF({ ...f, sl: v })} placeholder="opsional" />
          <Field label="Take profit" value={f.tp} onChange={(v) => setF({ ...f, tp: v })} placeholder="opsional" />
          <div className="flex items-end">
            <button type="button" className="btn btn-primary h-9 w-full" onClick={open}>Buka</button>
          </div>
        </div>
        {formKey && <QuoteInfo q={fq} loading={!data && !error} side={f.side} />}
        {msg && <p className="border-t border-line/70 px-4 py-2 text-[12px] text-tick">{msg}</p>}
        <p className="border-t border-line/70 px-4 py-2.5 text-[11px] leading-relaxed text-fg-dim">
          Murni simulasi: dana virtual, harga pasar nyata, fee 0,05% per sisi, ditambah slippage (CEX: asumsi dasar + partisipasi volume; DEX: dampak harga pool dari likuiditas). Koin tanpa pasar perpetual hanya bisa LONG tanpa leverage. Tidak ada koneksi ke bursa, tidak ada API key, dan tidak ada order sungguhan. SL/TP dicek tiap 8 detik saat halaman ini terbuka, jadi bisa meleset dari pergerakan cepat.
        </p>
      </Panel>
      <Panel title="Posisi terbuka">
        {coins === "" && <Notice>Masukkan koin untuk memuat harga.</Notice>}
        <DataTable rows={acct.positions} columns={posCols} rowKey={(r) => String(r.id)} empty="Tidak ada posisi terbuka." />
      </Panel>
      <Panel title="Riwayat" meta={<button type="button" className="text-fg-faint hover:text-down" onClick={() => { if (confirm("Reset akun simulasi ke $10.000?")) setAcct(DEFAULT); }}>reset akun</button>}>
        <DataTable rows={acct.history} columns={histCols} rowKey={(r) => String(r.id)} initialSort={{ key: "t", dir: -1 }} empty="Belum ada trade selesai." />
      </Panel>
    </div>
  );
}
