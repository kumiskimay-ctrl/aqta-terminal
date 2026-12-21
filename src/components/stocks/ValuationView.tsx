"use client";

import { useMemo, useState } from "react";
import { Panel } from "@/components/ui";
import { dcf, fairByEvEbitda, fairByPbv, fairByPer, reverseDcf, scenarios, upside, validateDcf } from "@/lib/stocks/valuation";
import { DISCLAIMER, Field, NUM_INPUT, rp, sign, toneCls, useIdx } from "./shared";

const n = (s: string) => (s.trim() === "" ? NaN : Number(s));
const f2 = (x: number) => (Number.isFinite(x) ? x.toLocaleString("id-ID", { maximumFractionDigits: 0 }) : "–");

/** Valuasi: DCF, reverse DCF, multiple relatif, dan skenario. Semua angka dari input; tidak ada angka yang dikarang. */
export function ValuationView() {
  const { data } = useIdx();
  const [code, setCode] = useState("");
  const [f, setF] = useState({ price: "", eps: "", bvps: "", shares: "", fcf: "", growth: "8", years: "5", tg: "4", wacc: "12", netDebt: "0", ebitda: "", per: "12", pbv: "1.5", evm: "6" });
  const set = (k: keyof typeof f) => (v: string) => setF((o) => ({ ...o, [k]: v }));

  const prefill = (c: string) => {
    setCode(c);
    const r = data?.rows.find((x) => x.code === c.trim().toUpperCase());
    if (!r || !r.price) return;
    setF((o) => ({
      ...o,
      price: String(r.price),
      eps: r.pe && r.pe > 0 ? (r.price! / r.pe).toFixed(2) : "",
      bvps: r.pb && r.pb > 0 ? (r.price! / r.pb).toFixed(2) : "",
      shares: r.mcap ? String(Math.round(r.mcap / r.price!)) : "",
    }));
  };

  const base = useMemo(() => ({ fcf0: n(f.fcf), growth: n(f.growth) / 100, years: n(f.years), terminalGrowth: n(f.tg) / 100, wacc: n(f.wacc) / 100, netDebt: n(f.netDebt), shares: n(f.shares) }), [f]);
  const price = n(f.price);
  const err = validateDcf(base);
  const res = useMemo(() => {
    if (err) return null;
    const d = dcf(base);
    const rev = Number.isFinite(price) && price > 0 ? reverseDcf(base, price) : null;
    const sc = scenarios(base, [
      { name: "Bear", growth: base.growth - 0.05, wacc: base.wacc + 0.02, terminalGrowth: Math.max(0, base.terminalGrowth - 0.01) },
      { name: "Base", growth: base.growth, wacc: base.wacc, terminalGrowth: base.terminalGrowth },
      { name: "Bull", growth: base.growth + 0.05, wacc: Math.max(base.terminalGrowth + 0.005, base.wacc - 0.01), terminalGrowth: base.terminalGrowth + 0.005 },
    ], price);
    return { d, rev, sc };
  }, [base, err, price]);

  const per = fairByPer(n(f.eps), n(f.per));
  const pbv = fairByPbv(n(f.bvps), n(f.pbv));
  const evx = Number.isFinite(n(f.ebitda)) ? fairByEvEbitda(n(f.ebitda), n(f.evm), n(f.netDebt), n(f.shares)) : NaN;
  const rel = [["PER", per, `EPS × ${f.per}×`], ["PBV", pbv, `BVPS × ${f.pbv}×`], ["EV/EBITDA", evx, `(EBITDA × ${f.evm}× − utang bersih) / saham`]] as const;

  return (
    <div className="flex flex-col gap-3">
      <Panel title="Input" meta="satuan Rp; FCF, EBITDA, utang bersih dalam satuan yang sama (Rp penuh)">
        <div className="space-y-3 p-4">
          <label className="block max-w-xs">
            <span className="mb-1 block text-[11.5px] text-fg-dim">Isi otomatis dari screener (opsional): kode saham</span>
            <input value={code} onChange={(e) => prefill(e.target.value)} placeholder="mis. BBCA" className={`${NUM_INPUT} uppercase`} />
            <span className="mt-0.5 block text-[10.5px] text-fg-faint">Mengisi harga, EPS (harga ÷ PER TTM), BVPS (harga ÷ PBV), dan saham (mkt cap ÷ harga). Turunan dari data tertunda; periksa lagi.</span>
          </label>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <Field label="Harga pasar (Rp)" value={f.price} onChange={set("price")} />
            <Field label="Jumlah saham" value={f.shares} onChange={set("shares")} />
            <Field label="FCF tahun ini (Rp)" value={f.fcf} onChange={set("fcf")} />
            <Field label="Utang bersih (Rp)" value={f.netDebt} onChange={set("netDebt")} hint="utang − kas" />
            <Field label="EBITDA (Rp)" value={f.ebitda} onChange={set("ebitda")} />
            <Field label="Pertumbuhan FCF / tahun (%)" value={f.growth} onChange={set("growth")} />
            <Field label="Masa proyeksi (tahun)" value={f.years} onChange={set("years")} step="1" />
            <Field label="Pertumbuhan terminal (%)" value={f.tg} onChange={set("tg")} />
            <Field label="WACC (%)" value={f.wacc} onChange={set("wacc")} />
            <Field label="EPS (Rp)" value={f.eps} onChange={set("eps")} />
            <Field label="BVPS (Rp)" value={f.bvps} onChange={set("bvps")} />
            <Field label="Target PER (×)" value={f.per} onChange={set("per")} />
            <Field label="Target PBV (×)" value={f.pbv} onChange={set("pbv")} />
            <Field label="Target EV/EBITDA (×)" value={f.evm} onChange={set("evm")} />
          </div>
        </div>
      </Panel>

      <Panel title="DCF" meta={res ? "hasil" : "menunggu input"}>
        {!res ? (
          <p className="px-4 py-4 text-fg-dim">{err}</p>
        ) : (
          <div className="space-y-3 p-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[["Nilai wajar / saham", `Rp${f2(res.d.perShare)}`], ["Enterprise value", rp(res.d.ev)], ["Nilai ekuitas", rp(res.d.equity)], ["Selisih vs harga", Number.isFinite(price) ? sign((upside(res.d.perShare, price) ?? NaN) * 100) : "isi harga"]].map(([k, v]) => (
                <div key={k}><p className="text-[11.5px] text-fg-dim">{k}</p><p className="font-mono text-[16px] font-semibold">{v}</p></div>
              ))}
            </div>
            <ul className="space-y-1 text-[13px] text-fg-dim">
              <li>Nilai terminal = {(res.d.terminalShare * 100).toFixed(0)}% dari EV{res.d.terminalShare > 0.75 ? ": hasil sangat bergantung pada asumsi jangka panjang, perlakukan dengan hati-hati." : "."}</li>
              {res.d.perShare < 0 && <li className="text-warn">Nilai wajar negatif: utang bersih melebihi nilai arus kas pada asumsi ini.</li>}
              {n(f.fcf) <= 0 && <li className="text-warn">FCF nol/negatif membuat DCF tidak bermakna. Gunakan FCF normalisasi.</li>}
            </ul>
          </div>
        )}
      </Panel>

      {res?.rev && (
        <Panel title="Reverse DCF" meta="apa yang sudah dihargai pasar">
          <p className="p-4 text-fg-dim">
            {res.rev.growth == null ? res.rev.note : <>Dengan WACC {f.wacc}% dan pertumbuhan terminal {f.tg}%, harga Rp{f2(price)} menyiratkan FCF tumbuh <b className="text-fg">{(res.rev.growth * 100).toFixed(1)}% per tahun</b> selama {f.years} tahun. Bandingkan dengan asumsi Anda ({f.growth}%): {res.rev.growth * 100 > n(f.growth) ? "pasar mengharapkan pertumbuhan lebih tinggi dari asumsi Anda" : "pasar lebih konservatif dari asumsi Anda"}.</>}
          </p>
        </Panel>
      )}

      {res && (
        <Panel title="Skenario" meta="Bear: growth −5 poin, WACC +2, terminal −1 · Bull: growth +5, WACC −1, terminal +0,5">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="text-fg-faint"><tr>{["Skenario", "Growth", "WACC", "Terminal", "Nilai wajar", "Selisih vs harga"].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-line/70">
                {res.sc.map((s) => (
                  <tr key={s.name}>
                    <td className="px-3 py-2 font-medium">{s.name}</td>
                    <td className="px-3 py-2 font-mono text-fg-dim">{(s.growth * 100).toFixed(1)}%</td>
                    <td className="px-3 py-2 font-mono text-fg-dim">{(s.wacc * 100).toFixed(1)}%</td>
                    <td className="px-3 py-2 font-mono text-fg-dim">{(s.terminalGrowth * 100).toFixed(1)}%</td>
                    <td className="px-3 py-2 font-mono">Rp{f2(s.perShare)}</td>
                    <td className={`px-3 py-2 font-mono ${toneCls(s.upside)}`}>{s.upside == null ? "–" : sign(s.upside * 100)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      <Panel title="Multiple relatif" meta="nilai wajar dari target multiple">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="text-fg-faint"><tr>{["Metode", "Rumus", "Nilai wajar", "Selisih vs harga"].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line/70">
              {rel.map(([name, v, how]) => (
                <tr key={name}>
                  <td className="px-3 py-2 font-medium">{name}</td>
                  <td className="px-3 py-2 text-fg-dim">{how}</td>
                  <td className="px-3 py-2 font-mono">{Number.isFinite(v) ? `Rp${f2(v)}` : "isi input"}</td>
                  <td className={`px-3 py-2 font-mono ${toneCls(Number.isFinite(v) ? upside(v, price) : null)}`}>{Number.isFinite(v) && Number.isFinite(price) ? sign((upside(v, price) ?? NaN) * 100) : "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-line/70 px-4 py-3 text-[12px] text-fg-faint">Target multiple sebaiknya diambil dari median sektor atau riwayat emiten sendiri (lihat tab Sektor). {DISCLAIMER}</p>
      </Panel>
    </div>
  );
}
