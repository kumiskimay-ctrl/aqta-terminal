"use client";

import { type BuzzAnalysis, type Tone } from "@/lib/buzzAnalysis";
import { pct, tone } from "@/lib/format";

const TONE: Record<Tone, string> = { up: "text-up", down: "text-down", warn: "text-[#ffc247]", flat: "text-fg-dim" };
const SENT = { positif: "text-up", negatif: "text-down", netral: "text-fg-dim" } as const;

/** Panel analisis otomatis untuk berita buzz: ringkasan, radar ticker, tokoh, dan sinyal penting. Berbasis aturan, tanpa model bahasa. */
export function BuzzAnalysisPanel({ a, active, onPick }: { a: BuzzAnalysis; active: string | null; onPick: (symbol: string | null) => void }) {
  return (
    <aside className="flex flex-col gap-3 text-[13px]">
      <section className="rounded-xl border border-line bg-raised/40 p-3">
        <h3 className="mb-1.5 text-[12px] font-semibold text-fg-dim">Ringkasan analisis</h3>
        <ul className="space-y-1.5">
          {a.summary.map((s) => (
            <li key={s} className="leading-snug">{s}</li>
          ))}
        </ul>
      </section>

      <section className="rounded-xl border border-line bg-raised/40 p-3">
        <div className="mb-1 flex items-center justify-between">
          <h3 className="text-[12px] font-semibold text-fg-dim">Radar ticker</h3>
          {active && (
            <button type="button" onClick={() => onPick(null)} className="chip font-mono text-tick hover:bg-hover">
              ${active} ✕
            </button>
          )}
        </div>
        {a.hot.length === 0 && <p className="py-4 text-center text-fg-faint">Belum ada ticker yang menonjol.</p>}
        <ul className="divide-y divide-line/60">
          {a.hot.map((t) => (
            <li key={t.symbol}>
              <button type="button" onClick={() => onPick(active === t.symbol ? null : t.symbol)} aria-pressed={active === t.symbol} className="w-full rounded-md px-1 py-2 text-left transition hover:bg-hover aria-pressed:bg-hover">
                <span className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-tick">${t.symbol}</span>
                  <span className="flex items-center gap-3 text-[12px]">
                    <span className="text-fg-dim">{t.n6} / {t.n24} / {t.nAll}</span>
                    <span className={SENT[t.sentiment]}>{t.sentiment}</span>
                    <span className={`w-16 text-right font-mono ${tone(t.ch24)}`}>{t.ch24 == null ? "–" : pct(t.ch24, 1)}</span>
                  </span>
                </span>
                <span className={`mt-0.5 block text-[12px] leading-snug ${TONE[t.signal.tone]}`}>{t.signal.text}</span>
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-1.5 text-[11px] text-fg-faint">Angka: sebutan dalam 6 jam / 24 jam / 3 hari. Persen = perubahan harga 24 jam.</p>
      </section>

      {a.people.length > 0 && (
        <section className="rounded-xl border border-line bg-raised/40 p-3">
          <h3 className="mb-1.5 text-[12px] font-semibold text-fg-dim">Tokoh paling aktif</h3>
          <ul className="space-y-1.5">
            {a.people.map((p) => (
              <li key={p.name} className="flex items-center justify-between gap-2">
                <span>{p.name}</span>
                <span className="flex items-center gap-2 text-[12px]">
                  {p.tickers.map((c) => (
                    <button key={c} type="button" onClick={() => onPick(c)} className="font-mono text-tick hover:underline">${c}</button>
                  ))}
                  <span className="text-fg-dim">{p.n}×</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {a.flagged.length > 0 && (
        <section className="rounded-xl border border-line bg-raised/40 p-3">
          <h3 className="mb-1.5 text-[12px] font-semibold text-fg-dim">Sinyal penting</h3>
          <ul className="space-y-2">
            {a.flagged.map(({ row, tag }) => (
              <li key={row.id} className="leading-snug">
                <span className={`mr-1.5 text-[11px] font-semibold ${tag === "Hack" ? "text-down" : "text-wallet"}`}>{tag}</span>
                <a href={row.url} target="_blank" rel="noopener noreferrer" className="hover:text-tick">{row.title}</a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="text-[11px] leading-snug text-fg-faint">
        Analisis otomatis dari judul berita dan data harga CoinGecko, memakai aturan kata kunci, bukan model bahasa. Gunakan sebagai petunjuk awal dan bukan saran investasi.
        {a.hiddenSpam > 0 && ` ${a.hiddenSpam} judul konverter harga disembunyikan.`}
      </p>
    </aside>
  );
}
