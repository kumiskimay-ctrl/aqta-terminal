"use client";

import { useState } from "react";
import { Panel } from "@/components/ui";
import { Field, Row, SideToggle, fmt, money, num, toneOf } from "./shared";

/** Position size, liquidation, dan PnL calculator: murni hitungan lokal, tanpa data pihak ketiga. */
export function Calculators({ init }: { init: { side?: string; entry?: string; sl?: string; tp?: string } }) {
  const [side, setSide] = useState<"LONG" | "SHORT">(init.side === "SHORT" ? "SHORT" : "LONG");
  const [bal, setBal] = useState("1000");
  const [riskPct, setRiskPct] = useState("1");
  const [entry, setEntry] = useState(init.entry ?? "60000");
  const [sl, setSl] = useState(init.sl ?? "59000");
  const [tp, setTp] = useState(init.tp ?? "63000");
  const [lev, setLev] = useState("10");
  const [mmr, setMmr] = useState("0.5");
  const [fee, setFee] = useState("0.05");
  const [exit, setExit] = useState("62000");
  const [qtyIn, setQtyIn] = useState("0.01");

  const e = num(entry);
  const s = num(sl);
  const t = num(tp);
  const l = Math.max(num(lev), 1);
  const sgn = side === "LONG" ? 1 : -1;
  const slOk = side === "LONG" ? s < e : s > e;
  const tpOk = side === "LONG" ? t > e : t < e;

  const riskUsd = (num(bal) * num(riskPct)) / 100;
  const dist = Math.abs(e - s);
  const qty = dist > 0 ? riskUsd / dist : 0;
  const notional = qty * e;
  const margin = notional / l;
  const rr = dist > 0 ? Math.abs(t - e) / dist : 0;
  const feeRate = num(fee) / 100;
  const lossAtSl = qty * dist + notional * feeRate * 2;

  const m = num(mmr) / 100;
  const liq = side === "LONG" ? e * (1 - 1 / l + m) : e * (1 + 1 / l - m);
  const slBeforeLiq = slOk && (side === "LONG" ? s > liq : s < liq);

  const q = num(qtyIn);
  const x = num(exit);
  const gross = sgn * (x - e) * q;
  const fees = (e * q + x * q) * feeRate;
  const net = gross - fees;
  const roi = (e * q) / l > 0 ? (net / ((e * q) / l)) * 100 : 0;

  return (
    <div className="grid gap-3 lg:grid-cols-3">
      <Panel title="Input bersama" className="lg:col-span-3">
        <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 lg:grid-cols-6">
          <div className="col-span-2 sm:col-span-1">
            <p className="mb-1 text-[11.5px] text-fg-dim">Arah</p>
            <SideToggle side={side} onChange={setSide} />
          </div>
          <Field label="Entry" value={entry} onChange={setEntry} />
          <Field label="Stop Loss" value={sl} onChange={setSl} />
          <Field label="Take Profit" value={tp} onChange={setTp} />
          <Field label="Leverage" value={lev} onChange={setLev} suffix="x" />
          <Field label="Fee per sisi" value={fee} onChange={setFee} suffix="%" />
        </div>
      </Panel>

      <Panel title="Position size">
        <div className="space-y-3 p-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Saldo (USDT)" value={bal} onChange={setBal} />
            <Field label="Risiko per trade" value={riskPct} onChange={setRiskPct} suffix="%" />
          </div>
          {!slOk && <p className="text-[12px] text-down">SL tidak sesuai arah {side}.</p>}
          {!tpOk && <p className="text-[12px] text-tick">TP tidak sesuai arah {side}.</p>}
          <div className="divide-y divide-line/60">
            <Row k="Uang yang dirisikokan" v={money(riskUsd)} />
            <Row k="Ukuran posisi (koin)" v={fmt(qty, 6)} />
            <Row k="Nilai posisi" v={money(notional)} />
            <Row k="Margin dibutuhkan" v={money(margin)} />
            <Row k="Rugi bila kena SL (+fee)" v={money(-lossAtSl)} cls="text-down" />
            <Row k="Risk/Reward" v={`1 : ${fmt(rr)}`} cls={rr >= 2 ? "text-up" : ""} />
            <Row k="Profit bila kena TP" v={money(qty * Math.abs(t - e) - notional * feeRate * 2)} cls="text-up" />
          </div>
          {margin > num(bal) && <p className="text-[12px] text-down">Margin melebihi saldo: kecilkan risiko atau naikkan leverage.</p>}
        </div>
      </Panel>

      <Panel title="Liquidation (isolated, perkiraan)">
        <div className="space-y-3 p-4">
          <Field label="Maintenance margin" value={mmr} onChange={setMmr} suffix="%" />
          <div className="divide-y divide-line/60">
            <Row k="Harga likuidasi" v={fmt(liq, 4)} cls="text-down" />
            <Row k="Jarak dari entry" v={`${fmt((Math.abs(liq - e) / e) * 100)}%`} />
            <Row k="SL tercapai sebelum likuidasi?" v={slBeforeLiq ? "Ya, aman" : "TIDAK"} cls={slBeforeLiq ? "text-up" : "text-down"} />
          </div>
          <p className="text-[11px] leading-relaxed text-fg-dim">Rumus USDT-M isolated sederhana. Angka resmi bursa bisa berbeda (tier margin, fee, funding). Selalu cek di bursa sebelum membuka posisi.</p>
        </div>
      </Panel>

      <Panel title="PnL calculator">
        <div className="space-y-3 p-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Jumlah koin" value={qtyIn} onChange={setQtyIn} />
            <Field label="Harga exit" value={exit} onChange={setExit} />
          </div>
          <div className="divide-y divide-line/60">
            <Row k="PnL kotor" v={money(gross)} cls={toneOf(gross)} />
            <Row k="Total fee" v={money(-fees)} />
            <Row k="PnL bersih" v={money(net)} cls={toneOf(net)} />
            <Row k="ROI terhadap margin" v={`${fmt(roi)}%`} cls={toneOf(roi)} />
          </div>
        </div>
      </Panel>
    </div>
  );
}
