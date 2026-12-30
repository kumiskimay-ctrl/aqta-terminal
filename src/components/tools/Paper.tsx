"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { DataTable, Kpi, Notice, Panel, useApi, type Column } from "@/components/ui";
import { useLocal } from "@/lib/useLocal";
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
}
interface Closed {
  id: number;
  coin: string;
  side: "LONG" | "SHORT";
  entry: number;
  exit: number;
  pnl: number;
  /** Margin dan leverage saat posisi dibuka; kosong pada riwayat lama sebelum fitur ROE ada. */
  margin?: number;
  lev?: number;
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

const MAX_HISTORY = 5000;
/** Untung/rugi sebagai persen dari margin (ROE). */
const roe = (pnl: number, margin: number) => (margin > 0 ? (pnl / margin) * 100 : null);
const pct = (v: number | null) => (v == null ? "–" : `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(2)}%`);

const unreal = (p: Pos, price: number) => (p.side === "LONG" ? 1 : -1) * (price - p.entry) * p.qty;

/** Paper trading: akun simulasi $10.000. Tidak ada koneksi ke bursa dan tidak ada order sungguhan. */
export function Paper({ init }: { init: { coin?: string; side?: string; sl?: string; tp?: string } }) {
  const [acct, setAcct] = useLocal<Acct>("aqta:paper:v1", DEFAULT);
  const [f, setF] = useState({ coin: init.coin ?? "BTC", side: (init.side === "SHORT" ? "SHORT" : "LONG") as "LONG" | "SHORT", margin: "500", lev: "5", sl: init.sl ?? "", tp: init.tp ?? "" });
  const [msg, setMsg] = useState<string | null>(null);

  const coins = useMemo(() => [...new Set([f.coin.trim().toUpperCase().replace(/USDT$/, ""), ...acct.positions.map((p) => p.coin)].filter(Boolean))].sort().join(","), [f.coin, acct.positions]);
  const { data, error } = useApi<{ prices: Record<string, number | null>; source: string; at: number }>(coins ? `/api/analyst/prices?coins=${coins}` : null, 8_000);
  const prices = data?.prices ?? {};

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
        const px = data.prices[p.coin];
        if (px == null) {
          keep.push(p);
          continue;
        }
        const up = unreal(p, px);
        let reason: string | null = null;
        let exit = px;
        if (up <= -p.margin * 0.95) reason = "Likuidasi (simulasi)";
        else if (p.sl != null && (p.side === "LONG" ? px <= p.sl : px >= p.sl)) { reason = "Stop loss"; exit = p.sl; }
        else if (p.tp != null && (p.side === "LONG" ? px >= p.tp : px <= p.tp)) { reason = "Take profit"; exit = p.tp; }
        if (!reason) {
          keep.push(p);
          continue;
        }
        const gross = reason.startsWith("Likuidasi") ? -p.margin : (p.side === "LONG" ? 1 : -1) * (exit - p.entry) * p.qty;
        const feeClose = p.qty * exit * FEE;
        cash += Math.max(0, p.margin + gross - feeClose);
        done.push({ id: p.id, coin: p.coin, side: p.side, entry: p.entry, exit, pnl: gross - feeClose - p.feeOpen, margin: p.margin, lev: p.lev, reason, t: p.t, tClose: Date.now() });
      }
      if (!done.length) return a;
      return { ...a, cash, positions: keep, history: [...done, ...a.history].slice(0, MAX_HISTORY) };
    });
  }, [data, setAcct]);

  const open = async () => {
    const coin = f.coin.trim().toUpperCase().replace(/USDT$/, "");
    if (!/^[A-Z0-9]{1,15}$/.test(coin)) return setMsg("Tulis kode koin, misalnya BTC atau SOL.");
    let px = prices[coin];
    if (px == null) {
      // Harga belum sempat termuat (baru mengganti koin): ambil langsung sekali.
      try {
        const r = await fetch(`/api/analyst/prices?coins=${coin}`, { cache: "no-store" });
        const j = (await r.json()) as { prices?: Record<string, number | null> };
        px = j.prices?.[coin] ?? null;
      } catch { px = null; }
    }
    const margin = num(f.margin);
    const lev = Math.min(Math.max(num(f.lev), 1), 50);
    if (px == null) return setMsg(`Harga ${coin} belum ditemukan. Periksa kode koinnya (contoh: BTC, ETH, SOL) lalu coba lagi.`);
    if (margin <= 0) return setMsg("Margin harus lebih dari 0.");
    const notional = margin * lev;
    const feeOpen = notional * FEE;
    if (margin + feeOpen > acct.cash) return setMsg("Saldo simulasi tidak cukup.");
    const sl = num(f.sl) || null;
    const tp = num(f.tp) || null;
    if (sl != null && (f.side === "LONG" ? sl >= px : sl <= px)) return setMsg("SL harus di sisi yang benar dari harga masuk.");
    if (tp != null && (f.side === "LONG" ? tp <= px : tp >= px)) return setMsg("TP harus di sisi yang benar dari harga masuk.");
    setAcct((a) => ({ ...a, cash: a.cash - margin - feeOpen, positions: [{ id: Date.now(), coin, side: f.side, qty: notional / px, entry: px, lev, margin, feeOpen, sl, tp, t: Date.now() }, ...a.positions] }));
    setMsg(`Posisi ${f.side} ${coin} dibuka di ${fmt(px, 6)} (simulasi).`);
  };

  const closeNow = (p: Pos) => {
    const px = prices[p.coin];
    if (px == null) return setMsg("Harga belum tersedia.");
    const gross = unreal(p, px);
    const feeClose = p.qty * px * FEE;
    setAcct((a) => ({
      ...a,
      cash: a.cash + Math.max(0, p.margin + gross - feeClose),
      positions: a.positions.filter((x) => x.id !== p.id),
      history: [{ id: p.id, coin: p.coin, side: p.side, entry: p.entry, exit: px, pnl: gross - feeClose - p.feeOpen, margin: p.margin, lev: p.lev, reason: "Ditutup manual", t: p.t, tClose: Date.now() }, ...a.history].slice(0, MAX_HISTORY),
    }));
  };

  const equity = acct.cash + acct.positions.reduce((s, p) => s + p.margin + (prices[p.coin] != null ? unreal(p, prices[p.coin]!) : 0), 0);
  const realized = acct.history.reduce((s, h) => s + h.pnl, 0);
  const wins = acct.history.filter((h) => h.pnl > 0).length;

  const posCols: Column<Pos>[] = [
    { key: "coin", label: "Koin", value: (r) => r.coin, render: (r) => <span className="font-semibold">{r.coin} <span className={r.side === "LONG" ? "text-up" : "text-down"}>{r.side} {r.lev}x</span></span> },
    { key: "en", label: "Entry", align: "right", value: (r) => r.entry, render: (r) => <span className="font-mono">{fmt(r.entry, 6)}</span> },
    { key: "now", label: "Kini", align: "right", value: (r) => prices[r.coin] ?? null, render: (r) => <span className="font-mono">{prices[r.coin] != null ? fmt(prices[r.coin]!, 6) : "–"}</span> },
    { key: "pnl", label: "PnL", align: "right", value: (r) => (prices[r.coin] != null ? unreal(r, prices[r.coin]!) : null), render: (r) => { const v = prices[r.coin] != null ? unreal(r, prices[r.coin]!) : 0; return <span className={`font-mono ${toneOf(v)}`}>{money(v)}</span>; } },
    { key: "roe", label: "% margin", align: "right", value: (r) => (prices[r.coin] != null ? roe(unreal(r, prices[r.coin]!), r.margin) : null), render: (r) => { const v = prices[r.coin] != null ? roe(unreal(r, prices[r.coin]!), r.margin) : null; return <span className={`font-mono ${toneOf(v ?? 0)}`}>{pct(v)}</span>; } },
    { key: "mg", label: "Margin", align: "right", value: (r) => r.margin, render: (r) => <span className="font-mono text-[12px] text-fg-dim">{money(r.margin)}</span>, hideMobile: true },
    { key: "sltp", label: "SL / TP", align: "right", value: (r) => r.sl, render: (r) => <span className="font-mono text-[12px] text-fg-dim">{r.sl ? fmt(r.sl, 4) : "–"} / {r.tp ? fmt(r.tp, 4) : "–"}</span>, hideMobile: true },
    { key: "x", label: "", value: () => null, render: (r) => <button type="button" className="btn h-7" onClick={(e) => { e.stopPropagation(); closeNow(r); }}>Tutup</button> },
  ];
  const histCols: Column<Closed>[] = [
    { key: "t", label: "Ditutup", value: (r) => r.tClose, render: (r) => <span className="text-fg-dim">{new Date(r.tClose).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" })}</span> },
    { key: "coin", label: "Koin", value: (r) => r.coin, render: (r) => <span className="font-semibold">{r.coin} <span className={r.side === "LONG" ? "text-up" : "text-down"}>{r.side}</span></span> },
    { key: "en", label: "Entry → Exit", align: "right", value: (r) => r.entry, render: (r) => <span className="font-mono text-[12px]">{fmt(r.entry, 4)} → {fmt(r.exit, 4)}</span>, hideMobile: true },
    { key: "pnl", label: "PnL", align: "right", value: (r) => r.pnl, render: (r) => <span className={`font-mono ${toneOf(r.pnl)}`}>{money(r.pnl)}</span> },
    { key: "roe", label: "% margin", align: "right", value: (r) => (r.margin ? roe(r.pnl, r.margin) : null), render: (r) => { const v = r.margin ? roe(r.pnl, r.margin) : null; return <span className={`font-mono ${toneOf(v ?? 0)}`}>{pct(v)}</span>; } },
    { key: "why", label: "Alasan", value: (r) => r.reason, render: (r) => <span className="text-[12px] text-fg-dim">{r.reason}</span>, hideMobile: true },
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Ekuitas simulasi" value={money(equity)} accent={toneOf(equity - acct.start)} sub={`${pct(((equity - acct.start) / acct.start) * 100)} dari modal awal ${money(acct.start)}`} />
        <Kpi label="Saldo tersedia" value={money(acct.cash)} />
        <Kpi label="PnL terealisasi" value={money(realized)} accent={toneOf(realized)} sub={`${pct((realized / acct.start) * 100)} dari modal awal`} />
        <Kpi label="Win rate" value={acct.history.length ? `${((wins / acct.history.length) * 100).toFixed(0)}%` : "–"} sub={`${acct.history.length} trade selesai`} />
      </div>
      <Panel title="Buka posisi simulasi" meta={data ? `harga: ${data.source}` : error ?? ""}>
        <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4 lg:grid-cols-7">
          <Field label="Koin" value={f.coin} onChange={(v) => setF({ ...f, coin: v })} />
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
        {msg && <p className="border-t border-line/70 px-4 py-2 text-[12px] text-tick">{msg}</p>}
        <p className="border-t border-line/70 px-4 py-2.5 text-[11px] leading-relaxed text-fg-dim">
          Murni simulasi: dana virtual, harga pasar nyata, fee 0,05% per sisi. Tidak ada koneksi ke bursa, tidak ada API key, dan tidak ada order sungguhan. SL/TP dicek tiap 8 detik saat halaman ini terbuka, jadi bisa meleset dari pergerakan cepat.
        </p>
      </Panel>
      <Panel title="Posisi terbuka">
        {coins === "" && <Notice>Masukkan koin untuk memuat harga.</Notice>}
        <DataTable rows={acct.positions} columns={posCols} rowKey={(r) => String(r.id)} empty="Tidak ada posisi terbuka." />
      </Panel>
      <Panel title="Riwayat" meta={<button type="button" className="text-fg-faint hover:text-down" onClick={() => { if (confirm("Kembalikan saldo ke $10.000 dan tutup semua posisi terbuka? Riwayat trade tetap disimpan.")) setAcct((a) => ({ ...DEFAULT, history: a.history })); }}>reset saldo (riwayat tetap)</button>}>
        <DataTable rows={acct.history} columns={histCols} rowKey={(r) => String(r.id)} initialSort={{ key: "t", dir: -1 }} empty="Belum ada trade selesai." />
      </Panel>
    </div>
  );
}
