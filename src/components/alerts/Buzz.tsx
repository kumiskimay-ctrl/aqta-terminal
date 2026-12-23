"use client";

import { AlignLeft, Sparkles, Tag, User } from "lucide-react";
import { useMemo, useState } from "react";
import type { BuzzData } from "@/app/api/buzz/route";
import { Notice, Panel, Pills, SkeletonRows, freshness, useApi } from "@/components/ui";
import { analyzeBuzz, detectCoins, isSpam, type BuzzRow } from "@/lib/buzzAnalysis";
import type { MarketsData } from "@/lib/types";
import { BuzzAnalysisPanel } from "./BuzzAnalysis";
import { catalog } from "@/lib/assets";
import { useTerminal } from "@/lib/store";
import { ago } from "./time";

/** Berita yang menyebut influencer + kripto, dengan koin yang disebut terdeteksi otomatis. */
export function Buzz() {
  const { data, error } = useApi<BuzzData>("/api/buzz", 45_000);
  const { coins, run } = useTerminal();
  const { data: market } = useApi<MarketsData>("/api/markets", 90_000);
  const [person, setPerson] = useState("all");
  const [coin, setCoin] = useState<string | null>(null);

  const people = useMemo(() => ["all", ...new Set((data?.items ?? []).flatMap((i) => i.people))], [data]);
  const rows = useMemo<BuzzRow[]>(() => {
    const crypto = catalog().filter((a) => a.cls === "crypto" && a.base.length >= 3).slice(0, 320).map((a) => ({ base: a.base, name: a.name }));
    return (data?.items ?? [])
      .filter((i) => person === "all" || i.people.includes(person))
      .map((i) => ({
        ...i,
        coins: detectCoins(i.title, i.tickers, crypto),
      }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, person, coins]);

  const analysis = useMemo(() => {
    const m = new Map<string, NonNullable<typeof market>["coins"][number]>();
    for (const c of market?.coins ?? []) if (!m.has(c.symbol.toUpperCase())) m.set(c.symbol.toUpperCase(), c);
    return analyzeBuzz(rows, m);
  }, [rows, market]);

  const items = useMemo(() => rows.filter((r) => !isSpam(r) && (!coin || r.coins.includes(coin))), [rows, coin]);

  return (
    <Panel title="Buzz influencer & berita pemicu" meta={freshness(data, error)} className="min-h-[60dvh]">
      <div className="border-b border-line/70 px-3 py-2.5">
        <Pills options={people.map((p) => [p, p === "all" ? "Semua" : p] as [string, string])} value={person} onChange={setPerson} />
      </div>
      {error && !data ? (
        <Notice error>{error}</Notice>
      ) : !data ? (
        <SkeletonRows rows={10} />
      ) : (
        <div className="grid gap-4 p-3 lg:grid-cols-[minmax(0,1fr)_440px]">
          <div className="order-first lg:order-last lg:sticky lg:top-3 lg:max-h-[calc(100dvh-8rem)] lg:self-start lg:overflow-y-auto">
            <BuzzAnalysisPanel a={analysis} active={coin} onPick={setCoin} />
          </div>
          <ul className="divide-y divide-line/50 lg:order-first">
            {items.length === 0 && <li className="px-4 py-10 text-center text-fg-dim">Tidak ada berita untuk filter ini.</li>}
            {items.map((i) => (
            <li key={i.id} className="px-4 py-2.5">
              <a href={i.url} target="_blank" rel="noopener noreferrer" className="font-medium leading-snug hover:text-tick">
                {i.title}
              </a>
              {i.gist && (
                <p className="mt-0.5 flex items-start gap-1.5 text-[12px] leading-snug text-fg-dim">
                  {i.gistKind === "src" ? <AlignLeft className="mt-[3px] size-3 shrink-0 text-fg-faint" aria-hidden /> : i.gistKind === "tag" ? <Tag className="mt-[3px] size-3 shrink-0 text-fg-faint" aria-hidden /> : <Sparkles className="mt-[3px] size-3 shrink-0 text-tick/70" aria-hidden />}
                  <span className="line-clamp-2">{i.gist}</span>
                </p>
              )}
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {i.people.map((p) => (
                  <span key={p} className="chip inline-flex items-center gap-1 text-violet">
                    <User className="size-3" aria-hidden />
                    {p}
                  </span>
                ))}
                {i.tags.map((t) => (
                  <span key={t} className="chip text-wallet">
                    {t}
                  </span>
                ))}
                {i.coins.map((c) => (
                  <button key={c} type="button" onClick={() => run({ type: "setTicker", symbol: c })} className="chip font-mono text-tick hover:bg-hover">
                    ${c}
                  </button>
                ))}
                <span className="text-[11px] text-fg-faint">
                  {i.source} · {ago(i.at)}
                </span>
              </div>
            </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}
