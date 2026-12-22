"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Notice, Panel } from "@/components/ui";
import { f2, pc, tone } from "@/components/quant/fmt";
import { breakEvenWinRate, positionSize, wilson, type SetupResult } from "@/lib/stocks/winRateLab";

type Resp = { status: "ready"; stocks: number; results: SetupResult[]; honesty: string[]; cfg: { hold: number; stop: number; cost: number } } | { status: "building"; progress: { have: number; need: number } } | { status: "error"; error: string };
const VC: Record<string, string> = { "edge terbukti": "border-up/50 bg-up/10 text-up", "indikasi lemah": "border-warn/50 bg-warn/10 text-warn", "tidak ada edge": "border-down/50 bg-down/10 text-down", "sampel kurang": "border-line bg-surface text-fg-dim" };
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

export function WinRateView() {
  const router = useRouter();
  const [r, setR] = useState<Resp | null>(null);
  useEffect(() => { let alive = true; let t: ReturnType<typeof setTimeout>; const load = async () => { try { const res = await fetch("/api/stocks/winrate"); if (res.status === 401) { window.location.href = "/login"; return; } const b = (await res.json()) as Resp; if (!alive) return; setR(b); if (b.status === "building") t = setTimeout(load, 3000); } catch { if (alive) setR({ status: "error", error: "Tidak bisa menghubungi server." }); } }; load(); return () => { alive = false; clearTimeout(t); }; }, []);
  const now = useMemo(() => (r && r.status === "ready" ? r.results.flatMap((x) => x.triggersNow.map((c) => ({ code: c, setup: x.name, verdict: x.verdict, wr: x.oos.winRate, lo: x.oos.wilsonLo, exp: x.oos.expectancy }))).sort((a, b) => b.exp - a.exp) : []), [r]);
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-xl border border-warn/50 bg-warn/10 p-4 text-[13px]"><p className="font-semibold text-warn">Tidak ada win rate 100%, dan tidak ada strategi yang "tidak mungkin salah".</p><p className="mt-1 text-fg-dim">Klaim seperti itu hampir selalu hasil uji pada data lama atau penipuan. Yang bisa diukur jujur: win rate sebenarnya (dengan batas bawah statistik), untung-rugi rata-rata, ekspektasi bersih biaya, dan seberapa besar kemungkinan modal tergerus. Alat ini mengukur itu, lalu menolak setup yang tidak lolos uji.</p></div>
      {!r && <Notice>Memuat...</Notice>}{r?.status === "error" && <Notice error>{r.error}</Notice>}{r?.status === "building" && <Notice>Menyiapkan riwayat harga {r.progress.have}/{r.progress.need} saham. Halaman memperbarui diri.</Notice>}
      {r?.status === "ready" && (<>
        <div className="grid gap-3 lg:grid-cols-2">{r.results.map((x) => (
          <div key={x.id} className={`rounded-xl border p-4 ${VC[x.verdict]}`}>
            <div className="flex items-baseline justify-between gap-2"><span className="text-[15px] font-semibold">{x.name}</span><span className="text-[12px] font-semibold">{x.verdict}</span></div>
            <div className="text-[11.5px] opacity-80">{x.rule}</div>
            <div className="mt-2 grid grid-cols-3 gap-2 text-[12px] text-fg"><div><div className="text-fg-dim">Win rate luar-sampel</div><div className="font-mono text-[18px]">{pc(x.oos.winRate, 0)}</div><div className="text-[11px] text-fg-faint">batas bawah {pc(x.oos.wilsonLo, 0)} · impas {pc(x.oos.breakEven, 0)}</div></div><div><div className="text-fg-dim">Ekspektasi/transaksi</div><div className={`font-mono text-[18px] ${tone(x.oos.expectancy)}`}>{pc(x.oos.expectancy, 2)}</div><div className="text-[11px] text-fg-faint">untung {pc(x.oos.avgWin, 1)} · rugi {pc(x.oos.avgLoss, 1)}</div></div><div><div className="text-fg-dim">Transaksi</div><div className="font-mono text-[18px]">{x.oos.n}</div><div className="text-[11px] text-fg-faint">dalam-sampel {x.ins.n} (WR {pc(x.ins.winRate, 0)})</div></div></div>
            <p className="mt-2 text-[12px] text-fg-dim">{x.reason}</p>
            <p className="mt-1 text-[11.5px] text-fg-faint">Rentetan rugi terpanjang {x.oos.maxLossStreak} · profit factor {f2(x.oos.profitFactor)}{x.ruin ? ` · risiko 1%/transaksi: peluang turun ≥20% dalam 100 transaksi ${pc(x.ruin.pDD20, 0)}, ≥30% ${pc(x.ruin.pDD30, 0)}` : ""}</p>
          </div>))}</div>
        <Panel title="Setup yang sedang aktif hari ini" meta="hanya informasi; lihat vonis tiap setup di atas">
          {now.length === 0 ? <Notice>Tidak ada saham yang memicu setup hari ini.</Notice> : <div className="overflow-x-auto"><table className="w-full min-w-[520px] text-[12.5px]"><thead className="text-fg-dim"><tr className="text-left"><th className="px-4 py-1.5 font-normal">Saham</th><th className="font-normal">Setup</th><th className="font-normal">Vonis setup</th><th className="text-right font-normal">WR luar-sampel</th><th className="pr-4 text-right font-normal">Ekspektasi</th></tr></thead>
            <tbody>{now.slice(0, 60).map((x, i) => <tr key={i} onClick={() => router.push(`/stocks?tab=nilai&kode=${x.code}`)} className="cursor-pointer border-t border-line/60 hover:bg-raised/40"><td className="px-4 py-1.5 font-semibold">{x.code}</td><td>{x.setup}</td><td className="text-fg-dim">{x.verdict}</td><td className="text-right font-mono">{pc(x.wr, 0)}</td><td className={`pr-4 text-right font-mono ${tone(x.exp)}`}>{pc(x.exp, 2)}</td></tr>)}</tbody></table></div>}
          <p className="border-t border-line/60 px-4 py-2 text-[11.5px] text-fg-faint">Klik untuk membuka penilaian lengkap saham itu. Setup dengan vonis "tidak ada edge" tidak boleh dibaca sebagai sinyal.</p>
        </Panel>
        <Calc />
        <Panel title="Cara pengujian dan batasnya"><ul className="list-disc space-y-1 p-4 pl-8 text-[12.5px] text-fg-dim">{r.honesty.map((h) => <li key={h}>{h}</li>)}<li>"Edge terbukti" butuh: untung di luar-sampel, lolos uji bootstrap dengan koreksi {r.results.length} setup, dan batas bawah win rate di atas titik impas. Hampir semua setup sederhana tidak lolos; itu hasil normal.</li><li>Transaksi dihitung lintas {r.stocks} saham, tanpa tumpang tindih per saham, dengan masuk di penutupan sinyal.</li></ul></Panel></>)}
      {r?.status !== "ready" && <Calc />}
    </div>
  );
}
