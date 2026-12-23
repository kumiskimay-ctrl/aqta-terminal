"use client";

import type { CoinBias, Conclusion, Tone, WhaleAnalysis } from "@/lib/whaleAnalysis";
import { usd } from "@/lib/format";
import { ago } from "./time";

const TXT: Record<Tone, string> = { up: "text-up", down: "text-down", warn: "text-[#ffc247]", flat: "text-fg-dim" };
const DOT: Record<Tone, string> = { up: "bg-up", down: "bg-down", warn: "bg-[#ffc247]", flat: "bg-fg-faint" };
const BIAS: Record<CoinBias["bias"], [string, string]> = { beli: ["Condong beli", "text-up"], jual: ["Condong jual", "text-down"], campuran: ["Campuran", "text-fg-dim"] };

const Card = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="rounded-2xl border border-line/40 bg-raised/40 p-3">
    <h3 className="mb-2 text-[12px] font-semibold text-fg-dim">{title}</h3>
    {children}
  </section>
);

function Conclusions({ list }: { list: Conclusion[] }) {
  return (
    <ul className="space-y-3">
      {list.map((c) => (
        <li key={c.title} className="flex gap-2.5">
          <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT[c.tone]}`} aria-hidden />
          <div className="min-w-0">
            <p className={`text-[13px] font-semibold leading-snug ${c.tone === "flat" ? "" : TXT[c.tone]}`}>{c.title}</p>
            <p className="mt-0.5 text-[12.5px] leading-snug text-fg-dim">{c.text}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

function CoinRow({ c, active, onPick }: { c: CoinBias; active: boolean; onPick: (coin: string) => void }) {
  const [label, cls] = BIAS[c.bias];
  const tot = c.bull + c.bear;
  return (
    <details className="group border-t border-line/60 first:border-0">
      <summary className="cursor-pointer list-none py-2.5 [&::-webkit-details-marker]:hidden">
        <span className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <span className="font-mono text-[13px] font-semibold text-tick">{c.coin}</span>
            <span className={`text-[12px] font-semibold ${cls}`}>{label}</span>
          </span>
          <span className="flex items-center gap-2 text-[11.5px] text-fg-dim">
            <span>keyakinan {c.confidence.toLowerCase()}</span>
            <span aria-hidden className="text-fg-faint transition group-open:rotate-180">▾</span>
          </span>
        </span>
        <span className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-line" title="Beli/long vs jual/short">
          <span className="bg-up" style={{ width: `${(c.bull / tot) * 100}%` }} />
          <span className="flex-1 bg-down" />
        </span>
        <span className="mt-1 flex justify-between text-[11px] text-fg-faint">
          <span>beli/long {usd(c.bull)}</span>
          <span>jual/short {usd(c.bear)}</span>
        </span>
      </summary>
      <div className="space-y-2 pb-3">
        <ul className="list-disc space-y-1 pl-4 text-[12.5px] leading-snug marker:text-fg-faint">
          {c.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
        <ul className="space-y-1 text-[12px]">
          {c.top.map((e) => (
            <li key={e.id} className="flex justify-between gap-2 text-fg-dim">
              <span className="truncate">{e.title}</span>
              <span className="shrink-0 text-fg-faint">{usd(e.usd)} · {ago(e.t)}</span>
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => onPick(c.coin)} className="btn h-7 text-[11.5px]">
          {active ? "Tampilkan semua koin" : `Filter feed ${c.coin}`}
        </button>
      </div>
    </details>
  );
}

/** Analisis otomatis feed whale: arah beli/jual yang valid, noise yang dibuang, dan posisi rawan. Berbasis aturan, bukan model bahasa. */
export function WhaleAnalysisPanel({ a, activeCoin, onPickCoin }: { a: WhaleAnalysis; activeCoin: string; onPickCoin: (coin: string) => void }) {
  return (
    <div className="flex flex-col gap-3 text-[13px]">
      <Card title="Kesimpulan analisis">
        <Conclusions list={a.conclusions} />
      </Card>

      {a.coins.length > 0 && (
        <Card title="Arah per koin">
          {a.coins.slice(0, 6).map((c) => (
            <CoinRow key={c.coin} c={c} active={activeCoin.toUpperCase() === c.coin} onPick={(coin) => onPickCoin(activeCoin.toUpperCase() === coin ? "" : coin)} />
          ))}
        </Card>
      )}

      {a.skew.length > 0 && (
        <Card title="Posisi terbuka whale Hyperliquid">
          <ul className="space-y-2">
            {a.skew.map((s) => {
              const t = s.long + s.short || 1;
              return (
                <li key={s.coin}>
                  <div className="flex justify-between text-[12px]">
                    <span className="font-mono font-semibold">{s.coin}</span>
                    <span className="text-fg-dim">long {usd(s.long)} · short {usd(s.short)}</span>
                  </div>
                  <div className="mt-1 flex h-1.5 overflow-hidden rounded-full bg-line">
                    <div className="bg-up" style={{ width: `${(s.long / t) * 100}%` }} />
                    <div className="flex-1 bg-down" />
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <details className="rounded-2xl border border-line/40 bg-raised/40 p-3 text-[12px] leading-snug text-fg-dim">
        <summary className="cursor-pointer font-semibold">Cara menilai (metodologi)</summary>
        <ul className="mt-2 list-disc space-y-1.5 pl-4 marker:text-fg-faint">
          <li>Hanya event dengan arah jelas yang dihitung: posisi long/short, trade beli/jual, dan arus bursa on-chain. Transfer biasa tanpa label bursa tidak punya arah, jadi dipisahkan sebagai noise.</li>
          <li>Pasangan transfer bernilai sama dengan alamat tertukar dalam 15 menit dianggap bolak-balik antar-dompet dan dibuang.</li>
          <li>Bobot sinyal: posisi dibuka atau ditambah dan trade market order 1,0; posisi ditutup 0,7; dikurangi 0,5; koin keluar atau masuk bursa 0,7 (tidak langsung berarti beli atau jual); mint atau burn stablecoin 0,5. Condong beli atau jual bila selisih terbobot lebih dari 25% (30% per koin).</li>
          <li>Stablecoin dianalisis terpisah sebagai arah likuiditas dan tidak ikut menentukan bias harga.</li>
          <li>Keyakinan dihitung dari jumlah event searah, banyaknya dompet yang terlibat, dan dominasi satu dompet. Satu pelaku besar menurunkan keyakinan.</li>
          <li>Batasan: data berasal dari sumber publik gratis dan tidak mencakup semua dompet atau bursa. Alamat tanpa label tidak bisa dipastikan siapa pemiliknya. Gunakan sebagai petunjuk awal, bukan saran investasi.</li>
        </ul>
      </details>
    </div>
  );
}
