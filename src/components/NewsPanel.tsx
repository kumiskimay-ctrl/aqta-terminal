"use client";

import { useEffect, useMemo, useState } from "react";
import { NEWS_SOURCES, mentions, type NewsGroup, type NewsItem, type NewsResponse } from "@/lib/news";
import { useTerminal } from "@/lib/store";

const REFRESH_MS = 3 * 60 * 1000;
const SOURCE = new Map(NEWS_SOURCES.map((s) => [s.id, s]));
const GROUP_TEXT: Record<NewsGroup, string> = {
  crypto: "text-tick",
  indonesia: "text-up",
  global: "text-wallet",
};

type Filter = "all" | "ticker" | NewsGroup;

const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hour12: false });
const day = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", weekday: "long", day: "numeric", month: "long" });

/** Feed berita gabungan ala terminal: waktu, kode sumber, judul. Klik membuka artikel di tab baru. */
export function NewsPanel() {
  const { asset } = useTerminal();
  const [data, setData] = useState<NewsResponse | null>(null);
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/news")
        .then((res) => res.json() as Promise<NewsResponse>)
        .then((next) => {
          if (!alive) return;
          setData(next);
          setError(false);
        })
        .catch(() => alive && setError(true));
    void load();
    const id = setInterval(() => { if (!document.hidden) void load(); }, REFRESH_MS);
    const onVisible = () => { if (!document.hidden) void load(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.items ?? []).filter((item: NewsItem) => {
      if (q && !item.title.toLowerCase().includes(q)) return false;
      if (filter === "all") return true;
      if (filter === "ticker") return mentions(item.title, asset.base, asset.name);
      return SOURCE.get(item.source)?.group === filter;
    });
  }, [data, filter, query, asset.base, asset.name]);

  const filters: [Filter, string][] = [
    ["all", "Semua"],
    ["ticker", asset.base],
    ["crypto", "Kripto"],
    ["indonesia", "Indonesia"],
    ["global", "Global"],
  ];

  let lastDay = "";

  return (
    <section aria-label="Berita" className="panel flex h-full min-h-0 flex-col">
      <h2 className="panel-title">
        <span>Berita</span>
        <span className="panel-meta">
          {data ? `${items.length} judul, diperbarui ${clock.format(data.at)}` : "memuat"}
        </span>
      </h2>

      <div className="flex flex-wrap items-center gap-1 border-b border-line px-2 py-1.5">
        {filters.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={filter === id}
            onClick={() => setFilter(id)}
            className="rounded-full px-2 py-px text-[11px] text-fg-dim hover:text-fg aria-pressed:bg-tick aria-pressed:font-semibold aria-pressed:text-canvas"
          >
            {label}
          </button>
        ))}
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Saring judul berita"
          placeholder="Saring judul"
          className="ml-auto h-5 w-24 min-w-0 rounded bg-raised px-1.5 text-[11px] outline-none placeholder:text-fg-dim focus:w-32"
        />
      </div>

      {data && data.failed.length > 0 && (
        <p className="border-b border-line px-2 py-1 text-[11px] text-fg-dim">
          Tidak terjangkau saat ini: {data.failed.join(", ")}.
        </p>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto">
        {!data && !error && <p className="px-2 py-3 text-fg-dim">Mengambil berita dari {NEWS_SOURCES.length} sumber.</p>}
        {error && !data && (
          <p className="px-2 py-3 text-down">Berita gagal dimuat. Periksa koneksi; pembaruan dicoba lagi tiap 3 menit.</p>
        )}
        {data && items.length === 0 && (
          <p className="px-2 py-3 text-fg-dim">
            {filter === "ticker"
              ? `Belum ada judul yang menyebut ${asset.base}. Pilih Semua untuk melihat seluruh feed.`
              : "Tidak ada judul yang cocok dengan saringan ini."}
          </p>
        )}
        <ul>
          {items.map((item) => {
            const source = SOURCE.get(item.source);
            const label = day.format(item.at);
            const header = label !== lastDay;
            lastDay = label;
            return (
              <li key={item.id}>
                {header && (
                  <p className="sticky top-0 bg-panel px-2 py-1 text-[11px] font-semibold text-fg-dim">{label}</p>
                )}
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="grid grid-cols-[2.4rem_1.9rem_minmax(0,1fr)] items-baseline gap-x-1.5 px-2 py-1 hover:bg-raised focus-visible:bg-raised"
                >
                  <time className="font-mono text-[11px] text-fg-dim">{clock.format(item.at)}</time>
                  <span
                    title={source?.name}
                    className={`font-mono text-[10.5px] font-semibold ${source ? GROUP_TEXT[source.group] : ""}`}
                  >
                    {source?.code}
                  </span>
                  <span className="line-clamp-2 leading-snug">{item.title}</span>
                </a>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
