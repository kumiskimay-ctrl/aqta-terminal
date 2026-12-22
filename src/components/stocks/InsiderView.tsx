"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Notice, Panel } from "@/components/ui";
import { big, tone } from "@/components/quant/fmt";
import type { InsiderOut } from "@/lib/stocks/insiderFlow";

type Resp = (InsiderOut & { empty: false; date: string; archiveDates: number; names: Record<string, string>; stance: Record<string, { stance: string; score: number }> }) | { empty: true };
const n0 = new Intl.NumberFormat("id-ID");
const rp = (v: number | null) => (v == null ? "–" : `${v < 0 ? "-" : ""}Rp${big(Math.abs(v))}`);
const ST: Record<string, string> = { "Condong positif": "text-up", "Condong negatif": "text-down", Netral: "text-fg-dim", "Data belum cukup": "text-warn" };
type View = "feed" | "saham" | "pemegang";

export function InsiderView() {
  const router = useRouter();
  const [d, setD] = useState<Resp | null>(null); const [err, setErr] = useState<string | null>(null);
  const [view, setView] = useState<View>("feed"); const [who, setWho] = useState<"" | "A" | "L">(""); const [act, setAct] = useState<"" | "BUY" | "SELL">("");
  useEffect(() => { let alive = true; fetch("/api/stocks/insider").then(async (r) => { if (r.status === 401) { window.location.href = "/login"; return; } const j = await r.json(); if (alive) setD(j); }).catch(() => alive && setErr("Tidak bisa menghubungi server.")); return () => { alive = false; }; }, []);
  const feed = useMemo(() => (d && !d.empty ? (d.events ?? []).filter((e) => (!who || e.status === who) && (!act || (act === "BUY" ? e.delta > 0 : e.delta < 0))).slice(0, 80) : []), [d, who, act]);
  if (err) return <Notice error>{err}</Notice>; if (!d) return <Notice>Memuat...</Notice>;
  if (d.empty) return <Notice>Data kepemilikan KSEI belum masuk. Data ini dikirim otomatis dari idx.co.id tiap sore oleh tugas terjadwal di laptop admin.</Notice>;
  const t = d.totals;
  const kpi: [string, string, string, string?][] = [["Beli (perkiraan)", rp(t.buy), `${(d.events ?? []).filter((e) => e.delta > 0).length} aksi`, "text-up"], ["Jual (perkiraan)", rp(t.sell), `${(d.events ?? []).filter((e) => e.delta < 0).length} aksi`, "text-down"], ["Bersih", rp(t.net), "beli − jual", tone(t.net)], ["Asing bersih", rp(t.foreignNet), "pemegang asing", tone(t.foreignNet)], ["Lokal bersih", rp(t.localNet), "pemegang lokal", tone(t.localNet)]];
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-2xl border border-line bg-gradient-to-br from-surface via-surface to-tick/10 p-5">
        <div className="text-[11.5px] text-fg-dim">Kesimpulan insider flow · data KSEI per {d.date}</div>
        <p className="text-[17px] font-semibold">{d.conclusion.headline}</p>
        <ul className="mt-1.5 space-y-1 text-[12.5px] text-fg-dim">{d.conclusion.points.map((p) => <li key={p}>• {p}</li>)}</ul>
      </div>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">{kpi.map(([k, v, s, c]) => <div key={k} className="rounded-2xl border border-line bg-surface px-3.5 py-3"><div className="text-[11.5px] text-fg-dim">{k}</div><div className={`font-mono text-[20px] font-semibold ${c ?? ""}`}>{v}</div><div className="text-[11.5px] text-fg-faint">{s}</div></div>)}</div>
      <div className="flex flex-wrap items-center gap-2">
        {([["feed", "Feed pergerakan"], ["saham", "Per saham"], ["pemegang", "Per pemegang"]] as const).map(([id, nm]) => <button key={id} className={`chip cursor-pointer ${view === id ? "!border-tick !text-tick" : ""}`} onClick={() => setView(id)}>{nm}</button>)}
        {view === "feed" && <><span className="mx-1 text-fg-faint">|</span>
          {([["", "Semua"], ["A", "Asing"], ["L", "Lokal"]] as const).map(([id, nm]) => <button key={id} className={`chip cursor-pointer ${who === id ? "!border-tick !text-tick" : ""}`} onClick={() => setWho(id)}>{nm}</button>)}
          {([["", "Beli+Jual"], ["BUY", "Beli"], ["SELL", "Jual"]] as const).map(([id, nm]) => <button key={id} className={`chip cursor-pointer ${act === id ? "!border-tick !text-tick" : ""}`} onClick={() => setAct(id)}>{nm}</button>)}</>}
      </div>
      {view === "feed" && (
        <Panel title="Feed pergerakan pemegang >5%" meta={`${feed.length} teratas menurut nilai`}>
          <ul className="divide-y divide-line/60">{feed.map((e, i) => {
            const st = d.stance[e.code];
            return (
              <li key={i} onClick={() => router.push(`/stocks?tab=nilai&kode=${e.code}`)} className="grid cursor-pointer gap-1 px-4 py-2.5 hover:bg-raised/40 sm:grid-cols-[84px_1fr_auto]">
                <div><span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${e.delta > 0 ? "bg-up/15 text-up" : "bg-down/15 text-down"}`}>{e.action}</span><div className="mt-1 text-[15px] font-semibold">{e.code}</div></div>
                <div className="min-w-0 text-[12.5px]"><div className="truncate">{e.holder} <span className="text-[11px] text-fg-faint">{e.status === "A" ? "asing" : e.status === "L" ? "lokal" : ""}</span></div>
                  <div className="font-mono text-[11.5px] text-fg-dim">{n0.format(e.prevSh)} → {n0.format(e.curSh)} lembar{e.prevPct != null && e.curPct != null ? ` · ${e.prevPct.toFixed(2)}% → ${e.curPct.toFixed(2)}%` : ""}</div>
                  {st && <div className="text-[11.5px]">Penilaian sistem: <span className={ST[st.stance]}>{st.stance}</span> <span className="text-fg-faint">({st.score}/100)</span></div>}</div>
                <div className={`text-right font-mono text-[14px] ${tone(e.estValue)}`}>{rp(e.estValue)}<div className="text-[11px] text-fg-faint">{n0.format(Math.abs(e.delta))} lembar</div></div>
              </li>);
          })}</ul>
        </Panel>)}
      {view === "saham" && (
        <Panel title="Aliran bersih per saham" meta="urut nilai absolut"><div className="overflow-x-auto"><table className="w-full min-w-[520px] text-[12.5px]"><thead className="text-fg-dim"><tr className="text-left"><th className="px-4 py-1.5 font-normal">Saham</th><th className="text-right font-normal">Bersih</th><th className="text-right font-normal">Pembeli</th><th className="text-right font-normal">Penjual</th><th className="pr-4 font-normal">Catatan</th></tr></thead>
          <tbody>{d.byStock.slice(0, 60).map((s) => <tr key={s.code} onClick={() => router.push(`/stocks?tab=nilai&kode=${s.code}`)} className="cursor-pointer border-t border-line/60 hover:bg-raised/40"><td className="px-4 py-1.5"><span className="font-semibold">{s.code}</span> <span className="text-[11px] text-fg-faint">{(d.names[s.code] ?? "").slice(0, 24)}</span></td><td className={`text-right font-mono ${tone(s.netValue)}`}>{rp(s.netValue)}</td><td className="text-right font-mono">{s.buyers}</td><td className="text-right font-mono">{s.sellers}</td><td className="pr-4 text-[11.5px]">{s.cluster ? <span className="chip text-up">pembelian berkelompok</span> : ""}</td></tr>)}</tbody></table></div></Panel>)}
      {view === "pemegang" && (
        <Panel title="Pemegang paling aktif" meta="lintas saham"><ul className="divide-y divide-line/60">{d.byHolder.slice(0, 40).map((h) => <li key={h.holder} className="px-4 py-2 text-[12.5px]"><div className="flex justify-between gap-3"><span className="truncate font-medium">{h.holder} <span className="text-[11px] text-fg-faint">{h.status === "A" ? "asing" : h.status === "L" ? "lokal" : ""}</span></span><span className={`font-mono ${tone(h.netValue)}`}>{rp(h.netValue)}</span></div><div className="text-[11.5px] text-fg-dim">{h.stocks.slice(0, 8).map((s) => `${s.code} ${s.delta > 0 ? "+" : "−"}${big(Math.abs(s.delta))}`).join(" · ")}</div></li>)}</ul></Panel>)}
      <Notice>Sumber: KSEI via idx.co.id, hanya pemegang di atas 5% dan saham tanpa warkat. Nilai = selisih lembar × harga sekarang (bukan harga transaksi). Transaksi insider di bawah 5% dan direksi/komisaris dilaporkan ke OJK dan tidak tersedia gratis. Arsip harian baru sejak 18 Des 2026 ({d.archiveDates} tanggal).</Notice>
    </div>
  );
}
