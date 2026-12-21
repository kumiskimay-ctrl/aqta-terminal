"use client";

import { useMemo, useState } from "react";
import type { NewsData } from "@/lib/stocks/newsApi";
import { AiButton } from "./AiResult";
import { Notice, Panel, Pills, freshness, useApi } from "@/components/ui";

const when = (t: number) => new Date(t).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Berita dan keterbukaan informasi dari RSS publik. Pengelompokan topik berbasis kata kunci, bukan AI. */
export function NewsView() {
  const { data, error } = useApi<NewsData>("/api/stocks/news", 10 * 60_000);
  const [topic, setTopic] = useState("Semua");
  const topics = useMemo(() => ["Semua", ...new Set((data?.items ?? []).flatMap((i) => i.topics))], [data]);
  const items = useMemo(() => (data?.items ?? []).filter((i) => topic === "Semua" || i.topics.includes(topic)), [data, topic]);
  return (
    <div className="flex flex-col gap-3">
      <Panel title="Sumber berita" meta={freshness(data, error)}>
        {!data ? (
          <Notice error={!!error}>{error ?? "Memuat..."}</Notice>
        ) : (
          <ul className="space-y-1 p-4 text-[13px]">
            {data.sources.map((s) => (
              <li key={s.name} className={s.ok ? "text-fg-dim" : "text-down"}>
                {s.ok ? "●" : "✕"} {s.name}: {s.ok ? `${s.count} artikel` : `gagal (${s.error})`}
              </li>
            ))}
            <li className="text-[12px] text-fg-faint">Hanya judul dan tautan ke sumber asli yang ditampilkan. Keterbukaan informasi resmi emiten tersedia di situs BEI (idx.co.id); belum ada integrasi otomatis ke sana.</li>
          </ul>
        )}
      </Panel>
      <AiButton body={{ kind: "news" }} label="Rangkum dengan AI" />
      {topics.length > 1 && <Pills<string> value={topic} onChange={setTopic} options={topics.map((t) => [t, t] as [string, string])} />}
      <Panel title="Berita terbaru" meta={`${items.length} artikel`}>
        {items.length === 0 ? (
          <Notice>{data ? "Tidak ada artikel untuk filter ini." : "Memuat..."}</Notice>
        ) : (
          <ul className="divide-y divide-line/70">
            {items.map((i) => (
              <li key={i.link} className="px-4 py-3">
                <a href={i.link} target="_blank" rel="noopener noreferrer" className="font-medium outline-none hover:text-tick focus-visible:underline">{i.title}</a>
                <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-fg-faint">
                  <span>{i.source} · {when(i.at)} WIB</span>
                  {i.tickers.map((t) => <span key={t} className="chip text-tick">{t}</span>)}
                  {i.topics.map((t) => <span key={t} className="chip text-fg-dim">{t}</span>)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
