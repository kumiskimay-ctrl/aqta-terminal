"use client";

import { sampleSub } from "@/lib/btSample";
import { publicSource } from "@/lib/sourceLabel";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DataTable, Kpi, Notice, Panel, useApi, type Column } from "@/components/ui";
import { stopFillPrice } from "@/lib/stopFill";
import { useLocal } from "@/lib/useLocal";
import { DEFAULT_ACCT, MAX_HISTORY, cleanAcct, historyStats, liqPrice, mergeAcct, nextRev, px, tidyPrice, withSlTp, type Acct, type Closed, type Pos } from "@/lib/paper";
import { Field, SideToggle, money, num, toneOf } from "./shared";

const FEE = 0.0005;
/** Untung/rugi sebagai persen dari margin (ROE). */
const roe = (pnl: number, margin: number) => (margin > 0 ? (pnl / margin) * 100 : null);
const pct = (v: number | null) => (v == null ? "–" : `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(2)}%`);
const dir = (p: Pos) => (p.side === "LONG" ? 1 : -1);
const unreal = (p: Pos, price: number) => dir(p) * (price - p.entry) * p.qty;
/** Untung/rugi bersih bila posisi ditutup di harga tertentu (sudah termasuk fee buka dan tutup). */
const pnlAt = (p: Pos, price: number) => unreal(p, price) - p.qty * price * FEE - p.feeOpen;

const sameAcct = (a: Acct, b: Acct) => (a.rev ?? 0) === (b.rev ?? 0) && a.cash === b.cash && a.history.length === b.history.length && a.positions.length === b.positions.length && a.positions.every((p, i) => p.sl === b.positions[i]?.sl && p.tp === b.positions[i]?.tp);

function downloadCsv(rows: Closed[]) {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const iso = (t: number) => new Date(t).toISOString();
  const lines = [["dibuka", "ditutup", "koin", "arah", "leverage", "margin_usdt", "entry", "exit", "pnl_usdt", "pnl_persen_margin", "alasan"].join(",")];
  for (const h of [...rows].sort((a, b) => a.tClose - b.tClose)) {
    const r = h.margin ? roe(h.pnl, h.margin) : null;
    lines.push([iso(h.t), iso(h.tClose), h.coin, h.side, h.lev ?? "", h.margin ?? "", h.entry, h.exit, h.pnl.toFixed(4), r == null ? "" : r.toFixed(2), h.reason].map(esc).join(","));
  }
  const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `riwayat-paper-trading-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

type Sync = "cek" | "akun" | "lokal";

/** Paper trading: akun simulasi $10.000. Tidak ada koneksi ke bursa dan tidak ada order sungguhan. Akun tersimpan di akun pengguna (bila penyimpanan tersedia) dan riwayatnya tidak pernah dihapus. */
export function Paper({ init }: { init: { coin?: string; side?: string; sl?: string; tp?: string } }) {
  const [acct, setRaw] = useLocal<Acct>("aqta:paper:v1", DEFAULT_ACCT);
  /** Semua perubahan lewat sini agar rev (waktu ubah) tercatat; pembaruan tanpa perubahan tidak menaikkan rev. */
  const setAcct = useCallback((fn: (a: Acct) => Acct) => setRaw((a) => { const n = fn(a); return n === a ? a : { ...n, rev: nextRev(a.rev) }; }), [setRaw]);

  const [f, setF] = useState({ coin: init.coin ?? "BTC", side: (init.side === "SHORT" ? "SHORT" : "LONG") as "LONG" | "SHORT", margin: "500", lev: "5", sl: tidyPrice(init.sl), tp: tidyPrice(init.tp) });
  const [msg, setMsg] = useState<string | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [ed, setEd] = useState({ sl: "", tp: "", add: "", cut: "" });
  const [edMsg, setEdMsg] = useState<{ t: string; bad: boolean } | null>(null);
  const [sync, setSync] = useState<Sync>("cek");
  const pulled = useRef(false);
  const acctRef = useRef(acct);
  acctRef.current = acct;

  // Sinkron dengan akun pengguna: ambil saat dibuka, lalu tiap tab dibuka kembali dan tiap menit; gabungkan (riwayat selalu digabung, tidak ditimpa), lalu simpan tiap ada perubahan.
  useEffect(() => {
    let off = false;
    const pull = async () => {
      try {
        const r = await fetch("/api/me/paper", { cache: "no-store" });
        if (!r.ok) throw new Error("x");
        const j = (await r.json()) as { acct: unknown; store: string };
        if (off) return;
        const server = j.acct ? cleanAcct(j.acct) : null;
        if (server) setRaw((l) => { const m = mergeAcct(l, server); return sameAcct(l, m) ? l : m; });
        pulled.current = true;
        setSync(j.store === "memory" ? "lokal" : "akun");
      } catch {
        if (!off) setSync("lokal");
      }
    };
    void pull();
    const onVisible = () => { if (document.visibilityState === "visible") void pull(); };
    document.addEventListener("visibilitychange", onVisible);
    const id = setInterval(() => { if (!document.hidden) void pull(); }, 60_000);
    return () => { off = true; clearInterval(id); document.removeEventListener("visibilitychange", onVisible); };
  }, [setRaw]);

  const histLen = acct.history.length;
  const posLen = acct.positions.length;
  useEffect(() => {
    if (sync !== "akun" || !pulled.current) return;
    const a = acctRef.current;
    if (!(a.history.length || a.positions.length || (a.rev ?? 0) > 0)) return;
    const t = setTimeout(async () => {
      try {
        const r = await fetch("/api/me/paper", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ acct: acctRef.current }) });
        if (!r.ok) throw new Error("x");
        const m = cleanAcct(((await r.json()) as { acct: unknown }).acct);
        if (m) setRaw((l) => { const g = mergeAcct(l, m); return sameAcct(l, g) ? l : g; });
      } catch {
        setSync("lokal");
      }
    }, 1200);
    return () => clearTimeout(t);
  }, [acct.rev, histLen, posLen, sync, setRaw]);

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
        const price = data.prices[p.coin];
        if (price == null) {
          keep.push(p);
          continue;
        }
        const up = unreal(p, price);
        let reason: string | null = null;
        let exit = price;
        if (up <= -p.margin * 0.95) reason = "Likuidasi (simulasi)";
        else if (p.sl != null && (p.side === "LONG" ? price <= p.sl : price >= p.sl)) { reason = "Stop loss"; exit = stopFillPrice(p.side === "LONG" ? 1 : -1, p.sl, price); }
        else if (p.tp != null && (p.side === "LONG" ? price >= p.tp : price <= p.tp)) { reason = "Take profit"; exit = p.tp; }
        if (!reason) {
          keep.push(p);
          continue;
        }
        const gross = reason.startsWith("Likuidasi") ? -p.margin : dir(p) * (exit - p.entry) * p.qty;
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
    let price = prices[coin];
    if (price == null) {
      // Harga belum sempat termuat (baru mengganti koin): ambil langsung sekali.
      try {
        const r = await fetch(`/api/analyst/prices?coins=${coin}`, { cache: "no-store" });
        const j = (await r.json()) as { prices?: Record<string, number | null> };
        price = j.prices?.[coin] ?? null;
      } catch { price = null; }
    }
    const margin = num(f.margin);
    const lev = Math.min(Math.max(num(f.lev), 1), 50);
    if (price == null) return setMsg(`Harga ${coin} belum ditemukan. Periksa kode koinnya (contoh: BTC, ETH, SOL) lalu coba lagi.`);
    if (margin <= 0) return setMsg("Margin harus lebih dari 0.");
    const notional = margin * lev;
    const feeOpen = notional * FEE;
    if (margin + feeOpen > acct.cash) return setMsg("Saldo simulasi tidak cukup.");
    const sl = num(f.sl) || null;
    const tp = num(f.tp) || null;
    if (sl != null && (f.side === "LONG" ? sl >= price : sl <= price)) return setMsg(`Stop loss harus ${f.side === "LONG" ? "di bawah" : "di atas"} harga masuk (${px(price)}).`);
    if (tp != null && (f.side === "LONG" ? tp <= price : tp >= price)) return setMsg(`Take profit harus ${f.side === "LONG" ? "di atas" : "di bawah"} harga masuk (${px(price)}).`);
    setAcct((a) => ({ ...a, cash: a.cash - margin - feeOpen, positions: [{ id: Date.now(), coin, side: f.side, qty: notional / price, entry: price, lev, margin, feeOpen, sl, tp, t: Date.now() }, ...a.positions] }));
    setMsg(`Posisi ${f.side} ${coin} dibuka di ${px(price)} (simulasi).`);
  };

  const closeFull = (p: Pos, price: number, reason: string) => {
    const gross = unreal(p, price);
    const feeClose = p.qty * price * FEE;
    setAcct((a) => ({
      ...a,
      cash: a.cash + Math.max(0, p.margin + gross - feeClose),
      positions: a.positions.filter((x) => x.id !== p.id),
      history: [{ id: p.id, coin: p.coin, side: p.side, entry: p.entry, exit: price, pnl: gross - feeClose - p.feeOpen, margin: p.margin, lev: p.lev, reason, t: p.t, tClose: Date.now() }, ...a.history].slice(0, MAX_HISTORY),
    }));
  };
  const closeNow = (p: Pos) => {
    const price = prices[p.coin];
    if (price == null) return setMsg("Harga belum tersedia.");
    closeFull(p, price, "Ditutup manual");
  };
  const closeAll = () => {
    if (!acct.positions.length) return;
    if (acct.positions.some((p) => prices[p.coin] == null)) return setMsg("Ada posisi yang harganya belum tersedia. Coba lagi sebentar.");
    if (!confirm(`Tutup semua ${acct.positions.length} posisi pada harga kini? Semuanya dicatat di riwayat.`)) return;
    for (const p of acct.positions) closeFull(p, prices[p.coin]!, "Ditutup manual (semua)");
    setSel(null);
  };

  const pick = (p: Pos) => {
    setSel(p.id);
    setEd({ sl: p.sl != null ? tidyPrice(p.sl) : "", tp: p.tp != null ? tidyPrice(p.tp) : "", add: "", cut: "" });
    setEdMsg(null);
  };
  const selPos = acct.positions.find((x) => x.id === sel) ?? null;
  useEffect(() => { if (sel != null && !acct.positions.some((x) => x.id === sel)) setSel(null); }, [acct.positions, sel]);

  const say = (t: string, bad = false) => setEdMsg({ t, bad });

  /** Simpan SL/TP. Kolom kosong berarti dihapus. Dicek terhadap harga kini agar tidak langsung tersentuh. */
  const saveSlTp = (p: Pos, slText = ed.sl, tpText = ed.tp) => {
    const sl = num(slText) || null;
    const tp = num(tpText) || null;
    const ref = prices[p.coin] ?? p.entry;
    if (sl != null && (p.side === "LONG" ? sl >= ref : sl <= ref)) return say(`Stop loss harus ${p.side === "LONG" ? "di bawah" : "di atas"} harga kini (${px(ref)}).`, true);
    if (tp != null && (p.side === "LONG" ? tp <= ref : tp >= ref)) return say(`Take profit harus ${p.side === "LONG" ? "di atas" : "di bawah"} harga kini (${px(ref)}).`, true);
    setAcct((a) => ({ ...a, positions: a.positions.map((x) => (x.id === p.id ? withSlTp(x, sl, tp) : x)) }));
    setEd((e) => ({ ...e, sl: sl != null ? tidyPrice(sl) : "", tp: tp != null ? tidyPrice(tp) : "" }));
    say("Stop loss dan take profit disimpan.");
  };

  /** Geser SL ke titik impas (harga masuk ditambah fee buka dan tutup). Hanya bisa bila harga kini sudah melewati titik itu. */
  const toBreakEven = (p: Pos) => {
    const be = p.entry * (1 + dir(p) * 2 * FEE);
    const ref = prices[p.coin];
    if (ref == null) return say("Harga belum tersedia.", true);
    if (p.side === "LONG" ? be >= ref : be <= ref) return say(`Belum bisa: harga kini (${px(ref)}) belum melewati titik impas (${px(be)}).`, true);
    saveSlTp(p, tidyPrice(be), ed.tp);
    say(`Stop loss digeser ke titik impas ${px(be)}.`);
  };

  /** Tambah margin: ukuran posisi tetap, leverage efektif turun, dan harga likuidasi menjauh. */
  const addMargin = (p: Pos) => {
    const m = num(ed.add);
    if (m <= 0) return say("Isi jumlah margin yang ditambahkan.", true);
    if (m > acct.cash) return say(`Saldo simulasi tidak cukup (tersedia ${money(acct.cash)}).`, true);
    setAcct((a) => ({
      ...a,
      cash: a.cash - m,
      positions: a.positions.map((x) => { if (x.id !== p.id) return x; const margin = x.margin + m; return { ...x, margin, lev: Math.round(((x.qty * x.entry) / margin) * 100) / 100 }; }),
    }));
    setEd((e) => ({ ...e, add: "" }));
    say(`Margin ditambah ${money(m)}. Leverage efektif turun, harga likuidasi menjauh.`);
  };

  /** Kurangi margin: dibatasi agar leverage efektif tidak lewat 50x dan posisi tidak langsung berisiko likuidasi. */
  const cutMargin = (p: Pos) => {
    const m = num(ed.cut);
    if (m <= 0) return say("Isi jumlah margin yang ditarik.", true);
    const next = p.margin - m;
    if (next <= 0) return say("Margin tersisa harus lebih dari 0. Untuk menutup posisi, pakai Tutup.", true);
    if ((p.qty * p.entry) / next > 50) return say("Terlalu banyak: leverage efektif akan melewati 50x.", true);
    const price = prices[p.coin];
    if (price == null) return say("Harga belum tersedia.", true);
    if (unreal(p, price) <= -next * 0.5) return say("Ditolak: dengan margin sekecil itu posisi terlalu dekat ke likuidasi.", true);
    setAcct((a) => ({
      ...a,
      cash: a.cash + m,
      positions: a.positions.map((x) => (x.id === p.id ? { ...x, margin: next, lev: Math.round(((x.qty * x.entry) / next) * 100) / 100 } : x)),
    }));
    setEd((e) => ({ ...e, cut: "" }));
    say(`Margin dikurangi ${money(m)} dan dikembalikan ke saldo.`);
  };

  /** Tutup sebagian posisi pada harga kini: untung/rugi, margin, dan fee dibagi menurut porsi. */
  const closePart = (p: Pos, frac: number) => {
    const price = prices[p.coin];
    if (price == null) return say("Harga belum tersedia.", true);
    const gross = unreal(p, price) * frac;
    const feeClose = p.qty * frac * price * FEE;
    const part: Closed = { id: Date.now(), coin: p.coin, side: p.side, entry: p.entry, exit: price, pnl: gross - feeClose - p.feeOpen * frac, margin: p.margin * frac, lev: p.lev, reason: `Ditutup sebagian (${Math.round(frac * 100)}%)`, t: p.t, tClose: Date.now() };
    setAcct((a) => ({
      ...a,
      cash: a.cash + Math.max(0, p.margin * frac + gross - feeClose),
      positions: a.positions.map((x) => (x.id === p.id ? { ...x, qty: x.qty * (1 - frac), margin: x.margin * (1 - frac), feeOpen: x.feeOpen * (1 - frac) } : x)),
      history: [part, ...a.history].slice(0, MAX_HISTORY),
    }));
    say(`${Math.round(frac * 100)}% posisi ditutup di ${px(price)}.`);
  };

  const equity = acct.cash + acct.positions.reduce((s, p) => s + p.margin + (prices[p.coin] != null ? unreal(p, prices[p.coin]!) : 0), 0);
  const stats = useMemo(() => historyStats(acct.history), [acct.history]);
  const realized = acct.history.reduce((s, h) => s + h.pnl, 0);

  const posCols: Column<Pos>[] = [
    { key: "coin", label: "Koin", value: (r) => r.coin, render: (r) => <span className="font-semibold">{r.coin} <span className={r.side === "LONG" ? "text-up" : "text-down"}>{r.side} {r.lev}x</span></span> },
    { key: "en", label: "Entry", align: "right", value: (r) => r.entry, render: (r) => <span className="font-mono">{px(r.entry)}</span> },
    { key: "now", label: "Kini", align: "right", value: (r) => prices[r.coin] ?? null, render: (r) => <span className="font-mono">{prices[r.coin] != null ? px(prices[r.coin]!) : "–"}</span> },
    { key: "pnl", label: "PnL", align: "right", value: (r) => (prices[r.coin] != null ? unreal(r, prices[r.coin]!) : null), render: (r) => { const v = prices[r.coin] != null ? unreal(r, prices[r.coin]!) : 0; return <span className={`font-mono ${toneOf(v)}`}>{money(v)}</span>; } },
    { key: "roe", label: "% margin", align: "right", value: (r) => (prices[r.coin] != null ? roe(unreal(r, prices[r.coin]!), r.margin) : null), render: (r) => { const v = prices[r.coin] != null ? roe(unreal(r, prices[r.coin]!), r.margin) : null; return <span className={`font-mono ${toneOf(v ?? 0)}`}>{pct(v)}</span>; } },
    { key: "sltp", label: "SL / TP / Likuidasi", align: "right", value: (r) => r.sl, render: (r) => <span className="font-mono text-[12px] text-fg-dim">{r.sl ? px(r.sl) : "–"} / {r.tp ? px(r.tp) : "–"}<span className="block text-[11px] text-fg-faint">likuidasi {px(liqPrice(r))}</span></span>, hideMobile: true },
    { key: "x", label: "", value: () => null, render: (r) => <span className="flex justify-end gap-1.5"><button type="button" className={`btn h-7 ${sel === r.id ? "border-tick/60 text-tick" : ""}`} onClick={(e) => { e.stopPropagation(); if (sel === r.id) setSel(null); else pick(r); }}>Atur</button><button type="button" className="btn h-7" onClick={(e) => { e.stopPropagation(); closeNow(r); }}>Tutup</button></span> },
  ];
  const histCols: Column<Closed>[] = [
    { key: "t", label: "Ditutup", value: (r) => r.tClose, render: (r) => <span className="text-fg-dim">{new Date(r.tClose).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" })}</span> },
    { key: "coin", label: "Koin", value: (r) => r.coin, render: (r) => <span className="font-semibold">{r.coin} <span className={r.side === "LONG" ? "text-up" : "text-down"}>{r.side}{r.lev ? ` ${r.lev}x` : ""}</span></span> },
    { key: "en", label: "Entry → Exit", align: "right", value: (r) => r.entry, render: (r) => <span className="font-mono text-[12px]">{px(r.entry)} → {px(r.exit)}</span>, hideMobile: true },
    { key: "pnl", label: "PnL", align: "right", value: (r) => r.pnl, render: (r) => <span className={`font-mono ${toneOf(r.pnl)}`}>{money(r.pnl)}</span> },
    { key: "roe", label: "% margin", align: "right", value: (r) => (r.margin ? roe(r.pnl, r.margin) : null), render: (r) => { const v = r.margin ? roe(r.pnl, r.margin) : null; return <span className={`font-mono ${toneOf(v ?? 0)}`}>{pct(v)}</span>; } },
    { key: "why", label: "Alasan", value: (r) => r.reason, render: (r) => <span className="text-[12px] text-fg-dim">{r.reason}</span>, hideMobile: true },
  ];

  // Skenario SL/TP untuk posisi yang sedang diatur (dihitung dari isian, bukan dari data pasar).
  const scen = (p: Pos, text: string) => { const v = num(text); if (!v) return null; const pnl = pnlAt(p, v); return { pnl, roe: roe(pnl, p.margin) }; };
  const sSl = selPos ? scen(selPos, ed.sl) : null;
  const sTp = selPos ? scen(selPos, ed.tp) : null;
  const selPrice = selPos ? prices[selPos.coin] ?? null : null;
  const liq = selPos ? liqPrice(selPos) : null;

  const syncText = sync === "akun" ? "tersimpan di akun Anda" : sync === "lokal" ? "tersimpan di browser ini saja" : "memeriksa penyimpanan…";

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Ekuitas simulasi" value={money(equity)} accent={toneOf(equity - acct.start)} sub={`${pct(((equity - acct.start) / acct.start) * 100)} dari modal awal ${money(acct.start)}`} />
        <Kpi label="Saldo tersedia" value={money(acct.cash)} />
        <Kpi label="PnL terealisasi" value={money(realized)} accent={toneOf(realized)} sub={`${pct((realized / acct.start) * 100)} dari modal awal`} />
        <Kpi label="Win rate" value={stats.winRate != null ? `${stats.winRate.toFixed(0)}%` : "–"} sub={sampleSub(stats.n)} />
      </div>
      <Panel title="Buka posisi simulasi" meta={data ? `harga: ${publicSource(data.source)}` : error ?? ""}>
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
      <Panel title="Posisi terbuka" meta={acct.positions.length > 1 ? <button type="button" className="text-fg-dim hover:text-down" onClick={closeAll}>tutup semua</button> : undefined}>
        {coins === "" && <Notice>Masukkan koin untuk memuat harga.</Notice>}
        <DataTable rows={acct.positions} columns={posCols} rowKey={(r) => String(r.id)} empty="Tidak ada posisi terbuka." />
      </Panel>
      {selPos && (
        <Panel title={`Atur posisi ${selPos.coin} ${selPos.side} ${selPos.lev}x`} meta={<button type="button" className="text-fg-dim hover:text-fg" onClick={() => setSel(null)}>tutup</button>}>
          {edMsg && <p role="status" className={`m-3 rounded-xl px-4 py-2.5 text-[13px] ${edMsg.bad ? "bg-down/10 text-down" : "bg-tick/10 text-tick"}`}>{edMsg.t}</p>}
          <div className="grid grid-cols-2 gap-3 px-4 pt-3 pb-1 sm:grid-cols-5">
            {[
              ["Margin", money(selPos.margin)],
              ["Ukuran posisi", money(selPos.qty * selPos.entry)],
              ["Harga kini", selPrice != null ? px(selPrice) : "–"],
              ["Harga likuidasi", liq != null ? px(liq) : "–"],
              ["Jarak ke likuidasi", selPrice != null && liq != null ? `${(Math.abs((selPrice - liq) / selPrice) * 100).toFixed(1)}%` : "–"],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl border border-line/50 bg-raised/30 px-3 py-2"><p className="text-[11px] text-fg-dim">{k}</p><p className="mt-0.5 font-mono text-[14px] font-semibold">{v}</p></div>
            ))}
          </div>
          <div className="grid gap-5 p-4 lg:grid-cols-3">
            <div className="flex flex-col gap-3">
              <p className="text-[12.5px] font-semibold">Stop loss dan take profit</p>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Stop loss" value={ed.sl} onChange={(v) => setEd({ ...ed, sl: v })} placeholder="kosong = hapus" />
                <Field label="Take profit" value={ed.tp} onChange={(v) => setEd({ ...ed, tp: v })} placeholder="kosong = hapus" />
              </div>
              <div className="flex flex-col gap-1 text-[12px] leading-snug">
                {sSl && <p className={toneOf(sSl.pnl)}>Jika stop loss kena: {money(sSl.pnl)} ({pct(sSl.roe)} dari margin)</p>}
                {sTp && <p className={toneOf(sTp.pnl)}>Jika take profit kena: {money(sTp.pnl)} ({pct(sTp.roe)} dari margin)</p>}
                {sSl && sTp && sSl.pnl < 0 && sTp.pnl > 0 && <p className="text-fg-dim">Risk-reward 1 : {(sTp.pnl / -sSl.pnl).toFixed(2)}</p>}
                {!sSl && !sTp && <p className="text-fg-dim">Isi harga untuk melihat untung atau rugi bila tersentuh, sudah termasuk fee.</p>}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className="btn btn-primary h-9" onClick={() => saveSlTp(selPos)}>Simpan SL/TP</button>
                <button type="button" className="btn h-9" onClick={() => toBreakEven(selPos)} title="Geser stop loss ke harga masuk ditambah fee">SL ke titik impas</button>
              </div>
            </div>
            <div className="flex flex-col gap-3">
              <p className="text-[12.5px] font-semibold">Margin</p>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Tambah (USDT)" value={ed.add} onChange={(v) => setEd({ ...ed, add: v })} placeholder={`maks ${money(acct.cash)}`} />
                <Field label="Kurangi (USDT)" value={ed.cut} onChange={(v) => setEd({ ...ed, cut: v })} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className="btn h-9" onClick={() => addMargin(selPos)}>Tambah margin</button>
                <button type="button" className="btn h-9" onClick={() => cutMargin(selPos)}>Kurangi margin</button>
              </div>
              <p className="text-[11.5px] leading-snug text-fg-dim">Ukuran posisi tetap. Menambah margin menurunkan leverage efektif dan menjauhkan harga likuidasi. Mengurangi margin dibatasi sampai leverage 50x dan tidak boleh membuat posisi terlalu dekat ke likuidasi.</p>
            </div>
            <div className="flex flex-col gap-3">
              <p className="text-[12.5px] font-semibold">Tutup sebagian</p>
              <div className="grid grid-cols-3 gap-2">
                {[0.25, 0.5, 0.75].map((fr) => <button key={fr} type="button" className="btn h-9" onClick={() => closePart(selPos, fr)}>{fr * 100}%</button>)}
              </div>
              <p className="text-[11.5px] leading-snug text-fg-dim">Menutup porsi itu pada harga kini. Untung atau rugi, margin, dan fee ikut dibagi menurut porsi, lalu dicatat di riwayat.</p>
            </div>
          </div>
        </Panel>
      )}
      <Panel title="Riwayat" meta={<span className="flex items-center gap-3"><span className="text-fg-faint">{syncText}</span>{acct.history.length > 0 && <button type="button" className="text-fg-dim hover:text-fg" onClick={() => downloadCsv(acct.history)}>unduh CSV</button>}<button type="button" className="text-fg-faint hover:text-down" onClick={() => { if (confirm("Kembalikan saldo ke $10.000 dan tutup semua posisi terbuka? Riwayat trade tetap disimpan.")) setAcct((a) => ({ ...DEFAULT_ACCT, history: a.history })); }}>reset saldo (riwayat tetap)</button></span>}>
        {stats.n > 0 && (
          <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 lg:grid-cols-6">
            <Kpi label="Trade selesai" value={String(stats.n)} />
            <Kpi label="Win rate" value={stats.winRate != null ? `${stats.winRate.toFixed(0)}%` : "–"} sub={sampleSub(stats.n)} />
            <Kpi label="Profit factor" value={stats.profitFactor == null ? "–" : Number.isFinite(stats.profitFactor) ? stats.profitFactor.toFixed(2) : "∞"} sub="total untung ÷ total rugi" />
            <Kpi label="Rata-rata % margin" value={pct(stats.avgRoe)} accent={toneOf(stats.avgRoe ?? 0)} />
            <Kpi label="Terbaik" value={stats.best != null ? money(stats.best) : "–"} accent="text-up" />
            <Kpi label="Terburuk" value={stats.worst != null ? money(stats.worst) : "–"} accent="text-down" />
          </div>
        )}
        <DataTable rows={acct.history} columns={histCols} rowKey={(r) => String(r.id)} initialSort={{ key: "t", dir: -1 }} empty="Belum ada trade selesai." />
        <p className="border-t border-line/70 px-4 py-2.5 text-[11px] leading-relaxed text-fg-dim">Riwayat tidak bisa dihapus dari sini. {sync === "akun" ? "Disimpan di akun Anda, jadi tetap ada saat ganti perangkat atau membersihkan data browser." : "Saat ini tersimpan di browser ini; unduh CSV untuk cadangan."}</p>
      </Panel>
    </div>
  );
}
