"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Notice } from "@/components/ui";
import { big, tone } from "@/components/quant/fmt";
import type { InsEvent, InsiderOut } from "@/lib/stocks/insiderFlow";

type Resp = (InsiderOut & { empty: false; date: string; archiveDates: number; names: Record<string, string>; stance: Record<string, { stance: string; score: number }> }) | { empty: true };
const n0 = new Intl.NumberFormat("id-ID");
const rp = (v: number | null) => (v == null ? "–" : `${v < 0 ? "-" : ""}Rp${big(Math.abs(v))}`);
const STANCE: Record<string, string> = {
  "Condong positif": "border-up/40 bg-up/10 text-up",
  "Condong negatif": "border-down/40 bg-down/10 text-down",
  Netral: "border-line bg-raised text-fg-dim",
  "Data belum cukup": "border-warn/40 bg-warn/10 text-warn",
};
const ACTION: Record<InsEvent["action"], { label: string; cls: string }> = {
  BUY: { label: "Beli", cls: "bg-up/15 text-up" },
  BARU: { label: "Baru masuk", cls: "bg-up/15 text-up" },
  SELL: { label: "Jual", cls: "bg-down/15 text-down" },
};
type View = "peta" | "feed" | "saham" | "pemegang";
type Sel = { type: "stock" | "holder"; id: string } | null;

/** Segmen pilihan satu-dari-banyak dengan tampilan pil. */
function Segmented<T extends string>({ options, value, onChange }: { options: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-full border border-line bg-panel p-0.5" role="tablist">
      {options.map(([id, label]) => (
        <button
          key={id || "all"}
          type="button"
          role="tab"
          aria-selected={value === id}
          onClick={() => onChange(id)}
          className={`rounded-full px-3 py-1 text-[12px] whitespace-nowrap transition ${value === id ? "bg-tick font-semibold text-canvas" : "text-fg-dim hover:bg-raised hover:text-fg"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function Origin({ status }: { status: "A" | "L" | "" }) {
  if (!status) return null;
  return (
    <span className={`rounded-full border px-1.5 py-px text-[10.5px] ${status === "A" ? "border-wallet/40 text-wallet" : "border-line text-fg-faint"}`}>
      {status === "A" ? "asing" : "lokal"}
    </span>
  );
}

/** Batang dua sisi dari tengah: hijau ke kanan untuk bersih beli, merah ke kiri untuk bersih jual. */
function NetBar({ value, max }: { value: number; max: number }) {
  const w = max > 0 ? Math.min(50, (Math.abs(value) / max) * 50) : 0;
  return (
    <div className="relative h-1.5 w-full min-w-[96px] rounded-full bg-raised" aria-hidden>
      <div className="absolute inset-y-0 left-1/2 w-px bg-line-strong" />
      <div className={`absolute inset-y-0 rounded-full ${value >= 0 ? "left-1/2 bg-up" : "right-1/2 bg-down"}`} style={{ width: `${w}%` }} />
    </div>
  );
}

function Kpi({ label, value, sub, cls = "" }: { label: string; value: string; sub: string; cls?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-panel px-4 py-3.5">
      <p className="text-[11.5px] tracking-wide text-fg-dim uppercase">{label}</p>
      <p className={`mt-1 truncate font-mono text-[21px] leading-tight font-semibold tracking-tight ${cls}`}>{value}</p>
      <p className="mt-0.5 text-[11.5px] text-fg-faint">{sub}</p>
    </div>
  );
}

function Card({ title, meta, children }: { title: string; meta?: string; children: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-panel">
      <header className="flex items-baseline justify-between gap-3 border-b border-line/70 px-5 py-3.5">
        <h3 className="text-[14px] font-semibold">{title}</h3>
        {meta && <span className="text-[11.5px] text-fg-dim">{meta}</span>}
      </header>
      {children}
    </section>
  );
}

export function InsiderView() {
  const router = useRouter();
  const [d, setD] = useState<Resp | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [view, setView] = useState<View>("peta");
  const [sel, setSel] = useState<Sel>(null);
  const [q, setQ] = useState("");
  const [who, setWho] = useState<"" | "A" | "L">("");
  const [act, setAct] = useState<"" | "BUY" | "SELL">("");

  useEffect(() => {
    let alive = true;
    fetch("/api/stocks/insider")
      .then(async (r) => {
        if (r.status === 401) { window.location.href = "/login"; return; }
        const j = await r.json();
        if (alive) setD(j);
      })
      .catch(() => alive && setErr("Tidak bisa menghubungi server."));
    return () => { alive = false; };
  }, []);

  const feed = useMemo(
    () => (d && !d.empty ? (d.events ?? []).filter((e) => (!who || e.status === who) && (!act || (act === "BUY" ? e.delta > 0 : e.delta < 0)) && (!q.trim() || e.code.includes(q.trim().toUpperCase()) || e.holder.toUpperCase().includes(q.trim().toUpperCase()))).slice(0, 80) : []),
    [d, who, act, q],
  );

  if (err) return <Notice error>{err}</Notice>;
  if (!d) return <Notice>Memuat…</Notice>;
  if (d.empty) return <Notice>Data kepemilikan KSEI belum masuk. Data ini dikirim otomatis dari idx.co.id tiap sore oleh tugas terjadwal di laptop admin.</Notice>;

  const t = d.totals;
  const buys = (d.events ?? []).filter((e) => e.delta > 0).length;
  const sells = (d.events ?? []).filter((e) => e.delta < 0).length;
  const total = t.buy + Math.abs(t.sell);
  const buyShare = total > 0 ? (t.buy / total) * 100 : 50;
  const maxStock = Math.max(1, ...d.byStock.slice(0, 60).map((s) => Math.abs(s.netValue)));
  const go = (code: string) => router.push(`/stocks?tab=nilai&kode=${code}`);
  const tilt = t.net > 0 ? "from-up/15" : t.net < 0 ? "from-down/15" : "from-raised";

  return (
    <div className="flex flex-col gap-4">
      <div className={`rounded-3xl border border-line bg-gradient-to-br ${tilt} via-panel to-panel p-6`}>
        <p className="text-[11.5px] tracking-wide text-fg-dim uppercase">Kesimpulan insider flow · data KSEI per {d.date}</p>
        <p className="mt-1.5 text-[20px] leading-snug font-semibold">{d.conclusion.headline}</p>
        <ul className="mt-3 grid gap-x-8 gap-y-1.5 text-[12.5px] text-fg-dim md:grid-cols-2">
          {d.conclusion.points.map((p) => (
            <li key={p} className="flex gap-2"><span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-tick" />{p}</li>
          ))}
        </ul>
        <div className="mt-5">
          <div className="flex h-2 overflow-hidden rounded-full bg-raised" aria-hidden>
            <div className="bg-up" style={{ width: `${buyShare}%` }} />
            <div className="bg-down" style={{ width: `${100 - buyShare}%` }} />
          </div>
          <div className="mt-1.5 flex justify-between text-[11.5px]">
            <span className="text-up">Beli {rp(t.buy)} · {buys} aksi</span>
            <span className="text-down">Jual {rp(Math.abs(t.sell))} · {sells} aksi</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Bersih" value={rp(t.net)} sub="beli dikurangi jual" cls={tone(t.net)} />
        <Kpi label="Asing bersih" value={rp(t.foreignNet)} sub="pemegang asing" cls={tone(t.foreignNet)} />
        <Kpi label="Lokal bersih" value={rp(t.localNet)} sub="pemegang lokal" cls={tone(t.localNet)} />
        <Kpi label="Cakupan" value={`${t.stocks} saham`} sub={`${t.holders} pemegang · ${t.events} pergerakan`} />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Segmented options={[["peta", "Peta aliran"], ["feed", "Feed pergerakan"], ["saham", "Per saham"], ["pemegang", "Per pemegang"]] as const} value={view} onChange={setView} />
        {view === "feed" && (
          <>
            <Segmented options={[["", "Semua"], ["A", "Asing"], ["L", "Lokal"]] as const} value={who} onChange={setWho} />
            <Segmented options={[["", "Beli + jual"], ["BUY", "Beli"], ["SELL", "Jual"]] as const} value={act} onChange={setAct} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari kode atau pemegang" className="input h-8 w-52 text-[12px]" />
          </>
        )}
      </div>

      {view === "peta" && <Overview d={d} sel={sel} setSel={setSel} go={go} />}

      {view === "feed" && (
        <Card title="Pergerakan pemegang di atas 5%" meta={`${feed.length} teratas menurut nilai`}>
          {feed.length === 0 ? (
            <p className="px-5 py-8 text-center text-[13px] text-fg-dim">Tidak ada pergerakan untuk filter ini.</p>
          ) : (
            <ul className="divide-y divide-line/60">
              {feed.map((e, i) => {
                const st = d.stance[e.code];
                const a = ACTION[e.action];
                const pctMax = Math.max(e.prevPct ?? 0, e.curPct ?? 0, 0.01);
                return (
                  <li key={`${e.code}-${e.holder}-${i}`} onClick={() => go(e.code)} className="grid cursor-pointer gap-3 px-5 py-3.5 transition hover:bg-raised/50 sm:grid-cols-[96px_1fr_auto] sm:items-center">
                    <div className="flex items-center gap-2.5 sm:block">
                      <span className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${a.cls}`}>{a.label}</span>
                      <div className="text-[17px] leading-tight font-semibold sm:mt-1.5">{e.code}</div>
                    </div>
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex min-w-0 items-center gap-2 text-[13px]">
                        <span className="truncate font-medium">{e.holder}</span>
                        <Origin status={e.status} />
                      </div>
                      {e.prevPct != null && e.curPct != null && (
                        <div className="flex items-center gap-2.5 text-[11.5px] text-fg-dim">
                          <div className="relative h-1.5 w-28 shrink-0 rounded-full bg-raised" aria-hidden>
                            <div className="absolute inset-y-0 left-0 rounded-full bg-fg-faint/60" style={{ width: `${(e.prevPct / pctMax) * 100}%` }} />
                            <div className={`absolute inset-y-0 left-0 rounded-full opacity-80 ${e.delta > 0 ? "bg-up" : "bg-down"}`} style={{ width: `${(e.curPct / pctMax) * 100}%`, mixBlendMode: "screen" }} />
                          </div>
                          <span className="font-mono">{e.prevPct.toFixed(2)}% → {e.curPct.toFixed(2)}%</span>
                        </div>
                      )}
                      <div className="font-mono text-[11px] text-fg-faint">{n0.format(e.prevSh)} → {n0.format(e.curSh)} lembar</div>
                      {st && (
                        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] ${STANCE[st.stance] ?? STANCE.Netral}`}>
                          Penilaian sistem: {st.stance}<span className="opacity-60">{st.score}/100</span>
                        </span>
                      )}
                    </div>
                    <div className="text-left sm:text-right">
                      <div className={`font-mono text-[16px] font-semibold ${tone(e.estValue)}`}>{rp(e.estValue)}</div>
                      <div className="text-[11px] text-fg-faint">{n0.format(Math.abs(e.delta))} lembar</div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}

      {view === "saham" && (
        <Card title="Aliran bersih per saham" meta="urut nilai absolut">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-[13px]">
              <thead>
                <tr className="text-left text-[11.5px] tracking-wide text-fg-dim uppercase">
                  <th className="px-5 py-2.5 font-medium">Saham</th>
                  <th className="px-3 py-2.5 text-right font-medium">Bersih</th>
                  <th className="w-40 px-3 py-2.5 font-medium">Arah</th>
                  <th className="px-3 py-2.5 text-center font-medium">Pembeli</th>
                  <th className="px-3 py-2.5 text-center font-medium">Penjual</th>
                  <th className="px-5 py-2.5 font-medium">Catatan</th>
                </tr>
              </thead>
              <tbody>
                {d.byStock.slice(0, 60).map((s) => (
                  <tr key={s.code} onClick={() => go(s.code)} className="cursor-pointer border-t border-line/60 transition hover:bg-raised/50">
                    <td className="px-5 py-3">
                      <div className="font-semibold">{s.code}</div>
                      <div className="max-w-[220px] truncate text-[11.5px] text-fg-faint">{d.names[s.code] ?? ""}</div>
                    </td>
                    <td className={`px-3 py-3 text-right font-mono font-semibold ${tone(s.netValue)}`}>{rp(s.netValue)}</td>
                    <td className="px-3 py-3"><NetBar value={s.netValue} max={maxStock} /></td>
                    <td className="px-3 py-3 text-center"><span className={`inline-block min-w-7 rounded-full px-2 py-0.5 font-mono text-[12px] ${s.buyers > 0 ? "bg-up/12 text-up" : "text-fg-faint"}`}>{s.buyers}</span></td>
                    <td className="px-3 py-3 text-center"><span className={`inline-block min-w-7 rounded-full px-2 py-0.5 font-mono text-[12px] ${s.sellers > 0 ? "bg-down/12 text-down" : "text-fg-faint"}`}>{s.sellers}</span></td>
                    <td className="px-5 py-3">{s.cluster && <span className="rounded-full border border-up/40 bg-up/10 px-2 py-0.5 text-[11px] text-up">pembelian berkelompok</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {view === "pemegang" && (
        <Card title="Pemegang paling aktif" meta="lintas saham">
          <ul className="divide-y divide-line/60">
            {d.byHolder.slice(0, 40).map((h) => (
              <li key={h.holder} className="flex items-start gap-3.5 px-5 py-3.5">
                <div className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold ${h.status === "A" ? "bg-wallet/15 text-wallet" : "bg-raised text-fg-dim"}`} aria-hidden>
                  {h.holder.replace(/^PT\.?\s+/i, "").charAt(0)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2 text-[13.5px] font-medium">
                      <span className="truncate">{h.holder}</span>
                      <Origin status={h.status} />
                    </div>
                    <span className={`shrink-0 font-mono text-[15px] font-semibold ${tone(h.netValue)}`}>{rp(h.netValue)}</span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {h.stocks.slice(0, 8).map((s) => (
                      <button
                        key={s.code}
                        type="button"
                        onClick={() => go(s.code)}
                        className={`rounded-md border px-1.5 py-0.5 font-mono text-[11px] transition hover:brightness-125 ${s.delta > 0 ? "border-up/30 bg-up/10 text-up" : "border-down/30 bg-down/10 text-down"}`}
                      >
                        {s.code} {s.delta > 0 ? "+" : "−"}{big(Math.abs(s.delta))}
                      </button>
                    ))}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <p className="px-1 text-[11.5px] leading-relaxed text-fg-faint">
        Sumber: KSEI via idx.co.id, hanya pemegang di atas 5% dan saham tanpa warkat. Nilai = selisih lembar × harga sekarang (bukan harga transaksi). Transaksi insider di bawah 5% dan direksi/komisaris dilaporkan ke OJK dan tidak tersedia gratis. Arsip harian baru sejak 18 Des 2026 ({d.archiveDates} tanggal).
      </p>
    </div>
  );
}

const pick = (cur: Sel, next: NonNullable<Sel>): Sel => (cur && cur.type === next.type && cur.id === next.id ? null : next);
const ppTxt = (e: InsEvent) => (e.prevPct != null && e.curPct != null ? `${e.curPct - e.prevPct >= 0 ? "+" : "−"}${Math.abs(e.curPct - e.prevPct).toFixed(2)} poin` : "–");
const relTxt = (e: InsEvent) => (e.prevSh > 0 ? `${e.delta >= 0 ? "+" : "−"}${Math.abs((e.delta / e.prevSh) * 100).toFixed(1)}% dari posisi lama` : "posisi baru");

type Ok = Extract<Resp, { empty: false }>;

/** Ringkasan siapa yang bergerak, peta pemegang-saham, dan rincian untuk titik yang dipilih. */
function Overview({ d, sel, setSel, go }: { d: Ok; sel: Sel; setSel: (s: Sel) => void; go: (c: string) => void }) {
  const ev = d.events ?? [];
  const split = (st: "A" | "L") => {
    const list = ev.filter((e) => e.status === st);
    const buy = list.filter((e) => (e.estValue ?? 0) > 0).reduce((a, e) => a + (e.estValue ?? 0), 0);
    const sell = -list.filter((e) => (e.estValue ?? 0) < 0).reduce((a, e) => a + (e.estValue ?? 0), 0);
    return { buy, sell, n: list.length };
  };
  const A = split("A"), L = split("L");
  const topBuy = d.byStock.filter((s) => s.netValue > 0).slice(0, 5);
  const topSell = d.byStock.filter((s) => s.netValue < 0).sort((a, b) => a.netValue - b.netValue).slice(0, 5);
  const mx = Math.max(1, ...topBuy.map((s) => s.netValue), ...topSell.map((s) => Math.abs(s.netValue)));
  const totalAbs = ev.reduce((a, e) => a + Math.abs(e.estValue ?? 0), 0);
  const top5 = d.byHolder.slice(0, 5).reduce((a, h) => a + Math.abs(h.netValue), 0);
  const conc = totalAbs > 0 ? Math.min(100, (top5 / totalAbs) * 100) : 0;

  const Side = ({ title, a }: { title: string; a: { buy: number; sell: number; n: number } }) => {
    const tot = a.buy + a.sell;
    const share = tot > 0 ? (a.buy / tot) * 100 : 50;
    return (
      <div className="rounded-xl border border-line/70 bg-canvas/30 p-3.5">
        <div className="flex items-baseline justify-between"><p className="text-[13px] font-semibold">{title}</p><span className="text-[11.5px] text-fg-dim">{a.n} pergerakan</span></div>
        <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-raised"><span className="bg-up" style={{ width: `${share}%` }} /><span className="bg-down" style={{ width: `${100 - share}%` }} /></div>
        <div className="mt-1.5 flex justify-between font-mono text-[11.5px]"><span className="text-up">Beli {rp(a.buy)}</span><span className="text-down">Jual {rp(a.sell)}</span></div>
        <p className={`mt-1 text-[12px] font-semibold ${tone(a.buy - a.sell)}`}>Bersih {rp(a.buy - a.sell)}</p>
      </div>
    );
  };
  const List = ({ title, list, up }: { title: string; list: typeof topBuy; up: boolean }) => (
    <div className="rounded-xl border border-line/70 bg-canvas/30 p-3.5">
      <p className="mb-2 text-[13px] font-semibold">{title}</p>
      {list.length ? (
        <ul className="space-y-2">
          {list.map((s) => (
            <li key={s.code}>
              <button type="button" onClick={() => setSel(pick(sel, { type: "stock", id: s.code }))} className="block w-full text-left">
                <div className="flex items-baseline justify-between text-[12.5px]"><span className="font-semibold">{s.code}<span className="ml-2 font-normal text-fg-dim">{up ? `${s.buyers} pembeli` : `${s.sellers} penjual`}</span></span><span className={`font-mono ${up ? "text-up" : "text-down"}`}>{rp(s.netValue)}</span></div>
                <NetBar value={s.netValue} max={mx} />
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="text-[12.5px] text-fg-dim">Tidak ada.</p>}
    </div>
  );

  return (
    <>
      <Card title="Siapa yang bergerak" meta="asing vs lokal">
        <div className="grid gap-3 p-4 lg:grid-cols-4">
          <Side title="Pemegang asing" a={A} />
          <Side title="Pemegang lokal" a={L} />
          <List title="Akumulasi bersih terbesar" list={topBuy} up />
          <List title="Pengurangan bersih terbesar" list={topSell} up={false} />
        </div>
        <p className="border-t border-line/60 px-4 py-2.5 text-[12px] leading-relaxed text-fg-dim">
          5 pemegang teraktif menyumbang <b className="text-fg">{conc.toFixed(0)}%</b> dari seluruh nilai pergerakan. {conc >= 60 ? "Pergerakan terkonsentrasi pada segelintir pemegang, jadi satu keputusan besar bisa mengubah gambaran." : "Pergerakan tersebar di banyak pemegang."}
        </p>
      </Card>
      <FlowMap d={d} sel={sel} setSel={setSel} />
      <Detail d={d} sel={sel} setSel={setSel} go={go} />
    </>
  );
}

/** Peta dua kolom: pemegang di kiri, saham di kanan. Tebal garis = nilai; hijau = beli, merah = jual. */
function FlowMap({ d, sel, setSel }: { d: Ok; sel: Sel; setSel: (s: Sel) => void }) {
  const top = (d.events ?? []).filter((e) => e.estValue != null).slice(0, 16);
  const holders = [...new Set(top.map((e) => e.holder))];
  const stocks = [...new Set(top.map((e) => e.code))];
  const W = 760, rowH = 34, H = Math.max(holders.length, stocks.length) * rowH + 30;
  const yH = new Map(holders.map((h, i) => [h, 24 + i * ((H - 48) / Math.max(1, holders.length - 1 || 1))]));
  const yS = new Map(stocks.map((c, i) => [c, 24 + i * ((H - 48) / Math.max(1, stocks.length - 1 || 1))]));
  const max = Math.max(1, ...top.map((e) => Math.abs(e.estValue ?? 0)));
  const xl = 250, xr = W - 120;
  const status = new Map(top.map((e) => [e.holder, e.status]));
  const net = new Map(d.byStock.map((s) => [s.code, s.netValue]));
  const hit = (e: InsEvent) => !sel || (sel.type === "stock" ? e.code === sel.id : e.holder === sel.id);
  return (
    <Card title="Peta aliran pemegang ke saham" meta={`${top.length} pergerakan terbesar · klik nama untuk menyorot`}>
      <div className="p-3">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Peta aliran pemegang ke saham">
          {top.map((e, i) => {
            const y1 = yH.get(e.holder)!, y2 = yS.get(e.code)!;
            const col = (e.estValue ?? 0) >= 0 ? "#2fe08a" : "#ff5d73";
            return <path key={i} d={`M${xl},${y1} C${xl + 160},${y1} ${xr - 160},${y2} ${xr},${y2}`} fill="none" stroke={col} strokeWidth={1.5 + Math.sqrt(Math.abs(e.estValue ?? 0) / max) * 7} opacity={hit(e) ? 0.75 : 0.08} />;
          })}
          {holders.map((h) => {
            const on = !sel || (sel.type === "holder" && sel.id === h) || top.some((e) => e.holder === h && hit(e));
            return (
              <g key={h} className="cursor-pointer" onClick={() => setSel(pick(sel, { type: "holder", id: h }))} opacity={on ? 1 : 0.3}>
                <text x={xl - 14} y={yH.get(h)! + 4} textAnchor="end" fontSize="12" fill="currentColor" className={sel?.type === "holder" && sel.id === h ? "text-tick" : "text-fg"}>{h.replace(/^PT\.?\s+/i, "").slice(0, 30)}</text>
                <circle cx={xl} cy={yH.get(h)!} r={7} fill={status.get(h) === "A" ? "#38d4f5" : "#c792ea"} />
              </g>
            );
          })}
          {stocks.map((c) => {
            const on = !sel || (sel.type === "stock" && sel.id === c) || top.some((e) => e.code === c && hit(e));
            const n = net.get(c) ?? 0;
            return (
              <g key={c} className="cursor-pointer" onClick={() => setSel(pick(sel, { type: "stock", id: c }))} opacity={on ? 1 : 0.3}>
                <circle cx={xr} cy={yS.get(c)!} r={8} fill={n >= 0 ? "#2fe08a" : "#ff5d73"} stroke={sel?.type === "stock" && sel.id === c ? "#fff" : "none"} strokeWidth={2} />
                <text x={xr + 16} y={yS.get(c)! + 4} fontSize="13" fontWeight="700" fill="currentColor" className="text-fg">{c}</text>
              </g>
            );
          })}
          <text x={xl} y={12} textAnchor="end" fontSize="10.5" fill="currentColor" className="text-fg-faint">PEMEGANG</text>
          <text x={xr} y={12} fontSize="10.5" fill="currentColor" className="text-fg-faint">SAHAM</text>
        </svg>
        <div className="flex flex-wrap gap-x-5 gap-y-1 px-2 pt-1 text-[11.5px] text-fg-dim">
          <span><span className="mr-1.5 inline-block size-2.5 rounded-full" style={{ background: "#38d4f5" }} />pemegang asing</span>
          <span><span className="mr-1.5 inline-block size-2.5 rounded-full" style={{ background: "#c792ea" }} />pemegang lokal</span>
          <span className="text-up">━ beli</span><span className="text-down">━ jual</span>
          <span>garis makin tebal = nilai makin besar; titik saham hijau/merah = bersih beli/jual</span>
        </div>
      </div>
    </Card>
  );
}

/** Rincian lengkap untuk saham atau pemegang yang dipilih; bila belum memilih, penjelasan cara membaca. */
function Detail({ d, sel, setSel, go }: { d: Ok; sel: Sel; setSel: (s: Sel) => void; go: (c: string) => void }) {
  if (!sel) {
    return (
      <Card title="Cara membaca halaman ini">
        <ul className="space-y-2 p-4 text-[12.5px] leading-relaxed text-fg-dim">
          <li>• <b className="text-fg">Apa ini?</b> Perubahan jumlah saham yang dipegang investor besar (di atas 5%), dibandingkan dengan data bulan sebelumnya. Sumbernya KSEI.</li>
          <li>• <b className="text-fg">Cara pakai:</b> klik nama pemegang atau kode saham di peta untuk melihat rincian lengkapnya di sini.</li>
          <li>• <b className="text-fg">Pembelian berkelompok</b> berarti dua pemegang besar atau lebih menambah posisi di saham yang sama tanpa ada yang menjual. Ini lebih bermakna daripada satu pembelian.</li>
          <li>• <b className="text-fg">Batasan:</b> nilai adalah perkiraan (selisih lembar × harga sekarang), bukan harga transaksi. Data berubah bulanan, jadi ini bukan sinyal jangka pendek. Pergerakan dengan pemegang yang sama bisa berupa pindah rekening, bukan beli atau jual sungguhan.</li>
        </ul>
      </Card>
    );
  }
  const isStock = sel.type === "stock";
  const list = (d.events ?? []).filter((e) => (isStock ? e.code === sel.id : e.holder === sel.id));
  const buy = list.filter((e) => (e.estValue ?? 0) > 0).reduce((a, e) => a + (e.estValue ?? 0), 0);
  const sell = -list.filter((e) => (e.estValue ?? 0) < 0).reduce((a, e) => a + (e.estValue ?? 0), 0);
  const agg = isStock ? d.byStock.find((s) => s.code === sel.id) : null;
  const st = isStock ? d.stance[sel.id] : null;
  return (
    <Card title={isStock ? `${sel.id} · ${d.names[sel.id] ?? ""}` : sel.id} meta={`${list.length} pergerakan`}>
      <div className="space-y-4 p-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi label="Bersih" value={rp(buy - sell)} sub="beli dikurangi jual" cls={tone(buy - sell)} />
          <Kpi label="Total beli" value={rp(buy)} sub={isStock ? `${agg?.buyers ?? 0} pemegang menambah` : "nilai perkiraan"} cls="text-up" />
          <Kpi label="Total jual" value={rp(sell)} sub={isStock ? `${agg?.sellers ?? 0} pemegang mengurangi` : "nilai perkiraan"} cls="text-down" />
          <Kpi label={isStock ? "Pola" : "Jangkauan"} value={isStock ? (agg?.cluster ? "Berkelompok" : "Biasa") : `${new Set(list.map((e) => e.code)).size} saham`} sub={isStock ? (agg?.cluster ? "≥2 pemegang beli, tak ada yang jual" : "tidak ada pola khusus") : "yang berubah posisinya"} />
        </div>
        {st && <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] ${STANCE[st.stance] ?? STANCE.Netral}`}>Penilaian sistem untuk {sel.id}: {st.stance} <span className="opacity-60">{st.score}/100</span></span>}
        <div className="overflow-x-auto rounded-xl border border-line/70">
          <table className="w-full min-w-[640px] text-[12.5px]">
            <thead className="bg-raised/40 text-left text-[11.5px] text-fg-dim"><tr><th className="px-3 py-2 font-medium">{isStock ? "Pemegang" : "Saham"}</th><th className="px-3 py-2 font-medium">Aksi</th><th className="px-3 py-2 font-medium">Kepemilikan</th><th className="px-3 py-2 font-medium">Perubahan</th><th className="px-3 py-2 text-right font-medium">Lembar</th><th className="px-3 py-2 text-right font-medium">Nilai perkiraan</th></tr></thead>
            <tbody>
              {list.map((e, i) => (
                <tr key={i} className="border-t border-line/60 align-top">
                  <td className="px-3 py-2"><div className="font-medium">{isStock ? e.holder : e.code}</div><div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-fg-faint">{isStock && <Origin status={e.status} />}{e.domicile && <span>{e.domicile}</span>}</div></td>
                  <td className="px-3 py-2"><span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${ACTION[e.action].cls}`}>{ACTION[e.action].label}</span></td>
                  <td className="px-3 py-2 font-mono text-[12px]">{e.prevPct != null && e.curPct != null ? `${e.prevPct.toFixed(2)}% → ${e.curPct.toFixed(2)}%` : "–"}<div className="text-[11px] text-fg-faint">{n0.format(e.prevSh)} → {n0.format(e.curSh)}</div></td>
                  <td className="px-3 py-2 text-[12px]"><span className={tone(e.delta)}>{ppTxt(e)}</span><div className="text-[11px] text-fg-faint">{relTxt(e)}</div></td>
                  <td className={`px-3 py-2 text-right font-mono ${tone(e.delta)}`}>{e.delta > 0 ? "+" : "−"}{n0.format(Math.abs(e.delta))}</td>
                  <td className={`px-3 py-2 text-right font-mono font-semibold ${tone(e.estValue)}`}>{rp(e.estValue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap gap-2">
          {isStock && <button className="btn" onClick={() => go(sel.id)}>Buka penilaian {sel.id}</button>}
          {!isStock && [...new Set(list.map((e) => e.code))].slice(0, 6).map((c) => <button key={c} className="btn" onClick={() => setSel({ type: "stock", id: c })}>Lihat {c}</button>)}
          <button className="btn" onClick={() => setSel(null)}>Tutup rincian</button>
        </div>
      </div>
    </Card>
  );
}
