"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Kpi, Notice, Panel, Pills, useApi } from "@/components/ui";
import { useLocal } from "@/lib/useLocal";
import { STOCK_ALERTS_KEY, type PriceAlert } from "@/components/tools/Alerts";
import { PushPanel } from "@/components/alerts/PushPanel";
import { Field, Row, fmt, num, toneOf } from "@/components/tools/shared";

const rp = (n: number) => `${n < 0 ? "−" : ""}Rp${Math.abs(Math.round(n)).toLocaleString("id-ID")}`;
const LOT = 100;
const FEE_BUY = 0.0015, FEE_SELL = 0.0025;

/** Fraksi harga BEI: selisih harga terkecil yang boleh dipakai. */
const tick = (p: number) => (p < 200 ? 1 : p < 500 ? 2 : p < 2000 ? 5 : p < 5000 ? 10 : 25);

function Calc() {
  const [f, setF] = useState({ modal: "50000000", risk: "1", entry: "5000", sl: "4800", tp: "5500" });
  const modal = num(f.modal), risk = num(f.risk) / 100, entry = num(f.entry), sl = num(f.sl), tp = num(f.tp);
  const r = useMemo(() => {
    if (!(modal > 0 && entry > 0 && sl > 0 && sl < entry)) return null;
    const perShareRisk = entry - sl;
    const byRisk = Math.floor((modal * risk) / (perShareRisk * LOT));
    const byCash = Math.floor(modal / (entry * LOT * (1 + FEE_BUY)));
    const lots = Math.max(0, Math.min(byRisk, byCash));
    const shares = lots * LOT, cost = shares * entry * (1 + FEE_BUY);
    const lose = shares * sl * (1 - FEE_SELL) - cost;
    const win = tp > entry ? shares * tp * (1 - FEE_SELL) - cost : null;
    const be = (entry * (1 + FEE_BUY)) / (1 - FEE_SELL);
    return { lots, cost, lose, win, rr: win != null ? win / Math.abs(lose) : null, be, capped: byCash < byRisk, pctSl: (sl / entry - 1) * 100, pctTp: tp > entry ? (tp / entry - 1) * 100 : null };
  }, [modal, risk, entry, sl, tp]);
  const set = (k: keyof typeof f) => (v: string) => setF((o) => ({ ...o, [k]: v }));
  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
      <Panel title="Rencana trading" meta="hitungan, bukan rekomendasi">
        <div className="grid grid-cols-2 gap-3 p-4">
          <Field label="Modal" value={f.modal} onChange={set("modal")} suffix="Rp" />
          <Field label="Risiko per trade" value={f.risk} onChange={set("risk")} suffix="%" />
          <Field label="Harga beli" value={f.entry} onChange={set("entry")} suffix="Rp" />
          <Field label="Stop loss" value={f.sl} onChange={set("sl")} suffix="Rp" />
          <Field label="Target jual" value={f.tp} onChange={set("tp")} suffix="Rp" />
          <p className="self-end pb-2 text-[11.5px] text-fg-faint">Fraksi harga di {fmt(entry, 0)}: Rp{tick(entry)}</p>
        </div>
      </Panel>
      <Panel title="Hasil" meta={`fee beli ${FEE_BUY * 100}% · jual ${FEE_SELL * 100}% (perkiraan)`}>
        {!r ? <div className="p-4"><Notice>Isi modal, harga beli, dan stop loss yang lebih rendah dari harga beli.</Notice></div> : (
          <div className="flex flex-col gap-3 p-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Kpi label="Jumlah lot" value={fmt(r.lots, 0)} sub={`${fmt(r.lots * LOT, 0)} lembar`} />
              <Kpi label="Dana terpakai" value={rp(r.cost)} />
              <Kpi label="Rugi di stop loss" value={rp(r.lose)} accent="text-down" sub={`${fmt(r.pctSl, 1)}% dari harga beli`} />
              <Kpi label="Untung di target" value={r.win != null ? rp(r.win) : "–"} accent="text-up" sub={r.pctTp != null ? `+${fmt(r.pctTp, 1)}%` : undefined} />
            </div>
            <div className="rounded-xl bg-canvas/40 px-4 py-2">
              <Row k="Rasio untung : rugi" v={r.rr != null ? `${fmt(r.rr, 2)} : 1` : "–"} cls={r.rr != null && r.rr >= 2 ? "text-up" : r.rr != null && r.rr < 1 ? "text-down" : ""} />
              <Row k="Harga impas setelah fee" v={rp(r.be)} />
            </div>
            {r.capped && <Notice>Jumlah lot dibatasi oleh modal, bukan oleh batas risiko.</Notice>}
            {r.rr != null && r.rr < 1 && <Notice>Target lebih dekat dari stop loss. Untung yang mungkin lebih kecil daripada rugi yang mungkin.</Notice>}
          </div>
        )}
      </Panel>
    </div>
  );
}

interface Pos { id: number; code: string; lots: number; entry: number; t: number }
interface Done { id: number; code: string; lots: number; entry: number; exit: number; pnl: number; t: number; tClose: number }
interface Acct { start: number; cash: number; positions: Pos[]; history: Done[] }
const START = 100_000_000;
const DEFAULT: Acct = { start: START, cash: START, positions: [], history: [] };

function Paper() {
  const [a, setA] = useLocal<Acct>("aqta:paper-saham:v1", DEFAULT);
  const [code, setCode] = useState("BBCA"); const [lots, setLots] = useState("10"); const [msg, setMsg] = useState<string | null>(null);
  const codes = [...new Set([code.toUpperCase(), ...a.positions.map((p) => p.code)])].filter((c) => /^[A-Z]{4}$/.test(c)).join(",");
  const { data, error } = useApi<{ prices: Record<string, number | null>; names: Record<string, string>; at: number }>(codes ? `/api/stocks/prices?codes=${codes}` : null, 30_000);
  const px = data?.prices ?? {};
  const price = px[code.toUpperCase()] ?? null;
  const buy = () => {
    const n = Math.floor(num(lots)), c = code.toUpperCase();
    if (!(n > 0) || price == null) return setMsg("Isi jumlah lot dan tunggu harga muncul.");
    const cost = n * LOT * price * (1 + FEE_BUY);
    if (cost > a.cash) return setMsg("Saldo simulasi tidak cukup.");
    setA((o) => ({ ...o, cash: o.cash - cost, positions: [...o.positions, { id: Date.now(), code: c, lots: n, entry: price, t: Date.now() }] }));
    setMsg(`Beli ${n} lot ${c} di Rp${fmt(price, 0)}.`);
  };
  const sell = (p: Pos) => {
    const cur = px[p.code]; if (cur == null) return setMsg("Harga belum tersedia untuk menjual.");
    const proceeds = p.lots * LOT * cur * (1 - FEE_SELL), cost = p.lots * LOT * p.entry * (1 + FEE_BUY);
    setA((o) => ({ ...o, cash: o.cash + proceeds, positions: o.positions.filter((x) => x.id !== p.id), history: [{ id: p.id, code: p.code, lots: p.lots, entry: p.entry, exit: cur, pnl: proceeds - cost, t: p.t, tClose: Date.now() }, ...o.history].slice(0, 200) }));
  };
  const held = a.positions.reduce((s, p) => s + p.lots * LOT * (px[p.code] ?? p.entry), 0);
  const equity = a.cash + held, pnl = equity - a.start;
  return (
    <div className="flex flex-col gap-3">
      <Notice>Akun simulasi Rp100 juta, tanpa order sungguhan. Harga dari screener IDX, tertunda sekitar 10 menit. Disimpan di browser ini.</Notice>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Kpi label="Nilai akun" value={rp(equity)} />
        <Kpi label="Untung/rugi total" value={rp(pnl)} accent={toneOf(pnl)} sub={`${fmt((pnl / a.start) * 100, 2)}%`} />
        <Kpi label="Saldo tunai" value={rp(a.cash)} />
        <Kpi label="Posisi terbuka" value={String(a.positions.length)} />
      </div>
      <Panel title="Beli saham">
        <div className="flex flex-wrap items-end gap-3 p-4">
          <label className="text-[11.5px] text-fg-dim">Kode<input className="input mt-1 block h-9 w-28 text-center font-mono font-semibold uppercase" value={code} maxLength={4} onChange={(e) => setCode(e.target.value.toUpperCase())} /></label>
          <div className="w-28"><Field label="Jumlah lot" value={lots} onChange={setLots} /></div>
          <p className="pb-2 text-[13px] text-fg-dim">Harga <span className="font-mono font-semibold text-fg">{price != null ? `Rp${fmt(price, 0)}` : error ? "tidak tersedia" : "memuat..."}</span>{price != null && <> · total {rp(Math.floor(num(lots)) * LOT * price * (1 + FEE_BUY))}</>}</p>
          <button className="btn btn-primary" onClick={buy}>Beli</button>
        </div>
        {msg && <p className="px-4 pb-3 text-[12.5px] text-fg-dim" role="status">{msg}</p>}
      </Panel>
      <Panel title="Posisi terbuka">
        {a.positions.length === 0 ? <div className="p-4"><Notice>Belum ada posisi. Beli satu saham di atas untuk mulai berlatih.</Notice></div> : (
          <ul className="divide-y divide-line/40">
            {a.positions.map((p) => { const cur = px[p.code]; const u = cur != null ? (cur * (1 - FEE_SELL) - p.entry * (1 + FEE_BUY)) * p.lots * LOT : null; return (
              <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-[13px]">
                <span className="w-14 font-semibold">{p.code}</span>
                <span className="text-fg-dim">{p.lots} lot · beli Rp{fmt(p.entry, 0)}{cur != null && <> · kini Rp{fmt(cur, 0)}</>}</span>
                <span className={`ml-auto font-mono font-semibold ${u != null ? toneOf(u) : ""}`}>{u != null ? rp(u) : "–"}</span>
                <button className="btn" onClick={() => sell(p)}>Jual</button>
              </li>); })}
          </ul>)}
      </Panel>
      {a.history.length > 0 && (
        <Panel title="Riwayat" meta={`${a.history.length} transaksi`}>
          <ul className="divide-y divide-line/40">{a.history.slice(0, 15).map((h) => <li key={h.id} className="flex flex-wrap items-center gap-x-4 px-4 py-2.5 text-[12.5px]"><span className="w-14 font-semibold">{h.code}</span><span className="text-fg-dim">{h.lots} lot · Rp{fmt(h.entry, 0)} → Rp{fmt(h.exit, 0)}</span><span className={`ml-auto font-mono font-semibold ${toneOf(h.pnl)}`}>{rp(h.pnl)}</span></li>)}</ul>
        </Panel>
      )}
      <button className="btn self-start" onClick={() => { if (window.confirm("Setel ulang akun simulasi ke Rp100 juta? Semua posisi dan riwayat terhapus.")) setA(DEFAULT); }}>Setel ulang akun</button>
    </div>
  );
}

interface Note { id: number; d: string; code: string; side: "Beli" | "Jual"; price: number; lots: number; why: string }
function Journal() {
  const [rows, setRows] = useLocal<Note[]>("aqta:jurnal-saham:v1", []);
  const [f, setF] = useState({ code: "", side: "Beli" as "Beli" | "Jual", price: "", lots: "", why: "" });
  const add = () => {
    if (!/^[A-Za-z]{4}$/.test(f.code) || !(num(f.price) > 0) || !(num(f.lots) > 0)) return;
    setRows((o) => [{ id: Date.now(), d: new Date().toISOString().slice(0, 10), code: f.code.toUpperCase(), side: f.side, price: num(f.price), lots: Math.floor(num(f.lots)), why: f.why.trim() }, ...o].slice(0, 500));
    setF({ code: "", side: f.side, price: "", lots: "", why: "" });
  };
  return (
    <div className="flex flex-col gap-3">
      <Panel title="Catat transaksi" meta="disimpan di browser ini">
        <div className="grid gap-3 p-4 sm:grid-cols-[6rem_7rem_1fr_1fr]">
          <label className="text-[11.5px] text-fg-dim">Kode<input className="input mt-1 block h-9 w-full text-center font-mono font-semibold uppercase" value={f.code} maxLength={4} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} /></label>
          <label className="text-[11.5px] text-fg-dim">Arah<select className="input mt-1 block h-9 w-full" value={f.side} onChange={(e) => setF({ ...f, side: e.target.value as "Beli" | "Jual" })}><option>Beli</option><option>Jual</option></select></label>
          <Field label="Harga" value={f.price} onChange={(v) => setF({ ...f, price: v })} suffix="Rp" />
          <Field label="Lot" value={f.lots} onChange={(v) => setF({ ...f, lots: v })} />
          <label className="text-[11.5px] text-fg-dim sm:col-span-4">Alasan (supaya Anda bisa belajar dari keputusan sendiri)<input className="input mt-1 block h-9 w-full" value={f.why} onChange={(e) => setF({ ...f, why: e.target.value })} /></label>
          <button className="btn btn-primary sm:col-span-4 sm:w-fit" onClick={add}>Simpan catatan</button>
        </div>
      </Panel>
      <Panel title="Catatan" meta={`${rows.length} transaksi`}>
        {rows.length === 0 ? <div className="p-4"><Notice>Belum ada catatan. Mencatat alasan tiap transaksi adalah cara tercepat memperbaiki keputusan.</Notice></div> : (
          <ul className="divide-y divide-line/40">{rows.map((n) => <li key={n.id} className="flex flex-wrap items-start gap-x-4 gap-y-1 px-4 py-3 text-[13px]"><span className="text-[12px] text-fg-faint">{n.d}</span><span className="w-12 font-semibold">{n.code}</span><span className={n.side === "Beli" ? "text-up" : "text-down"}>{n.side}</span><span className="text-fg-dim">{n.lots} lot di Rp{fmt(n.price, 0)}</span>{n.why && <span className="basis-full text-[12.5px] text-fg-dim">{n.why}</span>}<button className="btn ml-auto" aria-label={`Hapus catatan ${n.code}`} onClick={() => setRows((o) => o.filter((x) => x.id !== n.id))}>Hapus</button></li>)}</ul>)}
      </Panel>
    </div>
  );
}

function StockAlerts() {
  const [alerts, setAlerts] = useLocal<PriceAlert[]>(STOCK_ALERTS_KEY, []);
  const [f, setF] = useState({ code: "", dir: "above" as "above" | "below", price: "" });
  const codes = [...new Set(alerts.filter((a) => !a.hit).map((a) => a.coin))].join(",");
  const { data } = useApi<{ prices: Record<string, number | null> }>(codes ? `/api/stocks/prices?codes=${codes}` : null, 60_000);
  const add = async () => {
    const p = num(f.price), c = f.code.trim().toUpperCase();
    if (!/^[A-Z]{4}$/.test(c) || !(p > 0)) return;
    if (typeof Notification !== "undefined" && Notification.permission === "default") await Notification.requestPermission();
    setAlerts((a) => [{ id: Date.now(), coin: c, dir: f.dir, price: p, created: Date.now() }, ...a].slice(0, 30));
    setF({ ...f, price: "" });
  };
  return (
    <div className="flex flex-col gap-3">
      <Panel title="Buat alert harga saham" meta="harga tertunda ±10 menit">
        <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
          <label className="text-[11.5px] text-fg-dim">Kode<input className="input mt-1 block h-9 w-full text-center font-mono font-semibold uppercase" value={f.code} maxLength={4} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} /></label>
          <label className="text-[11.5px] text-fg-dim">Kondisi<select className="input mt-1 block h-9 w-full" value={f.dir} onChange={(e) => setF({ ...f, dir: e.target.value as "above" | "below" })}><option value="above">Naik ke ≥</option><option value="below">Turun ke ≤</option></select></label>
          <Field label="Harga target" value={f.price} onChange={(v) => setF({ ...f, price: v })} suffix="Rp" />
          <div className="flex items-end"><button type="button" className="btn btn-primary h-9 w-full" onClick={add}>Buat alert</button></div>
        </div>
        <p className="border-t border-line/40 px-4 py-2.5 text-[11.5px] leading-relaxed text-fg-dim">Alert dipantau selama terminal terbuka. Nyalakan notifikasi latar belakang di bawah supaya tetap masuk saat browser tertutup. Alert hanya dikirim sekali, lalu selesai.</p>
      </Panel>
      <Panel title="Daftar alert">
        {alerts.length === 0 ? <div className="p-4"><Notice>Belum ada alert saham.</Notice></div> : (
          <ul className="divide-y divide-line/40">{alerts.map((a) => <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-[13px]"><span className="w-14 font-semibold">{a.coin}</span><span className="text-fg-dim">{a.dir === "above" ? "naik ke ≥" : "turun ke ≤"} Rp{fmt(a.price, 0)}</span>{data?.prices[a.coin] != null && <span className="text-fg-faint">kini Rp{fmt(data.prices[a.coin]!, 0)}</span>}<span className={`ml-auto ${a.hit ? "text-tick" : "text-fg-faint"}`}>{a.hit ? `tercapai ${new Date(a.hit).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" })}` : "aktif"}</span><button className="btn" aria-label={`Hapus alert ${a.coin}`} onClick={() => setAlerts((o) => o.filter((x) => x.id !== a.id))}>Hapus</button></li>)}</ul>)}
      </Panel>
      <PushPanel />
    </div>
  );
}

const TABS: [string, string][] = [["calc", "Kalkulator & Risiko"], ["paper", "Paper Trading"], ["jurnal", "Jurnal"], ["alert", "Alert Harga"], ["backtest", "Backtest"]];

/** Meja Trading saham: hitung ukuran posisi, berlatih tanpa uang nyata, dan catat keputusan. Tanpa order sungguhan. */
export function TradingDesk() {
  const [t, setT] = useState("calc");
  return (
    <div className="flex flex-col gap-3">
      <Pills options={TABS} value={t} onChange={setT} />
      {t === "calc" && <Calc />}
      {t === "paper" && <Paper />}
      {t === "jurnal" && <Journal />}
      {t === "alert" && <StockAlerts />}
      {t === "backtest" && (
        <Panel title="Backtest sinyal saham">
          <div className="flex flex-col items-start gap-3 p-4 text-[13px] text-fg-dim">
            <p>Pengujian strategi pada riwayat harga saham ada di Win Rate Lab: win rate asli dari setup teknikal, dipisah antara data latih dan data uji, tanpa janji hasil.</p>
            <Link href="/stocks?tab=winrate" className="btn btn-primary">Buka Win Rate Lab</Link>
          </div>
        </Panel>
      )}
    </div>
  );
}
