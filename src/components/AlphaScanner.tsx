"use client";

import { useState } from "react";
import type { AlphaData } from "@/app/api/dex/alpha/route";
import { MemePortfolio, useMemePaper } from "@/components/MemePaper";
import { CoinIcon, Notice, Panel, Pills, SkeletonRows, useApi } from "@/components/ui";
import { price, usd } from "@/lib/format";
import type { Alpha } from "@/server/alpha";

const NETS: [string, string][] = [["base", "Base"], ["eth", "Ethereum"], ["bsc", "BNB Chain"], ["arbitrum", "Arbitrum"], ["polygon_pos", "Polygon"], ["avax", "Avalanche"], ["solana", "Solana"]];
const PART: Record<string, string> = { onchain: "Tekanan beli", growth: "Jumlah pembeli", liquidity: "Likuiditas", tokenomics: "Tokenomics" };
const COLS = "grid grid-cols-[minmax(0,1fr)_72px_84px] items-center gap-3 px-4 md:grid-cols-[minmax(0,1.6fr)_120px_90px_repeat(3,minmax(0,1fr))_130px]";
const dash = (v: number | null | undefined, suffix = "") => (v == null ? "–" : `${Number.isInteger(v) ? v.toLocaleString("en-US") : v.toFixed(1)}${suffix}`);

function level(risk: number | null): [string, string] {
  if (risk == null) return ["Belum dicek", "text-fg-faint"];
  if (risk >= 50) return ["Tinggi", "text-down"];
  return risk > 0 ? ["Waspada", "text-tick"] : ["Tanpa flag", "text-up"];
}

function Bar({ value, className = "bg-tick" }: { value: number; className?: string }) {
  return (
    <span className="block h-1.5 w-full overflow-hidden rounded-full bg-raised">
      <span className={`block h-full ${className}`} style={{ width: `${Math.min(100, value)}%` }} />
    </span>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 border-b border-line/60 py-1.5">
      <dt className="text-fg-dim">{label}</dt>
      <dd className="font-mono">{value}</dd>
    </div>
  );
}

function Row({ t, onOpen, buy }: { t: Alpha; onOpen: (net: string, addr: string) => void; buy: (t: Alpha, amount: number) => string }) {
  const [amount, setAmount] = useState("100");
  const [note, setNote] = useState("");
  const cap = t.mcap ?? t.fdv;
  const [risk, tone] = level(t.risk);
  const buyers = t.buyers24h ?? 0;
  const sellers = t.sellers24h ?? 0;
  return (
    <details className="group border-t border-line/70">
      <summary className={`${COLS} cursor-pointer list-none py-2.5 hover:bg-hover group-open:bg-raised`}>
        <span className="flex min-w-0 items-center gap-3">
          <CoinIcon src={t.base.image} symbol={t.base.symbol} size={30} />
          <span className="min-w-0">
            <b className="block truncate">{t.base.symbol}</b>
            <span className="block truncate text-xs text-fg-dim">{t.category}</span>
          </span>
        </span>
        <span className="flex items-center gap-2 font-mono">
          <b className="w-6">{t.score}</b>
          <span className="hidden flex-1 md:block"><Bar value={t.score} /></span>
        </span>
        <span className={`text-xs font-semibold ${tone}`}>{risk}</span>
        <span className="hidden text-right font-mono md:block">{cap ? usd(cap) : "–"}</span>
        <span className="hidden text-right font-mono md:block">{t.liquidity ? usd(t.liquidity) : "–"}</span>
        <span className="hidden text-right font-mono md:block">{dash(t.security?.holders)}</span>
        <span className="hidden md:block">
          <span className="mb-1 flex justify-between font-mono text-xs"><span className="text-up">{buyers}</span><span className="text-down">{sellers}</span></span>
          <span className="block rounded-full bg-down/60"><Bar value={(buyers / Math.max(buyers + sellers, 1)) * 100} className="bg-up" /></span>
        </span>
      </summary>
      <div className="grid gap-x-8 gap-y-5 bg-canvas px-4 py-4 text-sm lg:grid-cols-3">
        <section>
          <h4 className="mb-2 font-semibold">Rincian skor</h4>
          {Object.entries(t.parts).map(([k, v]) => (
            <div key={k} className="mb-2 grid grid-cols-[120px_1fr_32px] items-center gap-2">
              <span className="text-fg-dim">{PART[k] ?? k}</span><Bar value={v} /><span className="text-right font-mono">{Math.round(v)}</span>
            </div>
          ))}
          <p className="text-xs text-fg-faint">Mencakup {t.coverage}% bobot.</p>
        </section>
        <section>
          <h4 className="mb-1 font-semibold">Kontrak dan holder</h4>
          {t.risks.map((r) => <p key={r} className="text-down">{r}</p>)}
          <dl>
            <Line label="Top 10 (non-kontrak)" value={dash(t.security?.top10, "%")} />
            <Line label="Dipegang creator" value={dash(t.security?.creator, "%")} />
            <Line label="LP terkunci" value={dash(t.security?.lpLocked, "%")} />
            <Line label="Jual, dampak ~2%" value={t.exitUsd ? usd(t.exitUsd) : "–"} />
          </dl>
          <p className="mt-2 text-xs text-fg-faint">Tanpa flag bukan berarti aman.</p>
        </section>
        <section>
          <h4 className="mb-1 font-semibold">Target valuasi</h4>
          <dl>
            {cap ? [10, 100, 1000].map((x) => (
              <Line key={x} label={`${x}× (${usd(cap * x)})`} value={t.price ? `$${price(t.price * x)}` : "–"} />
            )) : null}
          </dl>
          <p className="mt-2 text-xs text-fg-faint">Basis {t.mcap ? "market cap" : "FDV"}, supply dianggap tetap.</p>
          <button type="button" onClick={() => onOpen(t.network, t.address)} className="mt-3 rounded-lg bg-tick px-3 py-1.5 font-semibold text-canvas">Buka chart</button>
          <div className="mt-3 flex items-center gap-2">
            <span className="text-fg-dim">$</span>
            <input aria-label="Nominal simulasi (USD)" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-24 rounded-lg border border-line bg-panel px-2 py-1.5 font-mono" />
            <button type="button" onClick={() => setNote(buy(t, Number(amount)))} className="rounded-lg border border-up px-3 py-1.5 font-semibold text-up">Beli simulasi</button>
          </div>
          <p role="status" className="mt-1 text-xs text-fg-dim">{note}</p>
        </section>
      </div>
    </details>
  );
}

export function AlphaScanner({ onOpen }: { onOpen: (net: string, addr: string) => void }) {
  const [net, setNet] = useState("base");
  const [hideRisky, setHideRisky] = useState(false);
  const { data, error } = useApi<AlphaData>(`/api/dex/alpha?net=${net}`, 180_000);
  const paper = useMemePaper();
  const rows = (data?.tokens ?? []).filter((t) => !hideRisky || (t.risk != null && t.risk < 50));
  return (
    <div className="flex flex-col gap-3">
    <MemePortfolio paper={paper} />
    <Panel title="Alpha scanner" meta={data ? `${data.scanned} token dipindai, ${new Date(data.at).toLocaleTimeString("id-ID")}${data.stale ? " (cache lama)" : ""}` : undefined}>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <Pills options={NETS} value={net} onChange={setNet} />
        <label className="flex items-center gap-2 text-sm text-fg-dim">
          <input type="checkbox" checked={hideRisky} onChange={(e) => setHideRisky(e.target.checked)} />
          Sembunyikan risiko tinggi dan belum dicek
        </label>
      </div>
      {error && <Notice>{error}</Notice>}
      {!data && !error && <SkeletonRows />}
      {data && (
        <>
          <div className={`${COLS} border-t border-line/70 py-2 text-xs text-fg-faint`}>
            <span>Token</span><span>Skor</span><span>Risiko</span>
            <span className="hidden text-right md:block">MC / FDV</span>
            <span className="hidden text-right md:block">Likuiditas</span>
            <span className="hidden text-right md:block">Holder</span>
            <span className="hidden md:block">Pembeli / penjual 24j</span>
          </div>
          {rows.map((t) => <Row key={t.id} t={t} onOpen={onOpen} buy={paper.buy} />)}
          {!rows.length && <Notice>Tidak ada token yang lolos. Ganti chain atau matikan filter.</Notice>}
          <p className="border-t border-line/70 px-4 py-3 text-xs text-fg-faint">
            Skor belum divalidasi historis dan bukan peluang naik. Founder, fundamental dan sentimen belum dinilai. Sumber: GeckoTerminal ({data.sources}/6 halaman) dan GoPlus.
          </p>
        </>
      )}
    </Panel>
    </div>
  );
}
