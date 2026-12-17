"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { MemesData } from "@/app/api/memes/route";
import { Icon } from "@/components/icons";
import { CoinIcon, Delta, Notice, Pills, SkeletonRows, freshness, useApi } from "@/components/ui";
import { price, usd } from "@/lib/format";
import type { Signal } from "@/server/dex";

const CHAIN_LABEL: Record<string, string> = { solana: "Solana", base: "Base", bsc: "BNB", ethereum: "Ethereum", arbitrum: "Arbitrum" };

function ScoreRing({ score }: { score: number }) {
  const r = 18;
  const c = 2 * Math.PI * r;
  const color = score >= 70 ? "#2fe08a" : score >= 45 ? "#ffab2e" : "#ff5d73";
  return (
    <svg width="48" height="48" viewBox="0 0 48 48" className="shrink-0">
      <circle cx="24" cy="24" r={r} fill="none" stroke="var(--color-raised)" strokeWidth="5" />
      <circle cx="24" cy="24" r={r} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${(score / 100) * c} ${c}`} transform="rotate(-90 24 24)" />
      <text x="24" y="28" textAnchor="middle" fontSize="13" fontWeight="700" fill={color} fontFamily="var(--font-data)">
        {score}
      </text>
    </svg>
  );
}

function Card({ s }: { s: Signal }) {
  const twitter = s.socials.find((x) => x.type === "twitter");
  const tg = s.socials.find((x) => x.type === "telegram");
  const web = s.socials.find((x) => x.type === "web");
  const buyPct = s.buys1h + s.sells1h ? (s.buys1h / (s.buys1h + s.sells1h)) * 100 : 50;
  return (
    <div className="panel flex flex-col gap-3 p-4">
      <div className="flex items-start gap-3">
        <CoinIcon src={s.image} symbol={s.symbol} size={40} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-[15px] font-semibold">{s.symbol}</span>
            <span className="chip">{CHAIN_LABEL[s.chain] ?? s.chain}</span>
          </div>
          <p className="truncate text-[12px] text-fg-dim">{s.name}</p>
        </div>
        <ScoreRing score={s.score} />
      </div>
      <div className="grid grid-cols-3 gap-2 text-[11.5px]">
        <div>
          <p className="text-fg-faint">Harga</p>
          <p className="font-mono">${price(s.price)}</p>
        </div>
        <div>
          <p className="text-fg-faint">Mcap</p>
          <p className="font-mono">{usd(s.mcap)}</p>
        </div>
        <div>
          <p className="text-fg-faint">Likuiditas</p>
          <p className="font-mono">{usd(s.liquidity)}</p>
        </div>
        <div>
          <p className="text-fg-faint">Vol 1j</p>
          <p className="font-mono">{usd(s.vol1h)}</p>
        </div>
        <div>
          <p className="text-fg-faint">Vol 24j</p>
          <p className="font-mono">{usd(s.vol24h)}</p>
        </div>
        <div>
          <p className="text-fg-faint">Umur</p>
          <p className="font-mono">{s.ageH == null ? "–" : s.ageH < 24 ? `${s.ageH.toFixed(0)} jam` : `${(s.ageH / 24).toFixed(0)} hari`}</p>
        </div>
      </div>
      <div className="grid grid-cols-4 gap-1 text-center text-[11px]">
        {(["5m", "1j", "6j", "24j"] as const).map((k, i) => (
          <div key={k} className="rounded-lg bg-raised/60 py-1">
            <p className="text-fg-faint">{k}</p>
            <Delta value={[s.ch5m, s.ch1h, s.ch6h, s.ch24h][i]} digits={1} />
          </div>
        ))}
      </div>
      <div>
        <div className="flex justify-between text-[11px] text-fg-dim">
          <span className="text-up">{s.buys1h} beli</span>
          <span>transaksi 1 jam</span>
          <span className="text-down">{s.sells1h} jual</span>
        </div>
        <div className="mt-1 flex h-1.5 overflow-hidden rounded-full bg-raised">
          <div className="bg-up" style={{ width: `${buyPct}%` }} />
          <div className="flex-1 bg-down" />
        </div>
      </div>
      {s.reasons.length > 0 && (
        <ul className="space-y-0.5 text-[12px] text-up">
          {s.reasons.slice(0, 4).map((r) => (
            <li key={r}>✓ {r}</li>
          ))}
        </ul>
      )}
      {s.risks.length > 0 && (
        <ul className="space-y-0.5 text-[12px] text-down">
          {s.risks.map((r) => (
            <li key={r}>⚠ {r}</li>
          ))}
        </ul>
      )}
      <div className="mt-auto flex flex-wrap gap-2">
        <Link href={`/dex?net=${encodeURIComponent(s.chain)}&addr=${encodeURIComponent(s.pair)}`} className="btn btn-primary h-8 text-[12px]">
          Chart & transaksi
        </Link>
        <a href={s.url} target="_blank" rel="noopener noreferrer" className="btn h-8 text-[12px]">
          DexScreener <Icon name="external" size={12} />
        </a>
        {twitter && (
          <a href={twitter.url} target="_blank" rel="noopener noreferrer" className="btn h-8 text-[12px]">
            X
          </a>
        )}
        {tg && (
          <a href={tg.url} target="_blank" rel="noopener noreferrer" className="btn h-8 text-[12px]">
            Telegram
          </a>
        )}
        {web && (
          <a href={web.url} target="_blank" rel="noopener noreferrer" className="btn h-8 text-[12px]">
            Web
          </a>
        )}
        <button type="button" onClick={() => navigator.clipboard?.writeText(s.address)} className="btn h-8 text-[12px]" title={s.address}>
          <Icon name="copy" size={13} /> CA
        </button>
      </div>
    </div>
  );
}

/** Radar memecoin dengan skor potensi & daftar risiko. */
export function MemeRadar() {
  const { data, error } = useApi<MemesData>("/api/memes", 60_000);
  const [chain, setChain] = useState("all");
  const [minScore, setMinScore] = useState("0");
  const [sort, setSort] = useState<"score" | "new" | "vol">("score");

  const list = useMemo(() => {
    const l = (data?.signals ?? []).filter((s) => (chain === "all" || s.chain === chain) && s.score >= Number(minScore));
    if (sort === "new") return [...l].sort((a, b) => (a.ageH ?? 1e9) - (b.ageH ?? 1e9));
    if (sort === "vol") return [...l].sort((a, b) => (b.vol1h ?? 0) - (a.vol1h ?? 0));
    return l;
  }, [data, chain, minScore, sort]);

  return (
    <div className="flex flex-col gap-3">
      <div className="panel flex flex-col gap-2 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <Pills
            options={[
              ["all", "Semua chain"],
              ["solana", "Solana"],
              ["base", "Base"],
              ["bsc", "BNB"],
              ["ethereum", "Ethereum"],
            ]}
            value={chain}
            onChange={setChain}
          />
          <Pills
            options={[
              ["0", "Semua skor"],
              ["45", "Skor ≥ 45"],
              ["70", "Skor ≥ 70 (paling berpotensi)"],
            ]}
            value={minScore}
            onChange={setMinScore}
          />
          <Pills
            options={[
              ["score", "Urut: skor"],
              ["vol", "Urut: volume 1j"],
              ["new", "Urut: terbaru"],
            ]}
            value={sort}
            onChange={setSort}
          />
          <span className="ml-auto text-[11px] text-fg-faint">{freshness(data, error)}</span>
        </div>
        <p className="text-[11.5px] text-fg-faint">
          Skor 0–100 dari momentum volume, tekanan beli, kenaikan harga, likuiditas, umur pair, sosial, dan promosi. Memecoin sangat berisiko: banyak yang rug pull. Selalu cek kontrak sebelum membeli.
        </p>
      </div>
      {error && !data ? (
        <Notice error>{error}</Notice>
      ) : !data ? (
        <SkeletonRows rows={8} />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {list.slice(0, 60).map((s) => (
            <Card key={s.key} s={s} />
          ))}
        </div>
      )}
    </div>
  );
}
