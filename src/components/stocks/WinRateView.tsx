"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Notice, Panel } from "@/components/ui";
import { f2, pc, tone } from "@/components/quant/fmt";
import { breakEvenWinRate, positionSize, wilson, type SetupResult } from "@/lib/stocks/winRateLab";

type Resp = { status: "ready"; stocks: number; results: SetupResult[]; honesty: string[]; cfg: { hold: number; stop: number; cost: number } } | { status: "building"; progress: { have: number; need: number } } | { status: "error"; error: string };
const VC: Record<string, string> = { "edge terbukti": "border-up/40", "indikasi lemah": "border-warn/40", "tidak ada edge": "border-line", "sampel kurang": "border-line" };
const VB: Record<string, string> = { "edge terbukti": "bg-up/15 text-up", "indikasi lemah": "bg-warn/15 text-warn", "tidak ada edge": "bg-down/15 text-down", "sampel kurang": "bg-raised text-fg-dim" };
const VT: Record<string, string> = { "edge terbukti": "Terbukti menguntungkan", "indikasi lemah": "Indikasi lemah", "tidak ada edge": "Tidak terbukti", "sampel kurang": "Data kurang" };
const num = (s: string) => Number(s.replace(/[^0-9.]/g, ""));

function Calc() {
  const [cap, setCap] = useState("100000000"); const [risk, setRisk] = useState("1"); const [entry, setEntry] = useState("1000"); const [stop, setStop] = useState("930");
  const [w, setW] = useState("6"); const [n, setN] = useState("10"); const [rew, setRew] = useState("2");
  const ps = positionSize(num(cap), num(risk) / 100, num(entry), num(stop));
  const wl = num(n) > 0 && num(w) <= num(n) ? wilson(num(w), num(n)) : null;
  const be = breakEvenWinRate(num(rew), 1);
  const F = ({ l, v, s }: { l: string; v: string; s: (x: string) => void }) => <label className="flex flex-col gap-0.5 text-[11.5px] text-fg-dim">{l}<input className="input w-full" inputMode="decimal" value={v} onChange={(e) => s(e.target.value)} /></label>;
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Panel title="Ukuran posisi (batasi kerugian per transaksi)"><div className="grid grid-cols-2 gap-2 p-4"><F l="Modal (Rp)" v={cap} s={setCap} /><F l="Risiko per transaksi (%)" v={risk} s={setRisk} /><F l="Harga masuk" v={entry} s={setEntry} /><F l="Harga stop" v={stop} s={setStop} /></div>
        <div className="border-t border-line/60 px-4 py-3 text-[13px]">{ps ? <>Beli <b>{ps.lots.toLocaleString("id-ID")} lot</b> (Rp{Math.round(ps.cost).toLocaleString("id-ID")}, {pc(ps.exposure, 0)} dari modal). Bila kena stop, rugi sekitar Rp{Math.round(ps.riskRp).toLocaleString("id-ID")} ({pc(ps.riskPctReal, 2)} modal), sudah termasuk biaya 0,5%.</> : <span className="text-fg-faint">Isi angka yang valid; stop harus di bawah harga masuk.</span>}</div></Panel>
      <Panel title="Uji win rate Anda sendiri"><div className="grid grid-cols-3 gap-2 p-4"><F l="Menang" v={w} s={setW} /><F l="Dari transaksi" v={n} s={setN} /><F l="Rasio untung:rugi" v={rew} s={setRew} /></div>
        <div className="space-y-1 border-t border-line/60 px-4 py-3 text-[13px]">{wl ? <p>Win rate terukur {pc(num(w) / num(n), 0)}, tetapi dengan {num(n)} transaksi win rate sebenarnya bisa antara <b>{pc(wl.lo, 0)}</b> dan <b>{pc(wl.hi, 0)}</b> (interval 95%).</p> : <p className="text-fg-faint">Isi jumlah menang dan transaksi.</p>}<p>Dengan untung:rugi {rew}:1 Anda butuh win rate minimal <b>{pc(be, 0)}</b> hanya untuk impas (belum biaya). Menang 5 dari 5 bukan 100%: batas bawahnya hanya {pc(wilson(5, 5).lo, 0)}.</p></div></Panel>
    </div>
  );
}

function WrBar({ wr, lo, be }: { wr: number; lo: number; be: number }) {
  const p = (v: number) => `${Math.min(100, Math.max(0, v * 100))}%`;
  return (
    <div>
      <div className="relative h-2.5 rounded-full bg-raised">
        <div className={`absolute inset-y-0 left-0 rounded-full ${wr >= be ? "bg-up/80" : "bg-down/70"}`} style={{ width: p(wr) }} />
        <div className="absolute -top-1 h-4.5 w-0.5 bg-fg" style={{ left: p(be), height: "1.1rem" }} title={`Titik impas ${pc(be, 0)}`} />
        <div className="absolute inset-y-0 w-px bg-fg-faint" style={{ left: p(lo) }} title={`Batas bawah ${pc(lo, 0)}`} />
      </div>
      <div className="mt-1 flex justify-between text-[10.5px] text-fg-faint"><span>0%</span><span>garis putih = titik impas {pc(be, 0)}</span><span>100%</span></div>
    </div>
  );
}

export function WinRateView() {
  const router = useRouter();
  const [r, setR] = useState<Resp | null>(null); const [showAll, setShowAll] = useState(false);
  useEffect(() => { let alive = true; let t: ReturnType<typeof setTimeout>; const load = async () => { try { const res = await fetch("/api/stocks/winrate"); if (res.status === 401) { window.location.href = "/login"; return; } const b = (await res.json()) as Resp; if (!alive) return; setR(b); if (b.status === "building") t = setTimeout(load, 3000); } catch { if (alive) setR({ status: "error", error: "Tidak bisa menghubungi server." }); } }; load(); return () => { alive = false; clearTimeout(t); }; }, []);
  const active = useMemo(() => (r && r.status === "ready" ? r.results.filter((x) => x.triggersNow.length > 0).sort((a, b) => b.oos.expectancy - a.oos.expectancy) : []), [r]);
  const proven = r && r.status === "ready" ? r.results.filter((x) => x.verdict === "edge terbukti").length : 0;
  return (
    <div className="flex flex-col gap-4">
      <div className="overflow-hidden rounded-2xl border border-line bg-gradient-to-br from-surface via-surface to-warn/10 p-5">
        <div className="text-[12px] font-medium text-tick">Win Rate Lab</div>
        <p className="mt-1 max-w-3xl text-[19px] font-semibold leading-snug">{r?.status === "ready" ? (proven > 0 ? `${proven} dari ${r.results.length} setup terbukti menguntungkan setelah diuji pada data yang belum pernah dilihat.` : `Belum ada setup dari ${r.results.length} yang terbukti menguntungkan. Itu hasil yang normal dan jujur.`) : "Menguji setup teknikal secara jujur."}</p>
        <p className="mt-2 max-w-3xl text-[13px] leading-relaxed text-fg-dim">Tidak ada win rate 100% dan tidak ada strategi yang tidak mungkin salah; klaim itu biasanya hasil uji pada data lama. Alat ini mengukur yang nyata: seberapa sering menang (dengan batas bawah statistik), untung-rugi rata-rata setelah biaya, dan seberapa dalam modal bisa turun.</p>
        <div className="mt-3 flex flex-wrap gap-2 text-[11.5px] text-fg-dim"><span className="chip">Uji pada data di luar sampel</span><span className="chip">Sudah termasuk biaya</span><span className="chip">Koreksi banyak uji</span>{r?.status === "ready" && (r as { at?: number }).at && <span className="chip">Backtest dihitung sekali pada {new Date((r as { at?: number }).at!).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" })}, sinyal hari ini tetap diperbarui</span>}</div>
      </div>
      {!r && <Notice>Memuat...</Notice>}{r?.status === "error" && <Notice error>{r.error}</Notice>}{r?.status === "building" && <Notice>Menyiapkan riwayat harga {r.progress.have}/{r.progress.need} saham. Halaman memperbarui diri.</Notice>}
      {r?.status === "ready" && (<>
        <div className="grid gap-3 lg:grid-cols-2">{r.results.map((x) => (
          <section key={x.id} className={`flex flex-col gap-3 rounded-2xl border bg-surface p-4 ${VC[x.verdict]}`}>
            <div className="flex items-start justify-between gap-2"><div><h3 className="text-[15px] font-semibold">{x.name}</h3><p className="text-[11.5px] text-fg-faint">{x.rule}</p></div><span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11.5px] font-medium ${VB[x.verdict] ?? "bg-raised"}`}>{VT[x.verdict] ?? x.verdict}</span></div>
            <div>
              <div className="mb-1 flex items-baseline justify-between"><span className="text-[12px] text-fg-dim">Seberapa sering menang (data uji)</span><span className="font-mono text-[22px] font-semibold">{pc(x.oos.winRate, 0)}</span></div>
              <WrBar wr={x.oos.winRate} lo={x.oos.wilsonLo} be={x.oos.breakEven} />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-canvas/50 px-3 py-2"><div className={`font-mono text-[17px] font-semibold ${tone(x.oos.expectancy)}`}>{pc(x.oos.expectancy, 2)}</div><div className="text-[11.5px] text-fg-dim">rata-rata per transaksi</div></div>
              <div className="rounded-xl bg-canvas/50 px-3 py-2"><div className="font-mono text-[17px] font-semibold">{x.oos.n}</div><div className="text-[11.5px] text-fg-dim">transaksi diuji</div></div>
              <div className="rounded-xl bg-canvas/50 px-3 py-2"><div className="font-mono text-[17px] font-semibold">{f2(x.oos.profitFactor)}</div><div className="text-[11.5px] text-fg-dim">profit factor</div></div>
            </div>
            <div className="rounded-xl bg-canvas/50 px-3 py-2 text-[12px] text-fg-dim"><div className="flex items-baseline justify-between gap-2"><span>Masuk sembarang hari (pembanding)</span><span className="font-mono">{pc(x.base.expectancy, 2)}</span></div><div className="mt-0.5 flex items-baseline justify-between gap-2"><span className="font-medium text-fg">Keunggulan setup di atas pembanding</span><span className={`font-mono font-semibold ${tone(x.excess)}`}>{x.excess >= 0 ? "+" : ""}{pc(x.excess, 2)}</span></div><div className="mt-0.5 text-[11px] text-fg-faint">{x.clusters} kelompok waktu independen pada data uji</div></div>
            <p className="text-[12.5px] leading-snug text-fg-dim">{x.reason}</p>
            <details className="text-[11.5px] text-fg-faint"><summary className="cursor-pointer hover:text-fg">Detail teknis</summary><ul className="mt-1 space-y-0.5"><li>Batas bawah win rate {pc(x.oos.wilsonLo, 0)}, titik impas {pc(x.oos.breakEven, 0)}</li><li>Rata-rata untung {pc(x.oos.avgWin, 1)}, rata-rata rugi {pc(x.oos.avgLoss, 1)}</li><li>Rentetan rugi terpanjang {x.oos.maxLossStreak}; data latih {x.ins.n} transaksi (WR {pc(x.ins.winRate, 0)})</li>{x.ruin && <li>Risiko 1% per transaksi: peluang modal turun 20% dalam 100 transaksi {pc(x.ruin.pDD20, 0)}, turun 30% {pc(x.ruin.pDD30, 0)}</li>}</ul></details>
          </section>))}</div>

        <section className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2"><div><h3 className="text-[14px] font-semibold">Setup yang menyala hari ini</h3><p className="text-[11.5px] text-fg-faint">Klik kode untuk membuka penilaian lengkap. Setup yang tidak terbukti hanya informasi, bukan sinyal.</p></div>{active.some((x) => x.verdict !== "edge terbukti") && <button className="btn" onClick={() => setShowAll((v) => !v)}>{showAll ? "Sembunyikan yang tidak terbukti" : "Tampilkan yang tidak terbukti"}</button>}</div>
          {(() => { const vis = active.filter((x) => showAll || x.verdict === "edge terbukti" || x.verdict === "indikasi lemah"); return vis.length === 0 ? <p className="mt-3 text-[12.5px] text-fg-dim">Tidak ada setup terbukti atau berindikasi yang menyala hari ini. Sistem tidak memaksa ide.</p> : <div className="mt-3 flex flex-col gap-3">{vis.map((x) => <div key={x.id} className="rounded-xl bg-canvas/40 p-3"><div className="mb-2 flex flex-wrap items-center gap-2"><span className="text-[13px] font-semibold">{x.name}</span><span className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${VB[x.verdict] ?? "bg-raised"}`}>{VT[x.verdict] ?? x.verdict}</span><span className="text-[11.5px] text-fg-faint">{x.triggersNow.length} saham</span></div><div className="flex flex-wrap gap-1.5">{x.triggersNow.slice(0, 40).map((c) => <button key={c} onClick={() => router.push(`/stocks?tab=nilai&kode=${c}`)} className="chip cursor-pointer hover:!border-tick hover:!text-tick">{c}</button>)}{x.triggersNow.length > 40 && <span className="text-[11.5px] text-fg-faint">+{x.triggersNow.length - 40} lagi</span>}</div></div>)}</div>; })()}
        </section>
        <Calc />
        <Panel title="Cara pengujian dan batasnya"><ul className="list-disc space-y-1 p-4 pl-8 text-[12.5px] text-fg-dim">{r.honesty.map((h) => <li key={h}>{h}</li>)}<li>"Terbukti menguntungkan" butuh: untung di data uji, lolos uji bootstrap dengan koreksi {r.results.length} setup, dan batas bawah win rate di atas titik impas. Hampir semua setup sederhana tidak lolos; itu hasil normal.</li><li>Transaksi dihitung lintas {r.stocks} saham, tanpa tumpang tindih per saham, dengan masuk di penutupan hari berikutnya setelah sinyal terbentuk.</li></ul></Panel></>)}
      {r?.status !== "ready" && <Calc />}
    </div>
  );
}
