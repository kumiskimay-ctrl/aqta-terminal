"use client";

import { useState } from "react";
import type { AlphaData } from "@/app/api/dex/alpha/route";
import { Notice, SkeletonRows, useApi } from "@/components/ui";
import { price, usd } from "@/lib/format";

const NETS = [["base", "Base"], ["eth", "Ethereum"], ["bsc", "BNB Chain"], ["arbitrum", "Arbitrum"], ["polygon_pos", "Polygon"], ["avax", "Avalanche"], ["solana", "Solana"]];
const show = (v: number | null | undefined, unit = "%") => (v == null ? "tidak tersedia" : `${v.toFixed(unit ? 1 : 0)}${unit}`);

export function AlphaScanner({ onOpen }: { onOpen: (net: string, addr: string) => void }) {
  const [net, setNet] = useState("base");
  const { data, error } = useApi<AlphaData>(`/api/dex/alpha?net=${net}`, 180_000);
  return (
    <div className="flex flex-col gap-3">
      <select aria-label="Chain" value={net} onChange={(e) => setNet(e.target.value)} className="self-start rounded-lg border border-line bg-panel px-3 py-2 text-sm">
        {NETS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>
      <p className="max-w-[75ch] text-sm text-fg-dim">
        Skor hanya memakai data yang tersedia (maksimal 65% bobot). Founder, fundamental dan sentimen belum dinilai. Bobot belum divalidasi secara historis, jadi skor bukan probabilitas kenaikan.
      </p>
      {error && <Notice>{error}</Notice>}
      {!data && !error && <SkeletonRows />}
      {data && (
        <>
          <p className="text-xs text-fg-faint">
            GeckoTerminal ({data.sources}/6 halaman) dan GoPlus. {data.scanned} token dipindai, {data.tokens.length} teratas ditampilkan. Data {new Date(data.at).toLocaleString("id-ID")}{data.stale ? " (cache lama)" : ""}.
          </p>
          {!data.tokens.length && <Notice>Tidak ada token yang lolos filter. Coba chain lain.</Notice>}
          {data.tokens.map((t) => {
            const cap = t.mcap ?? t.fdv;
            return (
              <details key={t.id} className="rounded-xl border border-line bg-panel px-4 py-3">
                <summary className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-1">
                  <b className="min-w-24">{t.base.symbol}</b>
                  <span className={t.category === "Risiko tinggi" ? "text-down" : "text-tick"}>{t.category}</span>
                  <span className="ml-auto text-sm">Skor {t.score} <span className="text-fg-faint">(data {t.coverage}%)</span></span>
                  <span className="text-sm">Risiko {t.risk ?? "?"}</span>
                  <span className="text-sm text-fg-dim">{t.mcap ? "MC" : "FDV"} {cap ? usd(cap) : "–"}</span>
                </summary>
                <div className="mt-3 grid gap-4 text-sm sm:grid-cols-3">
                  <div>
                    <h4 className="font-semibold">On-chain</h4>
                    <p>Likuiditas {t.liquidity ? usd(t.liquidity) : "–"}</p>
                    <p>Pembeli/penjual unik 24j: {t.buyers24h ?? "?"}/{t.sellers24h ?? "?"}</p>
                    <p>Holder: {show(t.security?.holders, "")}</p>
                    <p>Top 10 (non-kontrak): {show(t.security?.top10)}</p>
                    <p>Creator: {show(t.security?.creator)}</p>
                    <p>LP terkunci: {show(t.security?.lpLocked)}</p>
                  </div>
                  <div>
                    <h4 className="font-semibold">Target valuasi</h4>
                    {cap && [10, 100, 1000].map((x) => (
                      <p key={x}>{x}×: {usd(cap * x)}{t.price ? `, harga ${price(t.price * x)}` : ""}</p>
                    ))}
                    <p className="text-fg-faint">Asumsi supply tetap; unlock belum dihitung.</p>
                    <p>Estimasi jual dengan dampak sekitar 2%: {t.exitUsd ? usd(t.exitUsd) : "–"}</p>
                  </div>
                  <div>
                    <h4 className="font-semibold">Risiko</h4>
                    {t.risks.map((r) => <p key={r} className="text-down">{r}</p>)}
                    {!t.security && <p>Kontrak belum diperiksa.</p>}
                    {t.security && !t.risks.length && <p>Tidak ada tanda dari pemeriksaan otomatis. Ini bukan jaminan aman.</p>}
                    <button onClick={() => onOpen(t.network, t.address)} className="mt-2 underline">Buka chart dan transaksi</button>
                  </div>
                </div>
              </details>
            );
          })}
        </>
      )}
    </div>
  );
}
