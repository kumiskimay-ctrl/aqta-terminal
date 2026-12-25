"use client";

import { Notice, Panel, useApi } from "@/components/ui";
import type { ConnectedReport } from "@/server/quant/connectData";
import type { Link } from "@/server/quant/connect";
import { day, f2 } from "./fmt";

const STATUS: Record<Link["status"], { label: string; cls: string }> = {
  terkonfirmasi: { label: "Terkonfirmasi", cls: "bg-up/15 text-up" },
  "tidak-terkonfirmasi": { label: "Gagal di data uji", cls: "bg-down/15 text-down" },
  "tidak-lolos-penemuan": { label: "Tidak lolos penemuan", cls: "bg-raised text-fg-faint" },
  "data-kurang": { label: "Data kurang", cls: "bg-raised text-fg-faint" },
};

function LinkRow({ l, targetLabel }: { l: Link; targetLabel: string }) {
  const s = STATUS[l.status];
  return (
    <tr className="border-t border-line align-top">
      <td className="py-2 pr-3">
        <p className="text-[12.5px] font-medium">{l.label}</p>
        <p className="text-[11px] text-fg-faint">memimpin {targetLabel.toLowerCase()} · lag {l.lag} hari · horizon {l.h} hari</p>
      </td>
      <td className="pr-3 text-right font-mono text-[12px]">{f2(l.disc.ic, 3)}<span className="block text-[10.5px] text-fg-faint">p {f2(l.disc.p, 3)}</span></td>
      <td className="pr-3 text-right font-mono text-[12px]">{l.hold ? f2(l.hold.ic, 3) : "–"}<span className="block text-[10.5px] text-fg-faint">{l.hold ? `p ${f2(l.hold.p, 3)}` : "tidak diuji"}</span></td>
      <td className="pr-3 text-right font-mono text-[12px]">{l.cond ? `${(l.cond.pUp * 100).toFixed(0)}%` : "–"}<span className="block text-[10.5px] text-fg-faint">{l.cond ? `dasar ${(l.cond.baseUp * 100).toFixed(0)}% · n ${l.cond.n}` : ""}</span></td>
      <td className="pr-3 text-right font-mono text-[12px]">{l.rule ? f2(l.rule.sharpe) : "–"}<span className="block text-[10.5px] text-fg-faint">{l.rule ? "bersih biaya" : ""}</span></td>
      <td className="text-right"><span className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${s.cls}`}>{s.label}</span></td>
    </tr>
  );
}

export function ConnectedTab({ coin }: { coin: string }) {
  const { data, error } = useApi<ConnectedReport>(`/api/quant/connected?coin=${encodeURIComponent(coin)}`, 6 * 3_600_000);
  if (error && !data) return <Notice error>{error}</Notice>;
  if (!data) return <Notice>Mengambil data dari beberapa lapisan dan menjalankan uji (bisa sampai satu menit)...</Notice>;
  const { study, summary } = data;
  const shown = (t: string) => study.links.filter((l) => l.target === t && (l.status === "terkonfirmasi" || l.status === "tidak-terkonfirmasi")).sort((a, b) => Math.abs(b.disc.ic) - Math.abs(a.disc.ic));
  const tone = summary.level === "ada-hubungan" ? "border-up/40 bg-up/5" : "border-line bg-panel";
  return (
    <div className="flex flex-col gap-3">
      <div className={`rounded-xl border p-4 ${tone}`}>
        <p className="text-[11px] font-medium uppercase tracking-wider text-fg-faint">{data.coin} · {data.days} hari · {day(data.span.from)} s/d {day(data.span.to)}</p>
        <p className="mt-1.5 text-[15px] font-semibold leading-snug">
          {summary.level === "ada-hubungan" ? `${summary.confirmed} hubungan antar lapisan bertahan di data uji.` : summary.level === "data-kurang" ? "Data belum cukup untuk menyimpulkan." : "Belum ada hubungan antar lapisan yang terbukti."}
        </p>
        <ul className="mt-2 space-y-1 text-[12.5px] leading-relaxed text-fg-dim">{summary.lines.map((x, i) => <li key={i}>{x}</li>)}</ul>
        <p className="mt-2 text-[11.5px] text-fg-faint">{summary.tests} uji dijalankan. Cara kerja: data dibagi dua. Hubungan dicari di 60% awal, dikoreksi untuk banyaknya uji, lalu yang lolos diuji satu kali di 40% akhir yang belum pernah dilihat.</p>
      </div>

      {data.targets.map((tg) => {
        const rows = shown(tg.id);
        const fam = study.families.find((f) => f.target === tg.id);
        return (
          <Panel key={tg.id} title={tg.label} meta={fam ? `${fam.tests} uji · ${fam.candidates} kandidat · ${fam.confirmed} terkonfirmasi` : ""}>
            {rows.length ? (
              <div className="overflow-auto px-4 pb-3">
                <table className="w-full min-w-[40rem] text-left">
                  <thead className="text-[11px] font-normal text-fg-faint"><tr><th className="py-2 pr-3 font-normal">Lapisan</th><th className="pr-3 text-right font-normal">IC penemuan</th><th className="pr-3 text-right font-normal">IC konfirmasi</th><th className="pr-3 text-right font-normal">Peluang naik</th><th className="pr-3 text-right font-normal">Sharpe aturan</th><th className="text-right font-normal">Status</th></tr></thead>
                  <tbody>{rows.map((l) => <LinkRow key={`${l.layer}${l.lag}${l.h}`} l={l} targetLabel={tg.label} />)}</tbody>
                </table>
              </div>
            ) : <p className="px-4 py-4 text-[12.5px] text-fg-dim">Tidak ada lapisan yang lolos tahap penemuan untuk target ini setelah koreksi banyak uji.</p>}
          </Panel>
        );
      })}

      <Panel title="Sumber dan cakupan data" meta={`${study.coverage.length} lapisan`}>
        <div className="overflow-auto px-4 pb-3">
          <table className="w-full min-w-[34rem] text-left text-[12px]">
            <thead className="text-[11px] text-fg-faint"><tr><th className="py-2 pr-3 font-normal">Lapisan</th><th className="pr-3 font-normal">Jenis</th><th className="pr-3 font-normal">Sumber</th><th className="pr-3 text-right font-normal">Hari</th><th className="text-right font-normal">Rentang</th></tr></thead>
            <tbody>
              {study.coverage.map((c) => (
                <tr key={c.id} className="border-t border-line"><td className="py-1.5 pr-3">{c.label}</td><td className="pr-3 text-fg-dim">{c.layer}</td><td className="pr-3 text-fg-dim">{c.source}</td><td className="pr-3 text-right font-mono">{c.days}</td><td className="text-right font-mono text-fg-dim">{day(c.first)} – {day(c.last)}</td></tr>
              ))}
              {data.unavailable.map((u) => (
                <tr key={u.id} className="border-t border-line"><td className="py-1.5 pr-3 text-fg-faint">{u.id}</td><td colSpan={4} className="text-fg-faint">tidak tersedia: {u.reason}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="space-y-1 px-4 pb-4 text-[11.5px] text-fg-faint">
          {study.notes.map((n, i) => <li key={i}>{n}</li>)}
          <li>IC = korelasi peringkat antara z-score lapisan (180 hari, hanya data sampai hari itu) dan return setelah lag. p dari uji permutasi geser sirkular. Terkonfirmasi bukan jaminan untung. Sharpe aturan = posisi searah z-score (maks. 1×) memakai return harian pada lag itu, di data uji, setelah biaya 5 bps; jadi baris dengan lag sama menunjukkan angka sama walau horizonnya beda.</li>
          <li>Kolom "Peluang naik" = peluang return positif ketika z-score ekstrem (&gt; 2), dibandingkan peluang dasar. Dihitung dari sampel yang ditipiskan tiap horizon.</li>
        </ul>
      </Panel>
    </div>
  );
}
