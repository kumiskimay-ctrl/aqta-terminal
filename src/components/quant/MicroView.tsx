"use client";

import type { ReactNode } from "react";
import { Notice, Panel, useApi } from "@/components/ui";
import type { MicroData } from "@/server/quant/micro";
import { Lines, big, fin, tone } from "./fmt";

type Level = "good" | "warn" | "bad" | "neutral";
const DOT: Record<Level, string> = { good: "bg-up", warn: "bg-warn", bad: "bg-down", neutral: "bg-fg-faint" };
const TXT: Record<Level, string> = { good: "text-up", warn: "text-warn", bad: "text-down", neutral: "text-fg-dim" };

const price = (n: number) => (n >= 100 ? n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : n >= 1 ? n.toFixed(4) : n.toPrecision(5));
const usd = (n: number) => `$${n >= 100 ? Math.round(n).toLocaleString("en-US") : n.toFixed(2)}`;
const wib = (t: number) => new Date(t).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }).replace(/\./g, ":");

/** Penilaian dalam bahasa biasa. Ambang sengaja sederhana dan ditampilkan apa adanya. */
function assess(m: MicroData) {
  const slip = (n: number) => {
    const r = m.impact.find((i) => i.notional === n);
    return r ? Math.max(r.buySlipBps ?? Infinity, r.sellSlipBps ?? Infinity) : Infinity;
  };
  const s250 = slip(250_000);
  const liquidity: { level: Level; title: string; text: string } =
    m.spreadBps <= 1 && s250 <= 2
      ? { level: "good", title: "Sangat likuid", text: `Selisih harga beli dan jual hanya ${m.spreadBps.toFixed(2)} bps. Order $250 ribu hampir tidak menggeser harga.` }
      : m.spreadBps <= 5 && s250 <= 8
        ? { level: "warn", title: "Cukup likuid", text: "Order kecil aman. Order besar mulai menggeser harga, sebaiknya dipecah." }
        : { level: "bad", title: "Tipis", text: "Order besar akan menggeser harga cukup jauh. Pecah order dan pakai limit." };

  const avg = m.bands.reduce((s, b) => s + b.imbalance, 0) / Math.max(1, m.bands.length);
  const book: { level: Level; title: string; text: string } =
    Math.abs(avg) < 0.1
      ? { level: "neutral", title: "Seimbang", text: "Jumlah antrean beli dan jual hampir sama. Tidak ada tekanan yang jelas." }
      : avg > 0
        ? { level: "good", title: avg > 0.25 ? "Pembeli jauh lebih banyak" : "Pembeli sedikit lebih banyak", text: "Antrean beli lebih tebal dari antrean jual, jadi harga relatif lebih tertahan di bawah." }
        : { level: "bad", title: avg < -0.25 ? "Penjual jauh lebih banyak" : "Penjual sedikit lebih banyak", text: "Antrean jual lebih tebal dari antrean beli, jadi harga relatif lebih tertahan di atas." };

  const d = m.cvd.divergence;
  const flow: { level: Level; title: string; text: string } = d.startsWith("Divergensi BEARISH")
    ? { level: "bad", title: "Kenaikan kurang didukung pembeli", text: "Harga mencetak puncak baru, tetapi pembeli agresif justru berkurang. Kenaikan bisa mudah berbalik." }
    : d.startsWith("Divergensi BULLISH")
      ? { level: "good", title: "Penurunan kurang didukung penjual", text: "Harga mencetak dasar baru, tetapi penjual agresif justru berkurang. Penurunan bisa mulai mereda." }
      : { level: "neutral", title: "Harga dan arus searah", text: "Pergerakan harga 7 hari terakhir sejalan dengan arus beli dan jual. Tidak ada sinyal beda arah." };
  return { liquidity, book, flow };
}

function Verdict({ label, v }: { label: string; v: { level: Level; title: string; text: string } }) {
  return (
    <div className="flex gap-3 rounded-xl border border-line/70 bg-canvas/30 p-3.5">
      <span aria-hidden className={`mt-1.5 size-2.5 shrink-0 rounded-full ${DOT[v.level]}`} />
      <div className="min-w-0">
        <p className="text-[11.5px] tracking-wide text-fg-dim uppercase">{label}</p>
        <p className={`text-[15px] font-semibold ${TXT[v.level]}`}>{v.title}</p>
        <p className="mt-0.5 text-[12.5px] leading-relaxed text-fg-dim">{v.text}</p>
      </div>
    </div>
  );
}

function Card({ label, value, hint, accent }: { label: string; value: ReactNode; hint: string; accent?: string }) {
  return (
    <div className="panel min-w-0 px-4 py-3.5">
      <p className="text-[12px] text-fg-dim">{label}</p>
      <p className={`mt-1 truncate font-mono text-[22px] font-semibold tracking-tight ${accent ?? ""}`}>{value}</p>
      <p className="mt-1 text-[11.5px] leading-snug text-fg-dim">{hint}</p>
    </div>
  );
}

function Callout({ level, children }: { level: Level; children: ReactNode }) {
  const bg = level === "good" ? "bg-up/10" : level === "bad" ? "bg-down/10" : level === "warn" ? "bg-warn/10" : "bg-raised/40";
  return <p className={`rounded-lg px-3 py-2 text-[12.5px] leading-relaxed ${bg} ${TXT[level]}`}>{children}</p>;
}

function Sub({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="text-[13px] font-semibold">{title}</h3>
      <p className="mb-2 text-[12px] leading-snug text-fg-dim">{hint}</p>
      {children}
    </div>
  );
}

/** Order Book & Arus: kesimpulan dulu, angka di bawahnya, istilah teknis hanya sebagai keterangan kecil. */
export function MicroTab({ coin }: { coin: string }) {
  const { data: m, error } = useApi<MicroData>(`/api/quant/micro?coin=${encodeURIComponent(coin)}`, 20_000);
  if (error) return <Notice error>{error}</Notice>;
  if (!m) return <Notice>Mengambil data order book {coin}… (±3 detik)</Notice>;
  const a = assess(m);
  const ofi = m.ofi.normalized;
  const ofiTxt = ofi > 0.5 ? "Beli lebih agresif" : ofi < -0.5 ? "Jual lebih agresif" : "Tidak jelas";

  return (
    <div className="flex flex-col gap-3">
      <Panel title={`Ringkasan ${m.coin}`} meta={`${m.symbol} · harga ${price(m.mid)} · ${wib(m.at)} WIB`}>
        <div className="grid gap-3 p-4 lg:grid-cols-3">
          <Verdict label="Likuiditas" v={a.liquidity} />
          <Verdict label="Antrean order sekarang" v={a.book} />
          <Verdict label="Arus 7 hari" v={a.flow} />
        </div>
      </Panel>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card label="Harga tengah" value={price(m.mid)} hint={`Titik tengah harga beli dan jual terbaik. Versi berbobot: ${price(m.microprice)}.`} />
        <Card label="Selisih beli–jual (spread)" value={`${(m.spreadBps / 100).toFixed(4)}%`} hint={`${m.spreadBps.toFixed(2)} bps. Makin kecil makin murah biaya masuk dan keluar.`} />
        <Card label="Dorongan 2 detik terakhir" value={ofiTxt} accent={tone(Math.abs(ofi) > 0.5 ? ofi : 0)} hint="Sampel sangat pendek, cepat berubah. Jangan dipakai sendirian." />
        <Card
          label="Dampak order besar"
          value={m.kyle ? `${(m.kyle.lambdaBpsPerMUsd / 100).toFixed(3)}%` : "–"}
          hint={m.kyle ? `Harga bergeser sekitar ini untuk tiap $1 juta arus bersih per jam (Kyle's λ, R² ${m.kyle.r2.toFixed(2)}).` : "Belum cukup data."}
        />
      </div>

      <div className="grid gap-3 xl:grid-cols-2">
        <Panel title="Antrean beli vs jual" meta="real-time">
          <div className="space-y-4 p-4">
            <p className="text-[12.5px] leading-relaxed text-fg-dim">Total uang yang antre membeli (hijau) dan menjual (merah) di sekitar harga sekarang. Sisi yang lebih panjang lebih tebal.</p>
            {m.bands.map((b) => {
              const share = b.bidUsd + b.askUsd > 0 ? (b.bidUsd / (b.bidUsd + b.askUsd)) * 100 : 50;
              const lead = Math.abs(b.imbalance) < 0.05 ? "seimbang" : b.imbalance > 0 ? `beli lebih tebal ${(b.imbalance * 100).toFixed(0)}%` : `jual lebih tebal ${Math.abs(b.imbalance * 100).toFixed(0)}%`;
              return (
                <div key={b.pct}>
                  <div className="mb-1.5 flex items-baseline justify-between text-[12.5px]">
                    <span className="font-medium">Dalam ±{(b.pct * 100).toFixed(1)}% dari harga</span>
                    <span className={`text-[12px] ${Math.abs(b.imbalance) < 0.05 ? "text-fg-dim" : tone(b.imbalance)}`}>{lead}</span>
                  </div>
                  <div className="flex h-2.5 overflow-hidden rounded-full bg-raised" role="img" aria-label={`Beli ${share.toFixed(0)} persen, jual ${(100 - share).toFixed(0)} persen`}>
                    <span className="bg-up" style={{ width: `${share}%` }} />
                    <span className="bg-down" style={{ width: `${100 - share}%` }} />
                  </div>
                  <div className="mt-1 flex justify-between font-mono text-[11.5px] text-fg-dim">
                    <span>Beli ${big(b.bidUsd)}</span>
                    <span>Jual ${big(b.askUsd)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>

        <Panel title="Biaya kalau order besar" meta="slippage">
          <div className="p-4">
            <p className="mb-3 text-[12.5px] leading-relaxed text-fg-dim">Perkiraan biaya tambahan bila Anda membeli atau menjual langsung di harga pasar (market order), dibanding harga tengah.</p>
            <div className="overflow-hidden rounded-xl border border-line/70">
              <table className="w-full text-[12.5px]">
                <thead className="bg-raised/40 text-left text-[11.5px] text-fg-dim">
                  <tr><th className="px-3 py-2 font-medium">Nilai order</th><th className="px-3 py-2 text-right font-medium">Beli</th><th className="px-3 py-2 text-right font-medium">Jual</th></tr>
                </thead>
                <tbody>
                  {m.impact.map((i) => {
                    const cell = (bps: number | null) => {
                      if (!fin(bps)) return <span className="text-down">Melebihi kedalaman</span>;
                      const lv: Level = bps <= 1 ? "good" : bps <= 5 ? "warn" : "bad";
                      return (
                        <span>
                          <span className={`font-semibold ${TXT[lv]}`}>≈ {usd((i.notional * Math.max(bps, 0)) / 1e4)}</span>
                          <span className="block text-[11px] text-fg-dim">{(bps / 100).toFixed(4)}%</span>
                        </span>
                      );
                    };
                    return (
                      <tr key={i.notional} className="border-t border-line/60">
                        <td className="px-3 py-2 font-mono">${big(i.notional)}</td>
                        <td className="px-3 py-2 text-right font-mono">{cell(i.buySlipBps)}</td>
                        <td className="px-3 py-2 text-right font-mono">{cell(i.sellSlipBps)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-[11.5px] leading-snug text-fg-dim">
              Hijau: murah (di bawah 0,01%). Kuning: sedang. Merah: mahal.
              {m.amihudBpsPerMUsd != null && ` Rata-rata 500 jam terakhir, tiap $1 juta volume menggeser harga ${(m.amihudBpsPerMUsd / 100).toFixed(4)}% (Amihud).`}
            </p>
          </div>
        </Panel>

        <Panel title="Arus beli dan jual 7 hari (CVD)" meta="per jam">
          <div className="space-y-3 p-4">
            <p className="text-[12.5px] leading-relaxed text-fg-dim">Garis atas: selisih kumulatif antara pembeli agresif dan penjual agresif. Naik berarti pembeli mendominasi. Garis bawah: harga.</p>
            <Callout level={a.flow.level}><b>{a.flow.title}.</b> {a.flow.text}</Callout>
            <Lines series={[{ name: "Arus beli − jual (CVD)", values: m.cvd.cvd, color: "tick" }]} height={90} />
            <Lines series={[{ name: "Harga", values: m.cvd.price, color: "up" }]} height={90} />
          </div>
        </Panel>

        <Panel title="Jebakan harga, area likuidasi, whale">
          <div className="space-y-5 p-4">
            <Sub title="Jebakan harga 48 jam terakhir" hint="Harga sempat menembus puncak atau dasar terdekat, lalu kembali ke dalam. Sering terjadi saat stop-loss trader disapu.">
              {m.sweeps.length ? (
                <ul className="space-y-1.5">
                  {m.sweeps.map((s) => {
                    const up = s.kind.startsWith("sweep high");
                    return (
                      <li key={s.t} className="flex items-center justify-between gap-3 rounded-lg bg-raised/40 px-3 py-1.5 text-[12.5px]">
                        <span className={up ? "text-down" : "text-up"}>{up ? "Menembus puncak lalu ditolak" : "Menembus dasar lalu ditolak"}</span>
                        <span className="font-mono text-[12px] text-fg-dim">{price(s.level)} · {wib(s.t)}</span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-[12.5px] text-fg-dim">Tidak ada dalam 48 jam terakhir.</p>
              )}
            </Sub>
            {m.liqClusters && (
              <Sub title="Perkiraan area likuidasi" hint="Harga di mana banyak posisi leverage diperkirakan terpaksa ditutup. Harga sering tertarik ke sana.">
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="rounded-lg bg-down/10 px-3 py-2">
                    <p className="text-[11.5px] text-fg-dim">Di atas harga (posisi short)</p>
                    {m.liqClusters.above.length ? m.liqClusters.above.map((x) => <p key={x.price} className="font-mono text-[12.5px] text-down">{price(x.price)} <span className="text-fg-dim">· ${big(x.usd)}</span></p>) : <p className="text-[12.5px] text-fg-dim">–</p>}
                  </div>
                  <div className="rounded-lg bg-up/10 px-3 py-2">
                    <p className="text-[11.5px] text-fg-dim">Di bawah harga (posisi long)</p>
                    {m.liqClusters.below.length ? m.liqClusters.below.map((x) => <p key={x.price} className="font-mono text-[12.5px] text-up">{price(x.price)} <span className="text-fg-dim">· ${big(x.usd)}</span></p>) : <p className="text-[12.5px] text-fg-dim">–</p>}
                  </div>
                </div>
                <p className="mt-1.5 text-[11.5px] text-fg-dim">{m.liqClusters.note}.</p>
              </Sub>
            )}
            {m.whale && (
              <Sub title="Transaksi whale" hint="Selisih beli dan jual dari transaksi besar yang terdeteksi terminal.">
                <div className="grid grid-cols-2 gap-2">
                  {([["1 jam terakhir", m.whale.net1hUsd], ["6 jam terakhir", m.whale.net6hUsd]] as const).map(([k, v]) => (
                    <div key={k} className="rounded-lg bg-raised/40 px-3 py-2">
                      <p className="text-[11.5px] text-fg-dim">{k}</p>
                      <p className={`font-mono text-[15px] font-semibold ${tone(v)}`}>{v >= 0 ? "+" : "−"}${big(Math.abs(v))}</p>
                      <p className="text-[11.5px] text-fg-dim">{v === 0 ? "tidak ada bersih" : v > 0 ? "lebih banyak membeli" : "lebih banyak menjual"}</p>
                    </div>
                  ))}
                </div>
                <p className="mt-1.5 text-[11.5px] text-fg-dim">{m.whale.events} transaksi tercatat.</p>
              </Sub>
            )}
          </div>
        </Panel>
      </div>

      <details className="panel px-4 py-3 text-[12.5px] text-fg-dim">
        <summary className="cursor-pointer font-semibold text-fg">Catatan penting dan arti istilah</summary>
        <ul className="mt-2 space-y-1 leading-relaxed">
          {m.limitations.map((l) => <li key={l}>• {l}</li>)}
          <li>• Antrean order bisa dipasang lalu ditarik dalam hitungan detik. Jangan mengambil keputusan dari satu tampilan saja.</li>
          <li>• <b className="text-fg">bps</b> (basis poin): 100 bps = 1%. Contoh: 5 bps = 0,05%.</li>
          <li>• <b className="text-fg">Slippage</b>: selisih antara harga yang Anda harapkan dan harga yang benar-benar didapat.</li>
          <li>• <b className="text-fg">CVD</b>: total volume pembeli agresif dikurangi penjual agresif, dijumlahkan sepanjang waktu.</li>
        </ul>
      </details>
    </div>
  );
}
