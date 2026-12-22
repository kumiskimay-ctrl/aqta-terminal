"use client";

import { useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { LwChart, type SeriesSpec } from "@/components/LwChart";
import { sma } from "@/components/prochart/indicators";
import { Notice, Panel, useApi } from "@/components/ui";
import { unpackDay, type PackedDay } from "@/lib/stocks/flowAuto";
import type { BrokerDay } from "@/server/idxBrokerHistory";
import { AiButton } from "./AiResult";
import { rp, toneCls } from "./shared";
import { CodePicker } from "./useDetail";

type V = "transaksi" | "stalker" | "inventory";
const VIEWS: [V, string][] = [["transaksi", "Transaksi broker"], ["stalker", "Broker stalker"], ["inventory", "Inventory asing"]];
const chip = (on: boolean) => `chip cursor-pointer ${on ? "!border-tick !text-tick" : ""}`;
const secs = (d: string) => Date.parse(`${d}T00:00:00Z`) / 1000;
const pct = (x: number | null, d = 1) => (x == null || !Number.isFinite(x) ? "–" : `${x > 0 ? "+" : ""}${x.toFixed(d)}%`);
const lot = (n: number) => Math.round(n).toLocaleString("id-ID");
const dshort = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("id-ID", { day: "2-digit", month: "short", timeZone: "UTC" });

interface Series { id: string; name: string; value: (number | null)[]; volume: (number | null)[]; freq: (number | null)[]; share: (number | null)[]; rank: (number | null)[] }

function build(days: BrokerDay[]): { byId: Map<string, Series>; totals: number[] } {
  const byId = new Map<string, Series>();
  const totals = days.map((d) => d.b.reduce((a, x) => a + x[2], 0));
  days.forEach((d, i) => {
    const ranked = [...d.b].sort((a, b) => b[2] - a[2]);
    ranked.forEach(([id, name, value, volume, freq], r) => {
      let s = byId.get(id);
      if (!s) { s = { id, name, value: days.map(() => null), volume: days.map(() => null), freq: days.map(() => null), share: days.map(() => null), rank: days.map(() => null) }; byId.set(id, s); }
      s.name = name;
      s.value[i] = value; s.volume[i] = volume; s.freq[i] = freq; s.share[i] = (value / totals[i]) * 100; s.rank[i] = r + 1;
    });
  });
  return { byId, totals };
}
/** z-score hari ke-i terhadap hingga 20 hari sebelumnya (butuh ≥5 hari). */
function zscore(v: (number | null)[], i: number): number | null {
  const prev = v.slice(Math.max(0, i - 20), i).filter((x): x is number => x != null);
  const cur = v[i];
  if (prev.length < 5 || cur == null) return null;
  const m = prev.reduce((a, b) => a + b, 0) / prev.length;
  const sd = Math.sqrt(prev.reduce((a, b) => a + (b - m) ** 2, 0) / prev.length);
  return sd > 0 ? (cur - m) / sd : null;
}

export function BrokerView() {
  const params = useSearchParams();
  const router = useRouter();
  const v = (VIEWS.find(([id]) => id === params.get("v"))?.[0] ?? "transaksi") as V;
  const go = (q: Record<string, string>) => { const u = new URLSearchParams({ tab: "broker", v, ...(params.get("kode") ? { kode: params.get("kode")! } : {}), ...(params.get("b") ? { b: params.get("b")! } : {}), ...q }); router.replace(`/stocks?${u}`, { scroll: false }); };
  const brk = useApi<{ days: BrokerDay[] }>("/api/stocks/brokers", 30 * 60_000);
  const flow = useApi<{ days: PackedDay[] }>("/api/stocks/flow", 30 * 60_000);
  const days = brk.data?.days ?? [];
  const model = useMemo(() => build(days), [days]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {VIEWS.map(([id, label]) => <button key={id} onClick={() => go({ v: id })} className={chip(v === id)}>{label}</button>)}
        <span className="ml-auto"><AiButton body={{ kind: "volume" }} label="Interpretasi AI" /></span>
      </div>
      {v === "transaksi" && <Transaksi days={days} model={model} loading={brk.loading && !brk.data} onPick={(b) => go({ v: "stalker", b })} />}
      {v === "stalker" && <Stalker days={days} model={model} id={(params.get("b") ?? "").toUpperCase()} onPick={(b) => go({ b })} />}
      {v === "inventory" && <Inventory flow={flow.data?.days ?? null} loading={flow.loading && !flow.data} code={(params.get("kode") ?? "").toUpperCase()} onPick={(c) => go({ kode: c })} />}
      <p className="px-1 text-[12px] text-fg-faint">Sumber: Ringkasan Broker dan Ringkasan Saham di idx.co.id, dikirim otomatis setelah penutupan. IDX tidak menerbitkan rincian broker per saham secara gratis, jadi di sini tidak ada klaim "broker X menumpuk saham Y".</p>
    </div>
  );
}

function Transaksi({ days, model, loading, onPick }: { days: BrokerDay[]; model: ReturnType<typeof build>; loading: boolean; onPick: (id: string) => void }) {
  const params = useSearchParams();
  const router = useRouter();
  if (!days.length) return <Panel title="Transaksi broker"><Notice>{loading ? "Memuat riwayat broker..." : "Riwayat broker belum terisi. Data masuk otomatis setiap sore dari kolektor, tanpa langkah dari pengguna."}</Notice></Panel>;
  const i = Math.max(0, Math.min(days.length - 1, params.get("t") ? days.findIndex((d) => d.date === params.get("t")) : days.length - 1));
  const idx = i < 0 ? days.length - 1 : i;
  const total = model.totals[idx];
  const rows = [...model.byId.values()].filter((s) => s.value[idx] != null).sort((a, b) => (b.value[idx] as number) - (a.value[idx] as number));
  const top5 = rows.slice(0, 5).reduce((a, s) => a + (s.share[idx] as number), 0);
  const hhi = rows.reduce((a, s) => a + (s.share[idx] as number) ** 2, 0);
  const prevTotal = idx > 0 ? model.totals[idx - 1] : null;
  const odd = rows.map((s) => ({ s, z: zscore(s.value, idx) })).filter((x) => x.z != null && Math.abs(x.z as number) >= 2 && (x.s.share[idx] as number) >= 0.5).sort((a, b) => Math.abs(b.z as number) - Math.abs(a.z as number)).slice(0, 8);
  return (
    <>
      <Panel title="Transaksi broker" meta={`${days.length} hari tersimpan · ${days[idx].date}`}>
        <div className="flex flex-wrap gap-1.5 border-b border-line/60 px-4 py-2">
          {days.slice(-14).map((d) => <button key={d.date} onClick={() => router.replace(`/stocks?tab=broker&v=transaksi&t=${d.date}`, { scroll: false })} className={chip(d.date === days[idx].date)}>{dshort(d.date)}</button>)}
        </div>
        <div className="grid grid-cols-2 gap-2 p-4 sm:grid-cols-4">
          {[["Jumlah nilai semua broker", rp(total), prevTotal ? pct((total / prevTotal - 1) * 100) : ""], ["Broker aktif", String(rows.length), ""], ["Porsi 5 broker teratas", `${top5.toFixed(1)}%`, "dari total"], ["Konsentrasi (HHI)", Math.round(hhi).toString(), hhi < 1000 ? "tersebar" : hhi < 1800 ? "sedang" : "terkonsentrasi"]].map(([k, val, sub]) => (
            <div key={k} className="rounded-lg border border-line bg-canvas/40 p-3"><div className="text-[11.5px] text-fg-dim">{k}</div><div className="font-mono text-[17px] font-semibold">{val}</div><div className="text-[11.5px] text-fg-faint">{sub}</div></div>
          ))}
        </div>
        {odd.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-line/60 px-4 py-2 text-[12.5px]">
            <span className="text-fg-dim">Tak biasa hari ini:</span>
            {odd.map(({ s, z }) => <button key={s.id} onClick={() => onPick(s.id)} className="chip cursor-pointer" title={`${s.name}: z=${(z as number).toFixed(1)} terhadap 20 hari sebelumnya`}>{s.id} <span className={(z as number) > 0 ? "text-up" : "text-down"}>{(z as number) > 0 ? "▲" : "▼"}{Math.abs(z as number).toFixed(1)}σ</span></button>)}
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-[12.5px]">
            <thead className="text-fg-dim"><tr className="text-left"><th className="px-4 py-1.5 font-normal">#</th><th className="font-normal">Broker</th><th className="text-right font-normal">Nilai</th><th className="w-40 px-3 font-normal">Porsi</th><th className="text-right font-normal">Frekuensi</th><th className="text-right font-normal">Rata-rata/transaksi</th><th className="pr-4 text-right font-normal">vs kemarin</th></tr></thead>
            <tbody>
              {rows.slice(0, 30).map((s, r) => {
                const prev = idx > 0 ? s.value[idx - 1] : null;
                const ch = prev ? ((s.value[idx] as number) / prev - 1) * 100 : null;
                const dr = idx > 0 && s.rank[idx - 1] != null ? (s.rank[idx - 1] as number) - (r + 1) : 0;
                return (
                  <tr key={s.id} className="cursor-pointer border-t border-line/60 hover:bg-raised/40" onClick={() => onPick(s.id)} title={s.name}>
                    <td className="px-4 py-1.5 font-mono text-fg-dim">{r + 1}{dr !== 0 && <span className={dr > 0 ? "text-up" : "text-down"}> {dr > 0 ? "▲" : "▼"}{Math.abs(dr)}</span>}</td>
                    <td><span className="font-semibold">{s.id}</span> <span className="text-fg-dim">{s.name.slice(0, 26)}</span></td>
                    <td className="text-right font-mono">{rp(s.value[idx])}</td>
                    <td className="px-3"><div className="h-1.5 rounded-full bg-raised"><div className="h-full rounded-full bg-tick" style={{ width: `${Math.min(100, ((s.share[idx] as number) / (rows[0].share[idx] as number)) * 100)}%` }} /></div><span className="text-[11px] text-fg-faint">{(s.share[idx] as number).toFixed(1)}%</span></td>
                    <td className="text-right font-mono">{lot(s.freq[idx] ?? 0)}</td>
                    <td className="text-right font-mono">{s.freq[idx] ? rp((s.value[idx] as number) / (s.freq[idx] as number)) : "–"}</td>
                    <td className={`pr-4 text-right font-mono ${toneCls(ch)}`}>{pct(ch)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="border-t border-line/60 px-4 py-2 text-[11.5px] text-fg-faint">Angka per broker sesuai laporan IDX (belum dipisah beli dan jual). Klik baris untuk memantau broker itu.</p>
      </Panel>
    </>
  );
}

function Stalker({ days, model, id, onPick }: { days: BrokerDay[]; model: ReturnType<typeof build>; id: string; onPick: (id: string) => void }) {
  const last = days.length - 1;
  const top = useMemo(() => [...model.byId.values()].filter((s) => s.value[last] != null).sort((a, b) => (b.value[last] as number) - (a.value[last] as number)).slice(0, 16), [model, last]);
  const s = id ? model.byId.get(id) : undefined;
  const times = days.map((d) => secs(d.date));
  const series: SeriesSpec[] = useMemo(() => {
    if (!s) return [];
    const val = s.value.map((x) => x ?? 0);
    const ma = sma(val, 20);
    const pts = (a: (number | null)[]) => times.flatMap((t, i) => (a[i] == null ? [] : [{ time: t, value: a[i] as number }]));
    return [
      { kind: "histogram", data: times.map((t, i) => ({ time: t, value: val[i], color: (zscore(s.value, i) ?? 0) >= 2 ? "rgba(245,196,81,0.9)" : "rgba(76,201,240,0.55)" })), color: "#4cc9f0", title: "Nilai" },
      { kind: "line", data: pts(ma), color: "#c792ea", width: 2, title: "Rata-rata 20 hari" },
      { kind: "line", data: pts(s.share), color: "#2fe08a", width: 2, title: "Porsi pasar %", pane: 1 },
    ] as SeriesSpec[];
  }, [s, times]);
  if (!days.length) return <Panel title="Broker stalker"><Notice>Riwayat broker belum terisi.</Notice></Panel>;
  const z = s ? zscore(s.value, last) : null;
  const avg = (a: (number | null)[], from: number, to: number) => { const x = a.slice(from, to).filter((n): n is number => n != null); return x.length ? x.reduce((p, c) => p + c, 0) / x.length : null; };
  const w5 = s ? avg(s.value, last - 4, last + 1) : null;
  const p5 = s ? avg(s.value, last - 9, last - 4) : null;
  return (
    <>
      <Panel title="Pilih broker" meta="pantau pola aktivitas satu broker dari hari ke hari">
        <div className="space-y-2 p-4">
          <div className="flex flex-wrap gap-1.5">{top.map((t) => <button key={t.id} title={t.name} onClick={() => onPick(t.id)} className={chip(t.id === id)}>{t.id}</button>)}</div>
          <label className="block max-w-xs"><span className="mb-1 block text-[11.5px] text-fg-dim">Kode broker (2 huruf)</span>
            <input list="brk-ids" defaultValue={id} key={id} onChange={(e) => { const x = e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 2); if (x.length === 2 && model.byId.has(x)) onPick(x); }} placeholder="mis. YP" className="h-9 w-full rounded-lg border border-line-strong bg-canvas/60 px-2.5 font-mono text-[13px] uppercase outline-none focus:border-tick" />
            <datalist id="brk-ids">{[...model.byId.values()].map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</datalist>
          </label>
        </div>
      </Panel>
      {!s ? <Notice>{id ? `Broker ${id} tidak ada di data.` : "Pilih satu broker di atas."}</Notice> : (
        <>
          <Panel title={`${s.id} · ${s.name}`} meta={`${days.length} hari · ${dshort(days[0].date)} – ${dshort(days[last].date)}`}>
            <div className="grid grid-cols-2 gap-2 p-4 sm:grid-cols-5">
              {[["Nilai terakhir", rp(s.value[last])], ["Peringkat", s.rank[last] ? `#${s.rank[last]}` : "–"], ["Porsi pasar", s.share[last] != null ? `${(s.share[last] as number).toFixed(2)}%` : "–"], ["Rata-rata/transaksi", s.freq[last] ? rp((s.value[last] as number) / (s.freq[last] as number)) : "–"], ["Aktivitas vs 20 hari", z == null ? "–" : `${z > 0 ? "+" : ""}${z.toFixed(1)}σ`]].map(([k, val]) => (
                <div key={k} className="rounded-lg border border-line bg-canvas/40 p-3"><div className="text-[11.5px] text-fg-dim">{k}</div><div className={`font-mono text-[16px] font-semibold ${k === "Aktivitas vs 20 hari" && z != null ? (Math.abs(z) >= 2 ? "text-warn" : "") : ""}`}>{val}</div></div>
              ))}
            </div>
            <LwChart series={series} paneWeights={[3, 1.2]} className="h-[360px]" />
            <p className="border-t border-line/60 px-4 py-2 text-[12px] text-fg-dim">
              {w5 != null && p5 != null ? `Rata-rata 5 hari terakhir ${rp(w5)}, ${pct((w5 / p5 - 1) * 100)} dibanding 5 hari sebelumnya. ` : ""}
              Batang kuning = hari dengan aktivitas ≥2σ di atas 20 hari sebelumnya. Ini mengukur seberapa ramai broker itu, bukan arah beli atau jual.
            </p>
          </Panel>
          <Panel title="Riwayat harian" meta="terbaru di atas">
            <div className="max-h-[320px] overflow-auto">
              <table className="w-full text-[12.5px]"><thead className="sticky top-0 bg-surface text-fg-dim"><tr className="text-left"><th className="px-4 py-1.5 font-normal">Tanggal</th><th className="text-right font-normal">Nilai</th><th className="text-right font-normal">Porsi</th><th className="text-right font-normal">Peringkat</th><th className="text-right font-normal">Frekuensi</th><th className="pr-4 text-right font-normal">Sigma</th></tr></thead>
                <tbody>{[...days.keys()].reverse().map((i) => { const zz = zscore(s.value, i); return (
                  <tr key={days[i].date} className="border-t border-line/60"><td className="px-4 py-1.5">{days[i].date}</td><td className="text-right font-mono">{rp(s.value[i])}</td><td className="text-right font-mono">{s.share[i] != null ? `${(s.share[i] as number).toFixed(2)}%` : "–"}</td><td className="text-right font-mono">{s.rank[i] ?? "–"}</td><td className="text-right font-mono">{s.freq[i] != null ? lot(s.freq[i] as number) : "–"}</td><td className={`pr-4 text-right font-mono ${zz != null && Math.abs(zz) >= 2 ? "text-warn" : "text-fg-dim"}`}>{zz == null ? "–" : zz.toFixed(1)}</td></tr>); })}</tbody></table>
            </div>
          </Panel>
        </>
      )}
    </>
  );
}

interface Inv { code: string; dates: string[]; close: number[]; cum: number[]; net: number[]; netRp: number }

function Inventory({ flow, loading, code, onPick }: { flow: PackedDay[] | null; loading: boolean; code: string; onPick: (c: string) => void }) {
  const router = useRouter();
  const inv = useMemo(() => {
    const m = new Map<string, Inv>();
    (flow ?? []).forEach((pd) => {
      unpackDay(pd).rows.forEach((r) => {
        let x = m.get(r.code);
        if (!x) { x = { code: r.code, dates: [], close: [], cum: [], net: [], netRp: 0 }; m.set(r.code, x); }
        const n = r.fBuy - r.fSell;
        x.dates.push(pd.date); x.close.push(r.close); x.net.push(n); x.cum.push((x.cum[x.cum.length - 1] ?? 0) + n); x.netRp += n * r.close;
      });
    });
    return m;
  }, [flow]);
  const list = useMemo(() => [...inv.values()].filter((x) => x.dates.length >= 5), [inv]);
  const acc = useMemo(() => [...list].sort((a, b) => b.netRp - a.netRp).slice(0, 12), [list]);
  const dist = useMemo(() => [...list].sort((a, b) => a.netRp - b.netRp).slice(0, 12), [list]);
  const sel = inv.get(code || acc[0]?.code || "");
  if (!flow) return <Panel title="Inventory asing"><Notice>{loading ? "Memuat riwayat arus asing..." : "Riwayat arus asing belum tersedia."}</Notice></Panel>;
  const series: SeriesSpec[] = sel ? [
    { kind: "baseline", data: sel.dates.map((d, i) => ({ time: secs(d), value: sel.cum[i] })), base: 0, title: "Inventory asing (lembar)" },
    { kind: "line", data: sel.dates.map((d, i) => ({ time: secs(d), value: sel.close[i] })), color: "#f5c451", width: 2, title: "Harga", scale: "left" },
  ] : [];
  const Tbl = ({ rows, title }: { rows: Inv[]; title: string }) => (
    <Panel title={title} meta={`${flow.length} hari · perkiraan rupiah = net lembar × harga harian`}>
      <table className="w-full text-[12.5px]"><tbody>{rows.map((x) => (
        <tr key={x.code} onClick={() => onPick(x.code)} className={`cursor-pointer border-t border-line/60 first:border-0 hover:bg-raised/40 ${x.code === sel?.code ? "bg-raised/40" : ""}`}>
          <td className="px-4 py-1.5 font-semibold">{x.code}</td>
          <td className={`text-right font-mono ${toneCls(x.netRp)}`}>{x.netRp > 0 ? "+" : "−"}{rp(Math.abs(x.netRp))}</td>
          <td className="pr-4 text-right font-mono text-fg-dim">{x.cum[x.cum.length - 1] > 0 ? "+" : ""}{lot(x.cum[x.cum.length - 1])} lbr</td>
        </tr>))}</tbody></table>
    </Panel>
  );
  return (
    <>
      <div className="grid gap-3 lg:grid-cols-2"><Tbl rows={acc} title="Akumulasi asing terbesar" /><Tbl rows={dist} title="Distribusi asing terbesar" /></div>
      {sel && (
        <Panel title={`Inventory asing ${sel.code}`} meta={`kumulatif net beli asing sejak ${dshort(sel.dates[0])}`}>
          <div className="flex flex-wrap items-center gap-2 border-b border-line/60 px-4 py-2"><CodePicker value={sel.code} onChange={(c) => c && onPick(c)} label="Kode saham" />
            <button className="btn" onClick={() => router.push(`/stocks?tab=grafik&kode=${sel.code}`)}>Grafik</button>
            <button className="btn" onClick={() => router.push(`/stocks?tab=detail&kode=${sel.code}`)}>Detail</button></div>
          <LwChart series={series} leftScale className="h-[320px]" />
          <p className="border-t border-line/60 px-4 py-2 text-[12px] text-fg-dim">Naik = asing secara kolektif menambah posisi, turun = melepas. Ini gabungan seluruh investor asing di saham ini, bukan satu broker; dihitung dari beli dikurangi jual asing tiap hari.</p>
        </Panel>
      )}
    </>
  );
}
