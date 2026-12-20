"use client";

import type { BuzzAnalysis, Conclusion, Evidence, Tier, TickerStat, Tone } from "@/lib/buzzAnalysis";
import { pct, tone as pctTone, usd } from "@/lib/format";
import { ago } from "./time";

const TXT: Record<Tone, string> = { up: "text-up", down: "text-down", warn: "text-[#ffc247]", flat: "text-fg-dim" };
const BAR: Record<Tone, string> = { up: "bg-up", down: "bg-down", warn: "bg-[#ffc247]", flat: "bg-fg-faint" };
const TIER: Record<Tier, [string, string]> = {
  utama: ["Media utama", "text-up"],
  promosi: ["Sering promosi", "text-[#ffc247]"],
  pr: ["Siaran pers / berbayar", "text-down"],
  lain: ["Lainnya", "text-fg-dim"],
};

const Card = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="rounded-xl border border-line bg-raised/40 p-3">
    <h3 className="mb-2 text-[12px] font-semibold text-fg-dim">{title}</h3>
    {children}
  </section>
);

function Conclusions({ list }: { list: Conclusion[] }) {
  return (
    <ul className="space-y-3">
      {list.map((c) => (
        <li key={c.title} className="flex gap-2.5">
          <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${BAR[c.tone]}`} aria-hidden />
          <div className="min-w-0">
            <p className={`text-[13px] font-semibold leading-snug ${c.tone === "flat" ? "" : TXT[c.tone]}`}>{c.title}</p>
            <p className="mt-0.5 text-[12.5px] leading-snug text-fg-dim">{c.text}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

function EvidenceRow({ e }: { e: Evidence }) {
  const [label, cls] = TIER[e.tier];
  return (
    <li className="leading-snug">
      <a href={e.url} target="_blank" rel="noopener noreferrer" className="text-[12.5px] hover:text-tick">{e.title}</a>
      <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-fg-faint">
        <span>{e.source} · {ago(e.at)}</span>
        <span className={cls}>{label}</span>
        {e.terms.slice(0, 3).map((t) => (
          <span key={t} className="rounded bg-line/70 px-1 text-fg-dim">{t}</span>
        ))}
      </span>
    </li>
  );
}

function Metric({ k, v, cls = "" }: { k: string; v: string; cls?: string }) {
  return (
    <div>
      <p className="text-[10.5px] text-fg-faint">{k}</p>
      <p className={`font-mono text-[12px] ${cls}`}>{v}</p>
    </div>
  );
}

function TickerCard({ t, active, onPick }: { t: TickerStat; active: boolean; onPick: (s: string | null) => void }) {
  return (
    <details className="group border-t border-line/60 first:border-0" open={t.verdict === "pompom" || t.verdict === "alpha-pompom" ? true : undefined}>
      <summary className="cursor-pointer list-none py-2.5 [&::-webkit-details-marker]:hidden">
        <span className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <span className="font-mono text-[13px] font-semibold text-tick">${t.symbol}</span>
            <span className={`text-[12px] font-semibold ${TXT[t.tone]}`}>{t.label}</span>
          </span>
          <span className="flex items-center gap-2 text-[11.5px] text-fg-dim">
            <span>keyakinan {t.confidence.toLowerCase()}</span>
            <span className={`w-14 text-right font-mono ${pctTone(t.ch24)}`}>{t.ch24 == null ? "–" : pct(t.ch24, 1)}</span>
            <span aria-hidden className="text-fg-faint transition group-open:rotate-180">▾</span>
          </span>
        </span>
        <span className="mt-1 flex items-center gap-2">
          <span className="h-1.5 flex-1 rounded-full bg-line" title="Skor pompom">
            <span className={`block h-full rounded-full ${BAR[t.pump >= 60 ? "down" : t.pump >= 40 ? "warn" : "flat"]}`} style={{ width: `${Math.max(t.pump, 3)}%` }} />
          </span>
          <span className="w-24 text-right text-[11px] text-fg-faint">pompom {t.pump}/100</span>
        </span>
      </summary>

      <div className="space-y-2.5 pb-3">
        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-fg-faint">Alasan</p>
          <ul className="list-disc space-y-1 pl-4 text-[12.5px] leading-snug marker:text-fg-faint">
            {t.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>

        <div className="grid grid-cols-3 gap-x-3 gap-y-2 rounded-lg bg-canvas/50 p-2">
          <Metric k="Peringkat" v={t.rank ? `#${t.rank}` : "di luar top 300"} />
          <Metric k="Market cap" v={usd(t.mcap)} />
          <Metric k="Volume / cap" v={t.turnover == null ? "–" : `${(t.turnover * 100).toFixed(0)}%`} />
          <Metric k="1 jam" v={t.ch1h == null ? "–" : pct(t.ch1h, 1)} cls={pctTone(t.ch1h)} />
          <Metric k="24 jam" v={t.ch24 == null ? "–" : pct(t.ch24, 1)} cls={pctTone(t.ch24)} />
          <Metric k="7 hari" v={t.ch7d == null ? "–" : pct(t.ch7d, 1)} cls={pctTone(t.ch7d)} />
        </div>

        <p className="text-[12px] leading-snug text-fg-dim">{t.check}</p>

        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-fg-faint">Bukti ({t.nAll} berita · {t.n6}/{t.n24}/{t.nAll} dalam 6j/24j/3h)</p>
          <ul className="space-y-2">
            {t.evidence.map((e) => (
              <EvidenceRow key={e.url} e={e} />
            ))}
          </ul>
        </div>

        <button type="button" onClick={() => onPick(active ? null : t.symbol)} className="btn h-7 text-[11.5px]">
          {active ? "Tampilkan semua berita" : `Filter berita $${t.symbol}`}
        </button>
      </div>
    </details>
  );
}

/** Panel analisis buzz: kesimpulan beralasan, deteksi pompom dan alpha, radar ticker dengan bukti. Berbasis aturan dan data pasar, bukan model bahasa. */
export function BuzzAnalysisPanel({ a, active, onPick }: { a: BuzzAnalysis; active: string | null; onPick: (symbol: string | null) => void }) {
  return (
    <div className="flex flex-col gap-3 text-[13px]">
      {a.alerts.some((t) => t.verdict === "pompom" || t.verdict === "alpha-pompom") && (
        <div role="alert" className="rounded-xl border border-down/50 bg-down/10 p-3">
          <p className="text-[13px] font-semibold text-down">Peringatan pompom</p>
          <p className="mt-0.5 text-[12.5px] leading-snug">
            Terdeteksi pola promosi pada {a.alerts.filter((t) => t.verdict === "pompom" || t.verdict === "alpha-pompom").map((t) => "$" + t.symbol).join(", ")}. Rincian dan alasannya ada di Radar ticker di bawah.
          </p>
        </div>
      )}

      <Card title="Kesimpulan analisis">
        <Conclusions list={a.conclusions} />
      </Card>

      <Card title="Radar ticker">
        {active && (
          <button type="button" onClick={() => onPick(null)} className="chip mb-2 font-mono text-tick hover:bg-hover">
            Filter ${active} ✕
          </button>
        )}
        {a.hot.length === 0 && <p className="py-4 text-center text-fg-faint">Belum ada ticker yang menonjol.</p>}
        <div>
          {a.hot.map((t) => (
            <TickerCard key={t.symbol} t={t} active={active === t.symbol} onPick={onPick} />
          ))}
        </div>
      </Card>

      {a.people.length > 0 && (
        <Card title="Tokoh paling aktif">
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
        </Card>
      )}

      {a.flagged.length > 0 && (
        <Card title="Sinyal penting">
          <ul className="space-y-2">
            {a.flagged.map(({ row, tag, tier }) => (
              <li key={row.id} className="leading-snug">
                <span className={`mr-1.5 text-[11px] font-semibold ${tag === "Hack" ? "text-down" : "text-wallet"}`}>{tag}</span>
                <a href={row.url} target="_blank" rel="noopener noreferrer" className="hover:text-tick">{row.title}</a>
                <span className={`ml-1.5 text-[11px] ${TIER[tier][1]}`}>{row.source}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <details className="rounded-xl border border-line bg-raised/40 p-3 text-[12px] leading-snug text-fg-dim">
        <summary className="cursor-pointer font-semibold">Cara menilai (metodologi)</summary>
        <ul className="mt-2 list-disc space-y-1.5 pl-4 marker:text-fg-faint">
          <li>Koin dianggap disebut bila judul memuat cashtag ($XYZ), ticker huruf besar utuh, atau nama koin utuh. Nama yang juga kata biasa (Rain, Cash) dan ticker bernama tokoh (TRUMP) butuh konteks koin.</li>
          <li>Skor pompom 0 sampai 100: bahasa promosi di judul (hingga 32), sumber yang sering memuat promosi atau siaran pers (22), lonjakan sebutan (15), ukuran koin (di luar top 300 dinilai paling berisiko), reaksi harga dan volume dari CoinGecko, serta tidak adanya media utama. Dua atau lebih media utama menurunkan skor.</li>
          <li>Skor 40 ke atas diberi label waspada. Bila koinnya kecil, perhatiannya naik, dan harganya belum melonjak, labelnya menjadi alpha sedang dipompom. Skor 60 ke atas untuk koin lain diberi label indikasi pompom.</li>
          <li>Kandidat alpha awal: koin di luar 50 besar, perhatian naik, didukung media utama, tanpa pola promosi, harga naik kurang dari 15%.</li>
          <li>Keyakinan dihitung dari jumlah bukti independen: banyaknya judul promosi, jumlah sumber berbeda, ada tidaknya lonjakan, dan tersedianya data harga.</li>
          <li>Batasan: hanya membaca judul berita, tidak memeriksa data on-chain, kontrak, atau distribusi holder. Hasilnya petunjuk awal untuk dicek lebih lanjut, bukan bukti pasti dan bukan saran investasi.</li>
        </ul>
        {a.hiddenSpam > 0 && <p className="mt-2 text-fg-faint">{a.hiddenSpam} judul konverter harga disembunyikan.</p>}
      </details>
    </div>
  );
}
