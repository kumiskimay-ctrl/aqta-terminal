"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LwChart, type SeriesSpec } from "@/components/LwChart";
import { Notice, Panel } from "@/components/ui";
import { f2, pc, tone } from "@/components/quant/fmt";
import type { CompResult } from "@/lib/stocks/compositeLab";
import { FACTORS } from "@/lib/stocks/factorLab";

type Resp = { status: "ready"; result: CompResult } | { status: "building"; progress: { have: number; need: number } } | { status: "error"; error: string };
const VERDICT: Record<string, { cls: string; line: string }> = {
  "indikasi kuat": { cls: "border-up/50 bg-up/10 text-up", line: "Ada indikasi keunggulan di luar-sampel. Belum bukti: tetap uji lanjut dengan data baru." },
  "indikasi lemah": { cls: "border-warn/50 bg-warn/10 text-warn", line: "Ada petunjuk keunggulan, tetapi belum cukup kuat secara statistik." },
  "belum terbukti": { cls: "border-warn/50 bg-warn/10 text-warn", line: "Keunggulan belum terbukti secara statistik." },
  "tidak ada keunggulan": { cls: "border-down/50 bg-down/10 text-down", line: "Tidak ada keunggulan yang terukur. Sistem tidak memaksa sinyal." },
};
const REGIME: Record<string, string> = { "risk-on": "text-up", netral: "text-fg", "risk-off": "text-down", "data kurang": "text-fg-dim" };
const fname = (id: string) => FACTORS.find((f) => f.id === id)?.name ?? id;
const rp = (x: number | null) => (x == null ? "–" : x >= 1e9 ? `Rp${(x / 1e9).toFixed(1)}M` : `Rp${(x / 1e6).toFixed(0)}jt`);

export function QuantHub() {
  const router = useRouter();
  const [r, setR] = useState<Resp | null>(null);
  const [pf, setPf] = useState(2);
  useEffect(() => {
    let alive = true; let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        const res = await fetch("/api/stocks/quanthub");
        if (res.status === 401) { window.location.href = "/login"; return; }
        const b = (await res.json()) as Resp;
        if (!alive) return; setR(b);
        if (b.status === "building") timer = setTimeout(load, 3000);
      } catch { if (alive) setR({ status: "error", error: "Tidak bisa menghubungi server." }); }
    };
    load();
    return () => { alive = false; clearTimeout(timer); };
  }, []);
  if (!r) return <Panel title="Quant"><Notice>Memuat...</Notice></Panel>;
  if (r.status === "error") return <Panel title="Quant"><Notice error>{r.error}</Notice></Panel>;
  if (r.status === "building") return (
    <Panel title="Quant" meta="menyiapkan data otomatis"><div className="space-y-2 p-4">
      <div className="h-2 rounded-full bg-raised"><div className="h-full rounded-full bg-tick transition-all" style={{ width: `${Math.min(100, (r.progress.have / Math.max(1, r.progress.need)) * 100)}%` }} /></div>
      <p className="text-[13px] text-fg-dim">Mengambil riwayat harga 5 tahun: {r.progress.have}/{r.progress.need} saham. Halaman memperbarui diri.</p></div></Panel>
  );
  const x = r.result, v = VERDICT[x.verdict.label], oos = x.perf.equal.oos, ppy = 245 / x.cfg.rebalance;
  const C = x.curve, T = C.dates;
  const mk = (a: number[], color: string, title: string, dashed = false): SeriesSpec => ({ kind: "line", color, title, dashed, width: 2, data: T.map((time, i) => ({ time, value: a[i] })) });
  const series = [mk(C.bench, "#9aa7a1", "Rata-rata universe", true), mk(C.equal, "#2fe08a", "Komposit (bobot sama)"), mk(C.invvol, "#4cc9f0", "Komposit (inverse vol)"), mk(C.voltarget, "#f5c451", "Komposit (target vol 15%)")];
  const P = x.portfolios[pf] ?? x.portfolios[0];
  const kpi: [string, string, string, string?][] = [
    ["Unggul vs universe (luar-sampel)", pc(oos.excessAnn, 1), `biaya 2x: ${pc(x.stress.excessDoubleCost, 1)}`, tone(oos.excessAnn)],
    ["Sharpe luar-sampel", f2(oos.sharpe), `universe ${f2(x.perf.bench.oos.sharpe)}`],
    ["Maks drawdown", `-${pc(oos.maxDD, 0)}`, `universe -${pc(x.perf.bench.oos.maxDD, 0)}`, "text-down"],
    ["Peluang benar-benar unggul", pc(x.boot.pPos, 0), `bootstrap, ${x.boot.n} periode`],
    ["Periode aktif", `${x.active.n}/${x.active.of}`, "bobot faktor ≠ 0"],
  ];
  return (
    <div className="flex flex-col gap-3">
      <div className={`rounded-2xl border p-5 ${v.cls}`}>
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <span className="text-[11.5px] uppercase tracking-wide opacity-70">Hasil uji komposit multi-faktor</span>
          <span className="text-[22px] font-semibold">{x.verdict.label}</span>
          <span className="text-[13px] opacity-90">{v.line}</span>
          <span className={`ml-auto text-[12.5px] ${REGIME[x.regime.label]}`}>Rezim pasar: {x.regime.label}{x.regime.breadth200 != null ? ` · ${pc(x.regime.breadth200, 0)} saham di atas SMA200` : ""}</span>
        </div>
        <p className="mt-2 text-[12.5px]"><span className="chip mr-2">Peluruhan: {x.decay.status}</span><span className="text-fg-dim">{x.decay.reason}{Number.isFinite(x.decay.recent) ? ` Terbaru ${pc(x.decay.recent, 1)}/th vs sebelumnya ${pc(x.decay.prior, 1)}/th (${x.decay.nRecent} periode).` : ""}</span></p>
        <ul className="mt-2 space-y-0.5 text-[12.5px] text-fg-dim">{x.verdict.reasons.map((s) => <li key={s}>• {s}</li>)}</ul>
      </div>
      <div className="rounded-2xl border border-line bg-gradient-to-br from-surface via-surface to-tick/10 p-5">
        <p className="text-[15px] font-semibold">{x.plain.headline}</p>
        <ul className="mt-1.5 space-y-1 text-[13px] text-fg-dim">{x.plain.points.map((t) => <li key={t}>• {t}</li>)}</ul>
        <details className="mt-2 text-[12.5px] text-fg-dim"><summary className="cursor-pointer text-tick">Arti istilah di halaman ini</summary>
          <dl className="mt-1.5 grid gap-x-4 gap-y-1 sm:grid-cols-2">
            {([["Luar-sampel", "Periode uji yang tidak pernah dipakai untuk melatih bobot, jadi lebih jujur."], ["Sharpe", "Imbal hasil per satuan risiko. Di atas 1 bagus, di bawah 0,5 lemah."], ["Drawdown", "Penurunan terdalam dari puncak ke lembah."], ["Turnover", "Seberapa banyak isi portofolio berganti tiap periode; makin besar, makin besar biaya."], ["Bootstrap", "Data diacak ulang ribuan kali untuk melihat apakah hasil bisa terjadi karena kebetulan."], ["IC", "Seberapa baik sebuah faktor menebak urutan saham yang naik. 0 berarti tidak berguna."], ["Risk parity", "Bobot dibagi supaya tiap saham menyumbang risiko yang sama."], ["Walk-forward", "Bobot dilatih hanya dari masa lalu, lalu diuji ke depan, berulang."]] as const).map(([a, b]) => <div key={a}><dt className="inline font-medium text-fg">{a}: </dt><dd className="inline">{b}</dd></div>)}
          </dl></details>
      </div>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
        {kpi.map(([k, val, sub, cls]) => <div key={k} className="rounded-2xl border border-line bg-surface px-3.5 py-3"><div className="text-[11.5px] text-fg-dim">{k}</div><div className={`font-mono text-[22px] font-semibold ${cls ?? ""}`}>{val}</div><div className="text-[11.5px] text-fg-faint">{sub}</div></div>)}
      </div>
      <Panel title="Kinerja walk-forward" meta={`rebalance ${x.cfg.rebalance} hari · luar-sampel mulai ${new Date(x.oosStart * 1000).toISOString().slice(0, 10)} · biaya ${(x.cfg.costRoundTrip * 100).toFixed(1)}% per perputaran`}>
        <div className="p-3"><LwChart series={series} log className="h-[320px]" /></div>
        <div className="overflow-x-auto border-t border-line/60"><table className="w-full min-w-[560px] text-[12.5px]">
          <thead className="text-fg-dim"><tr className="text-left"><th className="px-4 py-1.5 font-normal">Strategi</th><th className="text-right font-normal">CAGR (luar-sampel)</th><th className="text-right font-normal">Vol</th><th className="text-right font-normal">Sharpe</th><th className="text-right font-normal">Maks DD</th><th className="text-right font-normal">Turnover/periode</th><th className="pr-4 text-right font-normal">Sharpe seluruh periode</th></tr></thead>
          <tbody>{([["equal", "Komposit (bobot sama)"], ["invvol", "Komposit (inverse vol)"], ["voltarget", "Komposit (target vol)"], ["bench", "Rata-rata universe"]] as const).map(([id, name]) => { const p = x.perf[id]; return (
            <tr key={id} className="border-t border-line/60"><td className="px-4 py-1.5">{name}</td><td className={`text-right font-mono ${tone(p.oos.cagr)}`}>{pc(p.oos.cagr, 1)}</td><td className="text-right font-mono">{pc(p.oos.vol, 0)}</td><td className="text-right font-mono">{f2(p.oos.sharpe)}</td><td className="text-right font-mono text-down">-{pc(p.oos.maxDD, 0)}</td><td className="text-right font-mono">{id === "bench" ? "–" : pc(p.oos.turnover, 0)}</td><td className="pr-4 text-right font-mono text-fg-dim">{f2(p.full.sharpe)}</td></tr>); })}</tbody>
        </table></div>
        <p className="border-t border-line/60 px-4 py-2 text-[11.5px] text-fg-faint">Selang bootstrap 95% untuk selisih return luar-sampel: {pc(x.boot.lo * ppy, 1)} … {pc(x.boot.hi * ppy, 1)} per tahun. PSR setelah koreksi {x.trialsTotal} hipotesis: {x.psr == null ? "n/a" : pc(x.psr, 0)}.</p>
      </Panel>
      <Panel title="Papan ide" meta="skor komposit hari ini · bukan rekomendasi beli">
        {x.picks.length === 0 ? <Notice>Tidak ada faktor yang punya bukti saat ini, jadi tidak ada ide yang dihasilkan. Sistem tidak memaksa sinyal.</Notice> : (
          <div className="grid gap-2 p-3 sm:grid-cols-2 xl:grid-cols-3">
            {x.picks.map((p, i) => (
              <button key={p.code} onClick={() => router.push(`/stocks?tab=dossier&kode=${p.code}`)} className="rounded-2xl border border-line bg-canvas/40 p-3 text-left transition hover:border-tick/50">
                <div className="flex items-baseline justify-between"><span className="text-[15px] font-semibold">{i + 1}. {p.code}</span><span className="flex items-center gap-1.5"><span className="chip">{p.prevRank == null ? "baru masuk" : p.prevRank === i + 1 ? "bertahan" : p.prevRank > i + 1 ? `naik dari #${p.prevRank}` : `turun dari #${p.prevRank}`}</span><span className="font-mono text-[12px] text-tick">skor {p.score.toFixed(2)}</span></span></div>
                <div className="text-[11.5px] text-fg-faint">{p.sector ?? "sektor ?"} · 1 bln {p.ret1m == null ? "–" : pc(p.ret1m, 1)} · vol {p.vol60 == null ? "–" : pc(p.vol60, 0)} · nilai/hari {rp(p.value60)}</div>
                <div className="mt-2 space-y-1">{p.contrib.map((c) => { const part = c.w * c.z; return (
                  <div key={c.id} className="flex items-center gap-2 text-[11px]"><span className="w-28 shrink-0 truncate text-fg-dim">{fname(c.id)}</span>
                    <div className="relative h-1.5 flex-1 rounded-full bg-raised"><div className={`absolute top-0 h-full rounded-full ${part >= 0 ? "bg-up" : "bg-down"}`} style={{ left: part >= 0 ? "50%" : `${50 + Math.max(-50, part * 60)}%`, width: `${Math.min(50, Math.abs(part) * 60)}%` }} /></div></div>); })}</div>
              </button>))}
          </div>)}
        <p className="border-t border-line/60 px-4 py-2 text-[11.5px] text-fg-faint">Batang = kontribusi tiap faktor ke skor (kanan menaikkan, kiri menurunkan). Klik kartu untuk membuka dossier lengkap. Bobot faktor dipelajari walk-forward dari IC historis; faktor tanpa bukti tidak ikut.</p>
      </Panel>
      {P && (
        <Panel title="Konstruksi portofolio dari papan ide" meta="kovarians 120 hari · long-only">
          <div className="flex flex-wrap gap-1.5 border-b border-line/60 px-4 py-2">{x.portfolios.map((q, i) => <button key={q.name} onClick={() => setPf(i)} className={`chip cursor-pointer ${i === pf ? "!border-tick !text-tick" : ""}`}>{q.name}</button>)}</div>
          <div className="grid gap-3 p-4 lg:grid-cols-[260px_1fr]">
            <div className="space-y-1 text-[12.5px]">
              <div className="flex justify-between"><span className="text-fg-dim">Volatilitas portofolio</span><span className="font-mono">{P.vol == null ? "–" : pc(P.vol, 1)}</span></div>
              <div className="flex justify-between"><span className="text-fg-dim">Rata-rata korelasi</span><span className="font-mono">{P.avgCorr == null ? "–" : f2(P.avgCorr)}</span></div>
              <div className="flex justify-between"><span className="text-fg-dim">Sektor terbesar</span><span className="font-mono">{P.topSector ? `${P.topSector.name} ${pc(P.topSector.w, 0)}` : "–"}</span></div>
            </div>
            <div className="space-y-1">{P.w.map((w) => <div key={w.code} className="flex items-center gap-2 text-[12px]"><span className="w-12 font-semibold">{w.code}</span><div className="h-2 flex-1 rounded-full bg-raised"><div className="h-full rounded-full bg-tick" style={{ width: `${Math.min(100, w.w * 100 * 4)}%` }} /></div><span className="w-12 text-right font-mono text-fg-dim">{pc(w.w, 1)}</span></div>)}</div>
          </div>
        </Panel>
      )}
      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Bobot faktor hari ini" meta="dari IC historis (walk-forward)"><table className="w-full text-[12.5px]"><tbody>{x.weightsNow.map((w) => <tr key={w.id} className="border-t border-line/60 first:border-0"><td className="px-4 py-1.5">{w.name}</td><td className={`text-right font-mono ${tone(w.pastIc)}`}>IC {f2(w.pastIc, 3)}</td><td className="text-right font-mono text-fg-dim">t {f2(w.pastT, 1)}</td><td className="pr-4 text-right text-[11.5px]">{w.w === 0 ? <span className="text-fg-faint">tidak dipakai</span> : <span className="text-up">dipakai</span>}</td></tr>)}</tbody></table></Panel>
        <Panel title="Lanjut menelusuri"><div className="flex flex-wrap gap-2 p-4"><button className="btn" onClick={() => router.push("/stocks?tab=faktor")}>Riset faktor</button><button className="btn" onClick={() => router.push("/stocks?tab=event")}>Event & analog</button><button className="btn" onClick={() => router.push("/stocks?tab=dossier")}>Dossier emiten</button><button className="btn" onClick={() => router.push("/stocks?tab=grafik")}>Grafik</button></div></Panel>
      </div>
      <Panel title="Batasan"><ul className="list-disc space-y-1 p-4 pl-8 text-[12.5px] text-fg-dim">{x.limits.map((l) => <li key={l}>{l}</li>)}<li>Hasil diarsipkan permanen per versi data dan ikut dihitung dalam koreksi uji berganda.</li></ul></Panel>
    </div>
  );
}
