"use client";

import { useMemo, useState } from "react";
import type { NewsData } from "@/lib/stocks/newsApi";
import { headlineSentiment } from "@/lib/stocks/newsInsight";
import { Notice, Panel, Pills, freshness, useApi } from "@/components/ui";
import { NewsDetail, NewsOverview, SentimentChip, stocksOf } from "./NewsAnalysis";
import { useIdx } from "./shared";

const when = (t: number) => new Date(t).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Berita dari RSS publik (kiri) dengan panel analisis (kanan; di HP muncul di bawah berita yang dipilih). */
export function NewsView() {
  const { data, error } = useApi<NewsData>("/api/stocks/news", 10 * 60_000);
  const idx = useIdx();
  const [topic, setTopic] = useState("Semua");
  const [picked, setPicked] = useState<string | null>(null);
  const rows = useMemo(() => new Map((idx.data?.rows ?? []).map((r) => [r.code, r])), [idx.data]);
  const topics = useMemo(() => ["Semua", ...new Set((data?.items ?? []).flatMap((i) => i.topics))], [data]);
  const items = useMemo(() => (data?.items ?? []).filter((i) => topic === "Semua" || i.topics.includes(topic)), [data, topic]);
  const selected = items.find((i) => i.link === picked) ?? null;

  return (
    <div className="flex flex-col gap-3">
      {topics.length > 1 && <Pills<string> value={topic} onChange={setTopic} options={topics.map((t) => [t, t] as [string, string])} />}
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_24rem] xl:grid-cols-[minmax(0,1fr)_28rem]">
        <Panel title="Berita terbaru" meta={`${items.length} artikel · ${freshness(data, error)}`}>
          {items.length === 0 ? (
            <Notice error={!!error}>{error ?? (data ? "Tidak ada artikel untuk filter ini." : "Memuat...")}</Notice>
          ) : (
            <ul className="divide-y divide-line/70">
              {items.map((i) => {
                const active = i.link === picked;
                return (
                  <li key={i.link}>
                    <button type="button" aria-pressed={active} onClick={() => setPicked(active ? null : i.link)} className="w-full px-4 py-3 text-left transition-colors hover:bg-raised/60 aria-pressed:bg-raised aria-pressed:shadow-[inset_3px_0_0_var(--color-tick)]">
                      <span className="block font-medium">{i.title}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-fg-faint">
                        <span>{i.source} · {when(i.at)} WIB</span>
                        <SentimentChip value={headlineSentiment(i.title).label} />
                        {stocksOf(i).map((t) => <span key={t} className="chip text-tick">{t}</span>)}
                        {i.topics.map((t) => <span key={t} className="chip">{t}</span>)}
                      </span>
                    </button>
                    {active && <div className="border-t border-line/70 bg-canvas/40 lg:hidden"><NewsDetail item={i} rows={rows} /></div>}
                  </li>
                );
              })}
            </ul>
          )}
          {data && (
            <p className="border-t border-line/70 px-4 py-3 text-[12px] text-fg-faint">
              {data.sources.map((s) => `${s.name}: ${s.ok ? `${s.count} artikel` : `gagal (${s.error})`}`).join(" · ")}. Keterbukaan informasi resmi ada di idx.co.id.
            </p>
          )}
        </Panel>
        <aside aria-label="Analisis berita" className="panel sticky top-3 hidden max-h-[calc(100dvh-7rem)] overflow-y-auto! lg:block">
          <h2 className="panel-title border-b border-line/70">
            <span>{selected ? "Analisis berita" : "Suasana berita"}</span>
            {selected && <button type="button" onClick={() => setPicked(null)} className="text-[12px] font-normal text-fg-dim hover:text-fg">Tutup</button>}
          </h2>
          {selected ? <NewsDetail key={selected.link} item={selected} rows={rows} /> : <NewsOverview items={items} rows={rows} onPick={setPicked} />}
        </aside>
      </div>
    </div>
  );
}
