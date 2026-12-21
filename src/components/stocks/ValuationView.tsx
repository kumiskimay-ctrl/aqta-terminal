"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Notice, Panel } from "@/components/ui";
import { dcf, fairByEvEbitda, fairByPbv, fairByPer, reverseDcf, scenarios, upside, validateDcf } from "@/lib/stocks/valuation";
import { AutoValuationPanel } from "./AutoValuation";
import { CodePicker, useDetail, type Detail } from "./useDetail";
import { DISCLAIMER, Field, rp, sign, toneCls } from "./shared";

const n = (s: string) => (s.trim() === "" ? NaN : Number(s));
const f2 = (x: number) => (Number.isFinite(x) ? x.toLocaleString("id-ID", { maximumFractionDigits: 0 }) : "–");

/** Valuasi: DCF, reverse DCF, multiple relatif, dan skenario. Semua angka dari input; tidak ada angka yang dikarang. */
function ManualValuation({ d }: { d: Detail | null }) {
  const [f, setF] = useState({ price: "", eps: "", bvps: "", shares: "", fcf: "", growth: "8", years: "5", tg: "4", wacc: "12", netDebt: "0", ebitda: "", per: "12", pbv: "1.5", evm: "6" });
  const set = (k: keyof typeof f) => (v: string) => setF((o) => ({ ...o, [k]: v }));

  // Mulai dari angka dan asumsi yang dipilih sistem untuk saham terpilih; pengguna hanya mengubah bila ingin.
  useEffect(() => {
    const v = d?.valuation;
    if (!d || !v) return;
    const fu = d.fund?.usable ? d.fund.values : {};
    const s = (x: number | null | undefined, dp = 0) => (x == null || !Number.isFinite(x) ? "" : x.toFixed(dp));
    setF({
      price: s(v.price), shares: s(v.inputs.shares), fcf: s(v.inputs.fcf0), netDebt: s(v.inputs.netDebt), ebitda: s(fu.ebitda),
      growth: s(v.inputs.growth * 100, 1), years: "5", tg: "4", wacc: s(v.inputs.wacc * 100, 1),
      eps: s(fu.eps ?? (d.row.pe && d.row.pe > 0 && d.row.price ? d.row.price / d.row.pe : null), 2), bvps: s(fu.bvps ?? (d.row.pb && d.row.pb > 0 && d.row.price ? d.row.price / d.row.pb : null), 2),
      per: s(d.sectorMedian?.pe ?? 12, 1), pbv: s(d.sectorMedian?.pb ?? 1.5, 2), evm: "6",
    });
  }, [d]);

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
          <p className="text-[12px] text-fg-dim">{d ? `Terisi otomatis dari data sistem untuk ${d.code}; ubah angka mana pun untuk menguji asumsi sendiri.` : "Pilih kode saham di atas agar terisi otomatis, atau isi sendiri."}</p>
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

/** Valuasi: otomatis dari data sistem; pengguna cukup memilih kode. Input manual hanya di mode lanjutan. */
export function ValuationView() {
  const params = useSearchParams();
  const router = useRouter();
  const code = (params.get("kode") ?? "").toUpperCase();
  const { data: d, error, loading } = useDetail(code);
  return (
    <div className="flex flex-col gap-3">
      <Panel title="Valuasi otomatis" meta="pilih kode saham; semua angka diisi sistem">
        <div className="p-4"><CodePicker value={code} onChange={(c) => router.replace(c ? `/stocks?tab=valuasi&kode=${c}` : "/stocks?tab=valuasi", { scroll: false })} /></div>
      </Panel>
      {loading && <Panel title="Memuat"><Notice>Mengambil data {code}...</Notice></Panel>}
      {error && <Panel title="Tidak tersedia"><Notice error>{error}</Notice></Panel>}
      {d && <AutoValuationPanel d={d} />}
      <details className="rounded-xl border border-line/70 bg-surface/40 p-3">
        <summary className="cursor-pointer font-medium text-fg-dim">Mode lanjutan: hitung dengan angka dan asumsi sendiri (opsional)</summary>
        <div className="mt-3"><ManualValuation d={d} /></div>
      </details>
    </div>
  );
}
