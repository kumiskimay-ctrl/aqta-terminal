"use client";

import { useEffect, useMemo, useState } from "react";
import { LwChart, type SeriesSpec } from "@/components/LwChart";
import { Notice, Panel } from "@/components/ui";
import { f2, fin, pc, Stat, tone } from "@/components/quant/fmt";
import type { FactorResult, LabResult } from "@/lib/stocks/factorLab";
import type { Progress, RunPoint } from "@/server/factorData";

type Resp = { status: "ready"; result: LabResult; progress: Progress; history: Record<string, RunPoint[]> } | { status: "building"; progress: Progress } | { status: "error"; error: string };
const BADGE: Record<string, string> = { HEALTHY: "text-up border-up/40", WATCH: "text-warn border-warn/40", DECAYING: "text-warn border-warn/40", INVALIDATED: "text-down border-down/40" };
const QCOL = ["#ff4f6b", "#ff9f43", "#9aa7a1", "#4cc9f0", "#2fe08a"];
const day = (s: number) => new Date(s * 1000).toISOString().slice(0, 10);

export function FactorView() {
  const [r, setR] = useState<Resp | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        const res = await fetch("/api/stocks/factors");
        if (res.status === 401) { window.location.href = "/login"; return; }
        const b = (await res.json()) as Resp;
        if (!alive) return;
        setR(b);
        if (b.status === "building") timer = setTimeout(load, 3000);
      } catch { if (alive) setR({ status: "error", error: "Tidak bisa menghubungi server." }); }
    };
    load();
    return () => { alive = false; clearTimeout(timer); };
  }, []);

  const res = r?.status === "ready" ? r.result : null;
  const best = useMemo(() => (res ? [...res.factors].sort((a, b) => Math.abs(b.full.t || 0) - Math.abs(a.full.t || 0))[0]?.id : null), [res]);
  const f = res?.factors.find((x) => x.id === (sel ?? best));

  if (!r) return <Panel title="Riset faktor"><Notice>Memuat...</Notice></Panel>;
  if (r.status === "error") return <Panel title="Riset faktor"><Notice error>{r.error}</Notice></Panel>;
  if (r.status === "building") return (
    <Panel title="Riset faktor" meta="menyiapkan data otomatis">
      <div className="space-y-2 p-4">
        <div className="h-2 rounded-full bg-raised"><div className="h-full rounded-full bg-tick transition-all" style={{ width: `${Math.min(100, (r.progress.have / Math.max(1, r.progress.need)) * 100)}%` }} /></div>
        <p className="text-[13px] text-fg-dim">Mengambil riwayat harga 5 tahun: {r.progress.have}/{r.progress.need} saham. Halaman ini memperbarui diri; tidak ada yang perlu Anda lakukan.</p>
      </div>
    </Panel>
  );
  const u = r.result.universe;
  return (
    <div className="flex flex-col gap-3">
      <Panel title="Riset faktor saham IDX" meta={`${u.n} saham · ${day(u.from)} s/d ${day(u.to)} · ${u.days} hari bursa · versi ${r.result.version}`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-[12.5px]">
            <thead className="text-fg-dim"><tr className="text-left"><th className="px-4 py-1.5 font-normal">Faktor</th><th className="font-normal">Arah</th><th className="text-right font-normal">IC</th><th className="text-right font-normal">ICIR</th><th className="text-right font-normal">t</th><th className="text-right font-normal">p terkoreksi</th><th className="text-right font-normal">IC luar-sampel</th><th className="text-right font-normal">Sharpe spread</th><th className="pr-4 text-right font-normal">Status</th></tr></thead>
            <tbody>
              {r.result.factors.map((x) => (
                <tr key={x.id} onClick={() => setSel(x.id)} className={`cursor-pointer border-t border-line/60 hover:bg-raised/40 ${x.id === f?.id ? "bg-raised/40" : ""}`} title={x.reasons.join("; ")}>
                  <td className="px-4 py-1.5">{x.name}</td>
                  <td className="text-fg-dim">{x.direction === 1 ? "tinggi → unggul" : "rendah → unggul"}</td>
                  <td className={`text-right font-mono ${tone(x.full.mean)}`}>{f2(x.full.mean, 3)}</td>
                  <td className="text-right font-mono">{f2(x.full.icir)}</td>
                  <td className="text-right font-mono">{f2(x.full.t, 1)}</td>
                  <td className="text-right font-mono">{f2(x.pBonf, 3)}</td>
                  <td className={`text-right font-mono ${tone(x.outSample.mean * x.direction)}`}>{f2(x.outSample.mean, 3)}</td>
                  <td className="text-right font-mono">{f2(x.spread.sharpeAnn)}</td>
                  <td className="pr-4 text-right"><span className={`rounded border px-1.5 py-0.5 text-[11px] ${BADGE[x.status]}`}>{x.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-line/60 px-4 py-2 text-[11.5px] text-fg-faint">{r.result.trialsTotal} hipotesis tercatat permanen dan dipakai untuk koreksi uji berganda (Bonferroni). Klik baris untuk rinciannya; arahkan kursor ke status untuk melihat alasannya. Hasil yang gagal tetap ditampilkan.</p>
      </Panel>
      {f && <Detail f={f} hist={r.history[f.id] ?? []} />}
      <Panel title="Batasan data dan metode"><ul className="list-disc space-y-1 p-4 pl-8 text-[12.5px] text-fg-dim">{r.result.limits.map((l) => <li key={l}>{l}</li>)}<li>Semua hasil diarsipkan permanen bertanggal (versi data {r.result.dataVersion}) sehingga dapat direproduksi.</li></ul></Panel>
    </div>
  );
}

function Detail({ f, hist }: { f: FactorResult; hist: RunPoint[] }) {
  const T = f.curve.dates;
  const mk = (v: number[], color: string, title: string, dashed = false, width: 1 | 2 = 2): SeriesSpec => ({ kind: "line", color, title, dashed, width, data: T.map((time, i) => ({ time, value: v[i] })).filter((p) => Number.isFinite(p.value)) });
  const series: SeriesSpec[] = [
    ...f.curve.q.map((q, g) => mk(q, QCOL[g] ?? "#999", `K${g + 1}${g === 0 ? " (rendah)" : g === f.curve.q.length - 1 ? " (tinggi)" : ""}`, false, 1)),
    mk(f.curve.bench, "#ffffff", "Rata-rata universe", true, 1),
    mk(f.curve.longNet, "#f5c451", "Long-only bersih biaya"),
  ];
  const ic: SeriesSpec[] = [{ kind: "histogram", color: "#4cc9f0", data: f.rollingIc.filter((p) => Number.isFinite(p.ic)).map((p) => ({ time: p.date, value: p.ic, color: p.ic >= 0 ? "rgba(47,224,138,0.6)" : "rgba(255,79,107,0.6)" })) }];
  return (
    <>
      <Panel title={f.name} meta={<span className={`rounded border px-1.5 py-0.5 text-[11px] ${BADGE[f.status]}`}>{f.status}</span>}>
        <p className="px-4 pt-3 text-[12.5px] text-fg-dim">Hipotesis: {f.hyp}</p>
        <ul className="px-4 pb-1 pt-1 text-[12.5px]">{f.reasons.map((x) => <li key={x}>• {x}</li>)}</ul>
        <div className="grid gap-x-8 p-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <Stat k="IC rata-rata (Spearman)" v={f2(f.full.mean, 3)} cls={tone(f.full.mean)} />
            <Stat k="IC netral sektor" v={f2(f.sectorNeutral.mean, 3)} />
            <Stat k="Hit rate IC > 0" v={pc(f.full.hit, 0)} />
            <Stat k="Jumlah periode" v={String(f.full.n)} />
            <Stat k="IC dalam-sampel (60% awal)" v={`${f2(f.inSample.mean, 3)} (t ${f2(f.inSample.t, 1)})`} />
            <Stat k="IC luar-sampel (40% akhir)" v={`${f2(f.outSample.mean, 3)} (t ${f2(f.outSample.t, 1)})`} />
          </div>
          <div>
            <Stat k="Spread kuintil/periode" v={pc(f.spread.mean, 2)} cls={tone(f.spread.mean)} />
            <Stat k="Sharpe spread (tahunan)" v={f2(f.spread.sharpeAnn)} />
            <Stat k="Long-only: CAGR bersih biaya" v={pc(f.longOnly.cagrNet)} cls={tone(f.longOnly.cagrNet)} />
            <Stat k="Unggul vs rata-rata (tahunan)" v={pc(f.longOnly.netExcessAnn)} cls={tone(f.longOnly.netExcessAnn)} />
            <Stat k="Turnover/periode" v={pc(f.longOnly.turnover, 0)} />
            <Stat k="Maks drawdown" v={fin(f.longOnly.maxDD) ? `-${pc(f.longOnly.maxDD, 0)}` : "–"} />
          </div>
          <div>
            <Stat k="Peluang SR nyata (DSR)" v={f.dsr.prob == null ? "n/a" : pc(f.dsr.prob, 0)} />
            {f.decay.map((d) => <Stat key={d.horizon} k={`IC horizon ${d.horizon} hari`} v={f2(d.ic, 3)} cls={tone(d.ic)} />)}
            <Stat k={`IC saat pasar naik (${f.regime.bull.n})`} v={f2(f.regime.bull.ic, 3)} />
            <Stat k={`IC saat pasar turun (${f.regime.bear.n})`} v={f2(f.regime.bear.ic, 3)} />
          </div>
        </div>
      </Panel>
      <Panel title="Kinerja kumulatif per kuintil faktor" meta="skala log · awal = 1 · rebalance 21 hari"><div className="p-3"><LwChart series={series} log className="h-[300px]" /></div><p className="border-t border-line/60 px-4 py-2 text-[11.5px] text-fg-faint">Faktor berguna bila kuintil tinggi (hijau) dan rendah (merah) terpisah konsisten, bukan hanya di satu periode.</p></Panel>
      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="IC bergulir (12 periode)" meta="stabil di atas atau bawah nol = prediktif"><div className="p-3"><LwChart series={ic} className="h-[180px]" /></div></Panel>
        <Panel title="Riwayat evaluasi tersimpan" meta="memantau peluruhan strategi">
          {hist.length < 2 ? <Notice>Baru {hist.length} evaluasi tersimpan. Riwayat bertambah otomatis tiap hari bursa; status peluruhan makin bermakna seiring waktu.</Notice> : (
            <div className="max-h-[180px] overflow-auto"><table className="w-full text-[12.5px]"><tbody>{[...hist].reverse().map((h) => <tr key={h.date} className="border-t border-line/60 first:border-0"><td className="px-4 py-1">{h.date}</td><td className="text-right font-mono">{f2(h.ic, 3)}</td><td className="text-right font-mono text-fg-dim">OOS {f2(h.oosIc, 3)}</td><td className="pr-4 text-right">{h.status}</td></tr>)}</tbody></table></div>
          )}
        </Panel>
      </div>
    </>
  );
}
