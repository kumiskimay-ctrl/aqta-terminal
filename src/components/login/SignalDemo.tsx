"use client";
import { useState } from "react";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";

/**
 * Contoh tampilan Sinyal & Trade Plan untuk pengunjung. Semua angka ilustrasi (diberi label jelas), bukan sinyal nyata.
 * Tujuannya menunjukkan bentuk keluaran: tiga gaya trading membaca data yang sama dengan jendela waktu berbeda,
 * jadi sinyalnya bisa berbeda, dan setiap sinyal membawa alasan dan peringatan.
 */
type St = "harian" | "swing" | "panjang";
interface Demo {
  label: string; horizon: string; signal: string; tone: "up" | "warn" | "down"; score: number; conf: string;
  entry: [number, number]; stop: number; t1: number; t2: number;
  mix: [string, number, string][]; notes: { tone: "good" | "warn" | "info"; text: string }[];
}
const DEMO: Record<St, Demo> = {
  harian: {
    label: "Harian", horizon: "1 sampai 3 hari", signal: "Tunggu", tone: "warn", score: 8, conf: "rendah",
    entry: [4440, 4490], stop: 4330, t1: 4660, t2: 4780,
    mix: [["Teknikal", 52, "bg-tick"], ["Arus & pelaku", 28, "bg-wallet"], ["Fundamental", 8, "bg-violet"], ["Pasar", 7, "bg-warn"], ["Struktur", 5, "bg-fg-faint"]],
    notes: [{ tone: "info", text: "Momentum 3 hari datar dan RSI(7) netral: belum ada arah jelas untuk beberapa hari ke depan." }, { tone: "good", text: "Asing mencatat beli bersih 5 hari terakhir." }],
  },
  swing: {
    label: "Swing", horizon: "1 sampai 4 minggu", signal: "Beli kecil", tone: "up", score: 31, conf: "sedang",
    entry: [4420, 4520], stop: 4190, t1: 4860, t2: 5120,
    mix: [["Teknikal", 40, "bg-tick"], ["Fundamental", 24, "bg-violet"], ["Arus & pelaku", 20, "bg-wallet"], ["Pasar", 8, "bg-warn"], ["Struktur", 8, "bg-fg-faint"]],
    notes: [{ tone: "good", text: "Tren naik di atas EMA20 dan EMA50, volume mendukung." }, { tone: "warn", text: "Free float hanya 18%: harga bisa bergerak tajam dan sulit keluar." }],
  },
  panjang: {
    label: "Jangka panjang", horizon: "3 sampai 12 bulan", signal: "Beli", tone: "up", score: 52, conf: "sedang",
    entry: [4350, 4520], stop: 3830, t1: 5290, t2: 5900,
    mix: [["Fundamental", 46, "bg-violet"], ["Teknikal", 28, "bg-tick"], ["Struktur", 12, "bg-fg-faint"], ["Arus & pelaku", 8, "bg-wallet"], ["Pasar", 6, "bg-warn"]],
    notes: [{ tone: "good", text: "Pendapatan 12 bulan naik 14% YoY, ROE 17%, utang rendah." }, { tone: "info", text: "Valuasi sedikit di bawah median sektor: bukan murah, tetapi wajar." }],
  },
};
const STYLES: St[] = ["harian", "swing", "panjang"];
const fmt = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const TONE = { up: "border-up/40 bg-up/10 text-up", warn: "border-warn/40 bg-warn/10 text-warn", down: "border-down/40 bg-down/10 text-down" } as const;
const ICON = { good: CheckCircle2, warn: AlertTriangle, info: Info } as const;
const ICON_CLS = { good: "text-up", warn: "text-warn", info: "text-wallet" } as const;

export function SignalDemo() {
  const [st, setSt] = useState<St>("swing");
  const d = DEMO[st];
  const mid = (d.entry[0] + d.entry[1]) / 2;
  const rr = (d.t1 - mid) / (mid - d.stop);
  return (
    <div className="relative">
      <div aria-hidden className="pointer-events-none absolute -inset-6 -z-10 rounded-[2.5rem] bg-gradient-to-br from-tick/20 via-transparent to-wallet/15 blur-2xl" />
      <div className="overflow-hidden rounded-3xl border border-line-strong/70 bg-panel/90 shadow-[0_30px_80px_-30px_rgba(0,230,138,0.35)] backdrop-blur">
        <div className="flex items-center justify-between gap-2 border-b border-line/60 px-4 py-2.5">
          <div className="flex items-center gap-1.5" aria-hidden><span className="h-2.5 w-2.5 rounded-full bg-down/70" /><span className="h-2.5 w-2.5 rounded-full bg-warn/70" /><span className="h-2.5 w-2.5 rounded-full bg-up/70" /></div>
          <p className="text-[11.5px] font-semibold text-fg-dim">Sinyal & Trade Plan</p>
          <span className="rounded-full border border-warn/30 bg-warn/10 px-2 py-0.5 text-[10.5px] font-semibold text-warn">Contoh ilustrasi</span>
        </div>

        <div className="p-4 sm:p-5">
          <div role="tablist" aria-label="Gaya trading" className="grid grid-cols-3 gap-1 rounded-2xl bg-canvas/70 p-1">
            {STYLES.map((s) => (
              <button key={s} role="tab" aria-selected={st === s} onClick={() => setSt(s)} className={`rounded-xl px-2 py-2 text-center transition ${st === s ? "bg-tick/15 text-tick ring-1 ring-tick/40" : "text-fg-dim hover:text-fg"}`}>
                <span className="block text-[12.5px] font-semibold leading-tight">{DEMO[s].label}</span>
                <span className="mt-0.5 block text-[10.5px] leading-tight opacity-70">{DEMO[s].horizon}</span>
              </button>
            ))}
          </div>

          <div className="mt-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11.5px] text-fg-faint">Saham contoh</p>
              <p className="text-[20px] font-extrabold leading-tight tracking-tight">CNTH <span className="font-mono text-[14px] font-semibold text-fg-dim">4.520</span></p>
            </div>
            <div className="text-right">
              <span className={`inline-block rounded-full border px-3 py-1 text-[13px] font-bold ${TONE[d.tone]}`}>{d.signal}</span>
              <p className="mt-1 text-[11.5px] text-fg-dim">Skor {d.score > 0 ? "+" : ""}{d.score} · keyakinan {d.conf}</p>
            </div>
          </div>

          <dl className="mt-4 grid grid-cols-4 gap-2 text-center">
            {([["Zona masuk", `${fmt(d.entry[0])}–${fmt(d.entry[1])}`, "text-up"], ["Stop", fmt(d.stop), "text-down"], ["Target 1", fmt(d.t1), "text-up"], ["Target 2", fmt(d.t2), "text-up"]] as const).map(([k, v, c]) => (
              <div key={k} className="rounded-xl border border-line/60 bg-canvas/50 px-1 py-2">
                <dt className="text-[10.5px] text-fg-faint">{k}</dt>
                <dd className={`mt-0.5 font-mono text-[12.5px] font-semibold ${c}`}>{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-[11.5px] text-fg-dim">Untung banding rugi sampai target 1: <span className="font-mono font-semibold text-fg">1 : {rr.toFixed(1)}</span></p>

          <div className="mt-4">
            <p className="text-[11.5px] font-semibold text-fg-dim">Kenapa sinyal ini? Bobot bukti menurut gaya</p>
            <div className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-canvas/70" role="img" aria-label={d.mix.map(([n, v]) => `${n} ${v}%`).join(", ")}>
              {d.mix.map(([n, v, c]) => <span key={n} className={`${c} transition-all duration-500`} style={{ width: `${v}%` }} />)}
            </div>
            <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-fg-dim">
              {d.mix.map(([n, v, c]) => <li key={n} className="flex items-center gap-1"><span className={`h-2 w-2 rounded-full ${c}`} />{n} {v}%</li>)}
            </ul>
          </div>

          <ul className="mt-4 flex flex-col gap-2">
            {d.notes.map((n) => {
              const I = ICON[n.tone];
              return <li key={n.text} className="flex gap-2 rounded-xl border border-line/50 bg-canvas/40 px-3 py-2 text-[12px] leading-snug text-fg-dim"><I className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${ICON_CLS[n.tone]}`} aria-hidden />{n.text}</li>;
            })}
          </ul>
          <p className="mt-3 text-[10.5px] leading-snug text-fg-faint">Contoh bentuk tampilan dengan angka ilustrasi. Bukan sinyal nyata dan bukan saran investasi.</p>
        </div>
      </div>
    </div>
  );
}
