"use client";

import { Notice, Panel } from "@/components/ui";
import { sign, toneCls } from "./shared";
import type { Detail } from "./useDetail";

const rpf = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? "–" : `Rp${x.toLocaleString("id-ID", { maximumFractionDigits: 0 })}`);

/** Hasil valuasi otomatis: pengguna tidak mengisi apa pun; asumsi sistem ditampilkan. */
export function AutoValuationPanel({ d }: { d: Detail }) {
  const v = d.valuation;
  if (!v) return <Panel title="Valuasi otomatis"><Notice>Harga tidak tersedia.</Notice></Panel>;
  const s = v.summary;
  return (
    <Panel title="Valuasi otomatis" meta={s ? `${s.n} metode` : "data belum cukup"}>
      <div className="space-y-4 p-4">
        {s ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div><p className="text-[11.5px] text-fg-dim">Kisaran nilai wajar</p><p className="font-mono text-[15px] font-semibold">{rpf(s.low)} – {rpf(s.high)}</p></div>
            <div><p className="text-[11.5px] text-fg-dim">Nilai tengah (berbobot)</p><p className="font-mono text-[15px] font-semibold">{rpf(s.mid)}</p></div>
            <div><p className="text-[11.5px] text-fg-dim">Selisih vs harga</p><p className={`font-mono text-[15px] font-semibold ${toneCls(s.upsideMid == null ? null : s.upsideMid)}`}>{s.upsideMid == null ? "–" : sign(s.upsideMid * 100)}</p></div>
            <div><p className="text-[11.5px] text-fg-dim">Harga pasar</p><p className="font-mono text-[15px] font-semibold">{rpf(v.price)}</p></div>
          </div>
        ) : <Notice>Tidak ada metode yang bisa dihitung dari data yang tersedia; sistem tidak mengisi angka perkiraan.</Notice>}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="text-fg-faint"><tr>{["Metode", "Nilai wajar", "Selisih", "Dasar"].map((h) => <th key={h} className="px-2 py-1.5 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line/70">
              {v.methods.map((m) => (
                <tr key={m.name}>
                  <td className="px-2 py-1.5 font-medium">{m.name}</td>
                  <td className="px-2 py-1.5 font-mono">{m.fair == null ? "–" : rpf(m.fair)}</td>
                  <td className={`px-2 py-1.5 font-mono ${toneCls(m.upside)}`}>{m.upside == null ? "–" : sign(m.upside * 100)}</td>
                  <td className="px-2 py-1.5 text-fg-dim">{m.fair == null ? m.skipped : m.how}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {v.dcf && v.dcf.terminalShare > 0.75 && <p className="text-[12px] text-warn">! Nilai terminal {(v.dcf.terminalShare * 100).toFixed(0)}% dari EV: hasil DCF sangat bergantung asumsi jangka panjang.</p>}
        {v.reverse && (
          <p className="text-[13px] text-fg-dim">
            Reverse DCF: {v.reverse.growth == null ? v.reverse.note : <>harga saat ini menyiratkan FCF tumbuh <b className="text-fg">{(v.reverse.growth * 100).toFixed(1)}%/tahun</b> selama 5 tahun (asumsi sistem {(v.inputs.growth * 100).toFixed(1)}%).</>}
          </p>
        )}
        {v.scenarios.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="text-fg-faint"><tr>{["Skenario", "Growth", "WACC", "Terminal", "Nilai wajar", "Selisih"].map((h) => <th key={h} className="px-2 py-1.5 font-medium">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-line/70">
                {v.scenarios.map((x) => (
                  <tr key={x.name}><td className="px-2 py-1.5 font-medium">{x.name}</td><td className="px-2 py-1.5 font-mono text-fg-dim">{(x.growth * 100).toFixed(1)}%</td><td className="px-2 py-1.5 font-mono text-fg-dim">{(x.wacc * 100).toFixed(1)}%</td><td className="px-2 py-1.5 font-mono text-fg-dim">{(x.terminalGrowth * 100).toFixed(1)}%</td><td className="px-2 py-1.5 font-mono">{rpf(x.perShare)}</td><td className={`px-2 py-1.5 font-mono ${toneCls(x.upside)}`}>{x.upside == null ? "–" : sign(x.upside * 100)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <details className="rounded-lg border border-line/70 p-3 text-[12.5px]">
          <summary className="cursor-pointer font-medium">Asumsi yang dipilih sistem</summary>
          <ul className="mt-2 space-y-1 text-fg-dim">{v.assumptions.map((a) => <li key={a.name}><b className="text-fg">{a.name}: {a.value}</b>: {a.why}</li>)}</ul>
        </details>
        {v.notes.map((n) => <p key={n} className="text-[12px] text-warn">! {n}</p>)}
      </div>
    </Panel>
  );
}
