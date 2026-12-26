"use client";

import { useEffect, useState } from "react";
import { friendlyError } from "@/lib/clientError";
import { Notice, Panel } from "@/components/ui";
import type { QuantReport, StrategyId } from "@/server/quant/report";
import { ReportView } from "./ReportView";
import { RiwayatUji } from "./RiwayatUji";

const NAMES: Record<StrategyId, string> = {
  tsmom: "Ikuti tren satu koin",
  xsmom: "Beli koin terkuat, jual yang terlemah",
  rotation: "Pindah ke koin yang mengalahkan BTC",
  pairs: "Dua koin yang bergerak berpasangan",
  carry: "Ambil bunga funding tanpa menebak arah",
  cvd: "Ikuti dominasi pembeli atau penjual",
};
const DESC: Record<StrategyId, string> = {
  tsmom: "Beli saat harga sedang naik, keluar saat turun. Ukuran posisi mengecil saat pasar bergejolak.",
  xsmom: "Pegang koin yang naik paling kuat dan jual yang paling lemah, sehingga tidak bergantung pada arah pasar.",
  rotation: "Pegang hanya koin yang lebih kuat dari BTC. Bila tidak ada, tetap di kas.",
  pairs: "Dua koin yang biasanya bergerak bersama. Beli yang murah dan jual yang mahal saat jaraknya melebar.",
  carry: "Beli spot dan short perpetual dengan jumlah sama. Penghasilan dari funding, risiko arah harga hampir nol.",
  cvd: "Masuk searah pembeli atau penjual agresif yang dominan di pasar.",
};

/** Menjalankan backtest walk-forward penuh untuk satu strategi dan menampilkan laporan. */
export function LabTab({ allowed, initial, coin, coinB, autorun = false }: { allowed: StrategyId[]; initial?: StrategyId; coin: string; coinB?: string; autorun?: boolean }) {
  const [strategy, setStrategy] = useState<StrategyId>(initial ?? allowed[0]);
  const [a, setA] = useState(coin);
  const [b, setB] = useState(coinB ?? "ETH");
  const [fee, setFee] = useState("5");
  const [slip, setSlip] = useState("2");
  const [rep, setRep] = useState<QuantReport | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => setA(coin), [coin]);
  useEffect(() => { if (coinB) setB(coinB); }, [coinB]);

  const run = async (override?: Partial<{ strategy: StrategyId; a: string; b: string }>) => {
    setBusy(true);
    setErr(null);
    const st = override?.strategy ?? strategy;
    const A = override?.a ?? a;
    const B = override?.b ?? b;
    try {
      const q = new URLSearchParams({ strategy: st, coin: A.trim(), coinB: B.trim(), fee, slip });
      const r = await fetch(`/api/quant/report?${q}`);
      const body = await r.json();
      if (!r.ok || body.error) throw new Error(body.error ?? `Gagal (${r.status})`);
      setRep(body);
    } catch (e) {
      setErr(friendlyError(e, "Backtest belum bisa dijalankan. Coba lagi sebentar lagi."));
      setRep(null);
    }
    setBusy(false);
  };
  useEffect(() => { if (autorun) void run(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [coin, coinB]);

  const multi = strategy === "xsmom" || strategy === "rotation";
  return (
    <div className="flex flex-col gap-3">
      <Panel title="Uji strategi pada data masa lalu" meta="hasil dihitung di data yang tidak dipakai untuk memilih parameter">
        <div className="space-y-4 p-4">
          {allowed.length > 1 && (
            <div>
              <p className="mb-2 text-[12.5px] font-medium">1. Pilih strategi</p>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {allowed.map((st) => (
                  <button key={st} type="button" onClick={() => setStrategy(st)} aria-pressed={strategy === st} className={`rounded-xl border p-3 text-left transition ${strategy === st ? "border-tick bg-tick/10" : "border-line/70 bg-canvas/30 hover:border-line-strong"}`}>
                    <p className={`text-[13.5px] font-semibold ${strategy === st ? "text-tick" : ""}`}>{NAMES[st]}</p>
                    <p className="mt-1 text-[12px] leading-snug text-fg-dim">{DESC[st]}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
          {allowed.length === 1 && <p className="text-[12.5px] leading-relaxed text-fg-dim">{DESC[strategy]}</p>}
          <div>
            <p className="mb-2 text-[12.5px] font-medium">{allowed.length > 1 ? "2. Atur koin dan biaya" : "Atur koin dan biaya"}</p>
            <div className="flex flex-wrap items-end gap-3">
              {!multi && (
                <label className="block text-[12px] text-fg-dim">
                  {strategy === "pairs" ? "Koin pertama" : "Koin"}
                  <input className="input mt-1 h-10 w-28" value={a} onChange={(e) => setA(e.target.value.toUpperCase())} />
                </label>
              )}
              {strategy === "pairs" && (
                <label className="block text-[12px] text-fg-dim">
                  Koin kedua
                  <input className="input mt-1 h-10 w-28" value={b} onChange={(e) => setB(e.target.value.toUpperCase())} />
                </label>
              )}
              <label className="block text-[12px] text-fg-dim">Biaya transaksi<span className="ml-1 text-fg-faint">(bps per sisi)</span><input className="input mt-1 h-10 w-28" inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} /></label>
              <label className="block text-[12px] text-fg-dim">Selisih harga<span className="ml-1 text-fg-faint">(slippage, bps)</span><input className="input mt-1 h-10 w-28" inputMode="decimal" value={slip} onChange={(e) => setSlip(e.target.value)} /></label>
              <button className="btn btn-primary h-10 px-5" onClick={() => run()} disabled={busy}>{busy ? "Menghitung… (10–40 detik)" : "Jalankan uji"}</button>
            </div>
            <p className="mt-2 text-[11.5px] text-fg-dim">100 bps = 1%. Nilai awal (5 dan 2) cocok untuk futures Binance reguler.</p>
          </div>
        </div>
        <p className="border-t border-line/70 px-4 py-2.5 text-[11.5px] leading-relaxed text-fg-dim">
          Memakai seluruh histori nyata Binance. Parameter hanya dipilih dari data latih, dan angka utama selalu dari periode uji yang terpisah. {multi ? "Daftar koin: ±26 perpetual dengan volume terbesar saat ini, jadi hasil cenderung lebih bagus dari kenyataan (survivorship bias)." : ""}
        </p>
      </Panel>
      {err && <Notice error>{err}</Notice>}
      {busy && !rep && <Notice>Mengambil histori lengkap dan menjalankan pengujian. Biasanya 10–40 detik…</Notice>}
      {rep && <ReportView r={rep} />}
      <RiwayatUji refreshKey={rep?.at} />
    </div>
  );
}
