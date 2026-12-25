"use client";

import { useMemo } from "react";
import { Notice, useApi } from "@/components/ui";
import { useLocal } from "@/lib/useLocal";
import { STYLES, STYLE_INFO, positionSize, type Levels, type Plan, type Style } from "@/lib/plan/engine";
import type { PlanData } from "@/app/api/plan/route";
import { ScoreBar, SignalChip, StyleTabs, priceFmt } from "./shared";

const pct = (x: number, d = 1) => `${x >= 0 ? "+" : ""}${x.toFixed(d)}%`;

/** Tangga harga: stop, zona masuk, harga sekarang, dan dua target pada satu skala. */
function Ladder({ l, price }: { l: Levels; price: number }) {
  // Label berselang atas/bawah agar tidak bertumpuk walau level berdekatan; zona risiko (merah) dan zona hasil (hijau) diberi warna.
  const pts = [
    { k: "Stop", v: l.stop, c: "text-down", dot: "bg-down" },
    { k: "Masuk", v: l.entryMid, c: "text-tick", dot: "bg-tick" },
    { k: "Harga kini", v: price, c: "text-fg", dot: "bg-fg" },
    { k: "Target 1", v: l.t1, c: "text-up", dot: "bg-up" },
    { k: "Target 2", v: l.t2, c: "text-up", dot: "bg-up" },
  ].sort((x, y) => x.v - y.v);
  const all = pts.map((p) => p.v).concat([l.entryLo, l.entryHi]);
  const lo = Math.min(...all), hi = Math.max(...all), span = hi - lo || 1;
  const at = (v: number) => 5 + ((v - lo) / span) * 90;
  const seg = (a: number, b: number) => ({ left: `${at(Math.min(a, b))}%`, width: `${Math.max(0.8, at(Math.max(a, b)) - at(Math.min(a, b)))}%` });
  const shift = (x: number) => (x < 9 ? "0%" : x > 91 ? "-100%" : "-50%");
  return (
    <div className="px-1 pb-1 pt-3">
      <div className="relative h-[104px]">
        <div className="absolute inset-x-0 top-1/2 h-2.5 -translate-y-1/2 rounded-full bg-raised" />
        <div className="absolute top-1/2 h-2.5 -translate-y-1/2 rounded-l-full bg-down/35" style={seg(l.stop, l.entryMid)} />
        <div className="absolute top-1/2 h-2.5 -translate-y-1/2 rounded-r-full bg-up/35" style={seg(l.entryMid, l.t2)} />
        <div className="absolute top-1/2 h-4 -translate-y-1/2 rounded-sm bg-tick/60" style={seg(l.entryLo, l.entryHi)} title="Zona masuk" />
        {pts.map((p, i) => {
          const x = at(p.v);
          const up = i % 2 === 0;
          return (
            <div key={p.k} className="absolute inset-y-0" style={{ left: `${x}%` }}>
              <span className={`absolute left-0 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-canvas ${p.dot}`} />
              <span className={`absolute left-0 w-px bg-line-strong ${up ? "bottom-1/2 h-4" : "top-1/2 h-4"}`} />
              <div className={`absolute left-0 whitespace-nowrap ${up ? "bottom-[calc(50%+1.1rem)]" : "top-[calc(50%+1.1rem)]"}`} style={{ transform: `translateX(${shift(x)})`, textAlign: x < 9 ? "left" : x > 91 ? "right" : "center" }}>
                <div className={`text-[11px] font-semibold ${p.c}`}>{p.k}</div>
                <div className="font-mono text-[11.5px] text-fg-dim">{priceFmt(p.v)}</div>
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] text-fg-faint">
        <span>{priceFmt(lo)}</span>
        <span className="flex items-center gap-3"><span className="flex items-center gap-1"><i className="inline-block h-2 w-3 rounded-sm bg-down/50" />risiko</span><span className="flex items-center gap-1"><i className="inline-block h-2 w-3 rounded-sm bg-tick/70" />zona masuk</span><span className="flex items-center gap-1"><i className="inline-block h-2 w-3 rounded-sm bg-up/50" />potensi hasil</span></span>
        <span>{priceFmt(hi)}</span>
      </div>
    </div>
  );
}

function Sizer({ l, market, liquidity }: { l: Levels; market: "stock" | "crypto"; liquidity: number | null }) {
  const [modal, setModal] = useLocal<string>(`aqta:plan:modal:${market}`, market === "stock" ? "50000000" : "1000");
  const [risk, setRisk] = useLocal<string>("aqta:plan:risk", "1");
  const lot = market === "stock" ? 100 : l.entryMid > 1000 ? 0.001 : l.entryMid > 10 ? 0.01 : 1;
  const r = useMemo(() => positionSize(Number(modal) || 0, Number(risk) || 0, l.entryMid, l.stop, lot, market === "stock" ? 0.004 : 0.001), [modal, risk, l, lot, market]);
  const unit = market === "stock" ? "Rp" : "$";
  // batas aman: posisi tidak lebih dari 1% nilai transaksi harian agar bisa keluar tanpa menggeser harga
  const cap = liquidity && liquidity > 0 ? liquidity * 0.01 : null;
  const overCap = !!(cap && r && r.cost > cap);
  const money = (x: number) => `${unit}${Math.round(x).toLocaleString("id-ID")}`;
  return (
    <div className="rounded-xl bg-canvas/50 p-3">
      <div className="mb-2 text-[12.5px] font-medium">Berapa yang dibeli? <span className="font-normal text-fg-dim">Hitung dari modal dan batas rugi yang kamu terima</span></div>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-[11.5px] text-fg-dim">Modal ({unit})<input className="input mt-1 w-full" inputMode="decimal" value={modal} onChange={(e) => setModal(e.target.value.replace(/[^0-9.]/g, ""))} /></label>
        <label className="text-[11.5px] text-fg-dim">Risiko maksimal (%)<input className="input mt-1 w-full" inputMode="decimal" value={risk} onChange={(e) => setRisk(e.target.value.replace(/[^0-9.]/g, ""))} /></label>
      </div>
      {r && r.qty > 0 ? (
        <p className="mt-2 text-[13px] leading-relaxed">
          Beli <b className="text-fg">{market === "stock" ? `${(r.qty / 100).toLocaleString("id-ID")} lot (${r.qty.toLocaleString("id-ID")} lembar)` : `${r.qty.toLocaleString("id-ID", { maximumFractionDigits: 4 })} unit`}</b> di sekitar {priceFmt(l.entryMid)}. Modal terpakai {money(r.cost)}. Kalau kena stop, rugi sekitar <b className="text-down">{money(r.maxLoss)}</b>{r.capped ? " (dibatasi oleh modal)" : ""}.
        </p>
      ) : <p className="mt-2 text-[12.5px] text-fg-faint">Isi modal dan risiko untuk melihat jumlah yang sesuai.</p>}
      {cap != null && <p className={`mt-1.5 text-[11.5px] leading-snug ${overCap ? "text-warn" : "text-fg-faint"}`}>Batas aman karena likuiditas: sekitar {money(cap)} (1% nilai transaksi harian).{overCap ? " Posisi di atas terlalu besar untuk pasar ini; kecilkan atau cicil beberapa hari." : ""}</p>}
    </div>
  );
}

const GROUP_COLOR: Record<string, string> = { Teknikal: "bg-tick", Fundamental: "bg-up", "Arus & pelaku": "bg-warn", "Struktur & risiko": "bg-down", Pasar: "bg-fg-dim", Derivatif: "bg-warn" };
const GROUP_ORDER = ["Fundamental", "Teknikal", "Arus & pelaku", "Pasar", "Derivatif", "Struktur & risiko"];

/** Bukti dikelompokkan, dengan komposisi skor menurut gaya yang dipilih. */
function Evidence({ p, style }: { p: Plan; style: Style }) {
  const mix = p.mix[style];
  const factors = p.byStyle?.[style]?.factors ?? p.factors;
  const groups = [...new Set(factors.map((f) => f.group ?? "Lainnya"))].sort((a, b) => GROUP_ORDER.indexOf(a) - GROUP_ORDER.indexOf(b));
  return (
    <div className="rounded-xl bg-canvas/50 p-3">
      <div className="mb-1 text-[12.5px] font-medium">Kenapa sinyal ini? <span className="font-normal text-fg-dim">Bobot menyesuaikan gaya {STYLE_INFO[style].label.toLowerCase()}</span></div>
      <div className="mb-3 flex h-2 overflow-hidden rounded-full bg-raised" role="img" aria-label="Komposisi bobot skor">
        {mix.map((m) => <span key={m.group} className={GROUP_COLOR[m.group] ?? "bg-fg-dim"} style={{ width: `${m.share * 100}%` }} title={`${m.group}: ${(m.share * 100).toFixed(0)}% bobot`} />)}
      </div>
      <div className="mb-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
        {mix.map((m) => <span key={m.group} className="inline-flex items-center gap-1 text-fg-dim"><i className={`inline-block h-2 w-2 rounded-sm ${GROUP_COLOR[m.group] ?? "bg-fg-dim"}`} />{m.group} {(m.share * 100).toFixed(0)}% <b className={m.score > 0.15 ? "text-up" : m.score < -0.15 ? "text-down" : "text-fg-dim"}>{m.score > 0.15 ? "naik" : m.score < -0.15 ? "turun" : "netral"}</b></span>)}
      </div>
      {groups.map((g) => (
        <div key={g} className="mb-2.5 last:mb-0">
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-fg-faint">{g}</div>
          <ul className="flex flex-col gap-1.5">
            {factors.filter((f) => (f.group ?? "Lainnya") === g).map((f) => (
              <li key={f.key} className="flex items-start gap-2 text-[12px]">
                <span className={`mt-0.5 w-12 shrink-0 rounded px-1.5 py-0.5 text-center text-[10.5px] font-semibold ${f.score > 0.15 ? "bg-up/15 text-up" : f.score < -0.15 ? "bg-down/15 text-down" : "bg-raised text-fg-dim"}`}>{f.score > 0.15 ? "Naik" : f.score < -0.15 ? "Turun" : "Netral"}</span>
                <span><b className="text-fg">{f.label}.</b> <span className="text-fg-dim">{f.note}</span></span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <p className="mt-2 text-[11.5px] text-fg-faint">Support: {p.support.length ? p.support.map(priceFmt).join(", ") : "–"} · Resistance: {p.resistance.length ? p.resistance.map(priceFmt).join(", ") : "–"}</p>
    </div>
  );
}

/** Ringkasan ketiga gaya berdampingan: tiap gaya membaca data dengan jendela waktu berbeda, jadi sinyalnya bisa berbeda. */
function StyleStrip({ p, style }: { p: Plan; style: Style }) {
  if (!p.byStyle) return null;
  return (
    <div className="grid gap-2 sm:grid-cols-3">
      {STYLES.map((st) => {
        const v = p.byStyle[st];
        return (
          <div key={st} className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${st === style ? "border-tick/50 bg-tick/10" : "border-line bg-surface/60"}`}>
            <div className="min-w-0"><div className="text-[12px] font-medium">{STYLE_INFO[st].label} <span className="text-[11px] font-normal text-fg-faint">{STYLE_INFO[st].horizon}</span></div><div className="text-[11px] text-fg-dim">Skor {v.score > 0 ? "+" : ""}{v.score} · keyakinan {v.confidence.toLowerCase()}</div></div>
            <SignalChip id={v.signal.id} label={v.signal.label} />
          </div>
        );
      })}
    </div>
  );
}

/** Sorotan di luar skor: peringatan, hal baik, dan konteks khusus (likuiditas, struktur pemilik, kualitas laporan, derivatif). */
function Highlights({ p }: { p: Plan }) {
  if (!p.notes.length) return null;
  const order = { warn: 0, good: 1, info: 2 } as const;
  const notes = [...p.notes].sort((a, b) => order[a.tone] - order[b.tone]);
  return (
    <div className="rounded-2xl border border-line bg-surface/70 p-4">
      <div className="mb-2 text-[12.5px] font-medium">Sorotan dan peringatan <span className="font-normal text-fg-dim">· di luar angka skor, tetap perlu dibaca</span></div>
      <ul className="flex flex-col gap-2">
        {notes.map((n, i) => (
          <li key={i} className="flex items-start gap-2 text-[12.5px] leading-snug">
            <span className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[10.5px] font-semibold ${n.tone === "warn" ? "bg-warn/15 text-warn" : n.tone === "good" ? "bg-up/15 text-up" : "bg-raised text-fg-dim"}`}>{n.tone === "warn" ? "Waspada" : n.tone === "good" ? "Positif" : "Info"}</span>
            <span className="text-fg-dim"><span className="text-fg-faint">{n.group} · </span>{n.text}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[11px] leading-snug text-fg-faint">Faktor non-teknikal memberi konteks dan penahan risiko. Di uji historis kami belum ada aturan yang terbukti punya edge, jadi anggap ini alat bantu menimbang, bukan jaminan.</p>
    </div>
  );
}

export function PlanView({ data, style }: { data: PlanData; style: Style }) {
  const p: Plan = data.plan;
  const v = p.byStyle?.[style] ?? { score: p.score, bias: p.bias, confidence: p.confidence, headline: p.headline, signal: p.signal, factors: p.factors };
  const l = p.plans[style];
  const sc = p.scenarios[style];
  const long = l.dir === "long";
  const notReady = !l.ready;
  return (
    <div className="flex flex-col gap-3">
      <StyleStrip p={p} style={style} />
      <div className="grid gap-3 lg:grid-cols-3">
        <div className="rounded-2xl border border-line bg-surface/70 p-4">
          <div className="text-[11.5px] uppercase tracking-wide text-fg-dim">1. Outlook · {STYLE_INFO[style].label}</div>
          <div className="mt-1 flex items-baseline gap-2"><span className={`text-[24px] font-semibold ${v.bias === "Naik" ? "text-up" : v.bias === "Turun" ? "text-down" : "text-warn"}`}>{v.bias === "Naik" ? "↗ Naik" : v.bias === "Turun" ? "↘ Turun" : "→ Menyamping"}</span><span className="text-[12px] text-fg-dim">keyakinan {v.confidence.toLowerCase()}</span></div>
          <div className="my-3"><ScoreBar score={v.score} /></div>
          <p className="text-[12.5px] leading-snug text-fg-dim">{v.headline}</p>
        </div>
        <div className="rounded-2xl border border-line bg-surface/70 p-4">
          <div className="text-[11.5px] uppercase tracking-wide text-fg-dim">2. Sinyal · {STYLE_INFO[style].label}</div>
          <div className="mt-2"><SignalChip id={v.signal.id} label={v.signal.label} big /></div>
          <p className="mt-3 text-[12.5px] leading-snug text-fg-dim">{v.signal.why}</p>
          <p className="mt-2 text-[11.5px] text-fg-faint">Skor {v.score > 0 ? "+" : ""}{v.score} dari 100. Gerak harian rata-rata {p.atrPct.toFixed(1)}%.</p>
        </div>
        <div className="rounded-2xl border border-line bg-gradient-to-br from-surface to-tick/10 p-4">
          <div className="text-[11.5px] uppercase tracking-wide text-fg-dim">3. Trade plan · {STYLE_INFO[style].label}</div>
          <div className="mt-1 text-[12px] text-fg-dim">{notReady ? "Level pantau (belum waktunya masuk)" : long ? "Rencana beli" : "Rencana jual (short)"}</div>
          <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[13px]">
            <dt className="text-fg-dim">{notReady ? "Pantau di" : "Zona masuk"}</dt><dd className="text-right font-mono font-semibold text-tick">{priceFmt(l.entryLo)} – {priceFmt(l.entryHi)}</dd>
            <dt className="text-fg-dim">Stop loss</dt><dd className="text-right font-mono font-semibold text-down">{priceFmt(l.stop)} <span className="text-[11px] font-normal">({pct(-l.riskPct)})</span></dd>
            <dt className="text-fg-dim">Target 1</dt><dd className="text-right font-mono font-semibold text-up">{priceFmt(l.t1)} <span className="text-[11px] font-normal">({pct(l.gain1Pct)})</span></dd>
            <dt className="text-fg-dim">Target 2</dt><dd className="text-right font-mono font-semibold text-up">{priceFmt(l.t2)} <span className="text-[11px] font-normal">({pct(l.gain2Pct)})</span></dd>
            <dt className="text-fg-dim">Untung banding rugi</dt><dd className="text-right font-mono">1 : {l.rr1.toFixed(1)} <span className={`text-[11px] ${l.quality === "Bagus" ? "text-up" : l.quality === "Cukup" ? "text-warn" : "text-down"}`}>({l.quality})</span></dd>
          </dl>
        </div>
      </div>

      <div className="rounded-2xl border border-line bg-surface/70 p-4">
        <div className="text-[12.5px] font-medium">Peta level <span className="font-normal text-fg-dim">· {STYLE_INFO[style].desc}</span></div>
        <Ladder l={l} price={p.price} />
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {([["Skenario utama", sc.base, "text-tick"], ["Kalau lebih kuat dari perkiraan", sc.bull, "text-up"], ["Kalau salah", sc.bear, "text-down"]] as const).map(([t, x, c]) => (
          <div key={t} className="rounded-2xl border border-line bg-surface/70 p-3.5"><div className={`text-[12px] font-semibold ${c}`}>{t}</div><p className="mt-1 text-[12.5px] leading-snug text-fg-dim">{x}</p></div>
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Sizer l={l} market={data.market} liquidity={p.liquidity} />
        <Evidence p={p} style={style} />
      </div>
      <Highlights p={p} />
      {p.limited && <Notice>Riwayat harga baru {p.bars} hari, jadi EMA200 dan keyakinan sinyal terbatas.</Notice>}
      <p className="px-1 text-[11.5px] leading-snug text-fg-faint">Rencana dihitung otomatis dari harga, volume, dan arus pelaku. Bukan saran investasi dan tidak menjamin hasil. Tentukan ukuran posisi sendiri dan patuhi stop loss.</p>
    </div>
  );
}

/** Kartu lengkap untuk satu aset; gaya bisa dipilih dan diingat. */
export function PlanCard({ market, symbol, style: styleProp, onStyle }: { market: "stock" | "crypto"; symbol: string; style?: Style; onStyle?: (s: Style) => void }) {
  const [own, setOwn] = useLocal<Style>("aqta:plan:style", "swing");
  const style = styleProp ?? own;
  const set = (s: Style) => (onStyle ? onStyle(s) : setOwn(s));
  const { data, error } = useApi<PlanData>(`/api/plan?m=${market}&s=${encodeURIComponent(symbol)}`, 300_000);
  return (
    <section className="flex flex-col gap-3 rounded-3xl border border-line bg-gradient-to-br from-surface via-surface to-tick/5 p-4" aria-label={`Outlook dan trade plan ${symbol}`}>
      <div className="flex flex-wrap items-center gap-3">
        <div><h2 className="text-[18px] font-semibold">Outlook, Sinyal, dan Trade Plan</h2><p className="text-[12px] text-fg-dim">{symbol}{data ? ` · harga ${priceFmt(data.plan.price)}` : ""}{data?.name ? ` · ${data.name}` : ""}</p></div>
        <div className="ml-auto"><StyleTabs value={style} onChange={set} /></div>
      </div>
      {!data && !error && <div className="panel h-56 animate-pulse" aria-busy="true" />}
      {error && !data && <Notice error>{error}</Notice>}
      {data && <PlanView data={data} style={style} />}
    </section>
  );
}
