"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { NewsData } from "@/lib/stocks/newsApi";
import { Notice, Panel, Pills, freshness } from "@/components/ui";
import { MaterialChip, NewsDetail, NewsOverview, SentimentChip, sentimentOf, stocksFor } from "./NewsAnalysis";
import { useIdx } from "./shared";

const when = (t: number) => new Date(t).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Memuat berita + analisis AI otomatis. Selama masih ada yang menunggu dianalisis, halaman menyegarkan diri tiap 20 detik. */
function useNews() {
  const [data, setData] = useState<NewsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/stocks/news");
      if (res.status === 401) { window.location.href = "/login"; return; }
      const body = (await res.json()) as NewsData & { error?: string };
      if (!res.ok || body.error) setError(body.error ?? `Permintaan gagal (${res.status})`);
      else { setData(body); setError(null); }
    } catch {
      setError("Server terminal tidak menjawab. Coba muat ulang halaman.");
    }
  }, []);
  const waiting = (data?.aiStatus?.pending ?? 0) > 0 && !data?.aiStatus?.error;
  useEffect(() => {
    void load();
    const id = setInterval(() => { if (!document.hidden) void load(); }, waiting ? 20_000 : 5 * 60_000);
    const onVisible = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", onVisible); };
  }, [load, waiting]);
  return { data, error, waiting };
}

/** Berita media + keterbukaan informasi IDX (kiri), dianalisis AI otomatis; panel analisis di kanan (di HP muncul di bawah berita yang dipilih). */
export function NewsView() {
  const { data, error, waiting } = useNews();
  const idx = useIdx();
  const [topic, setTopic] = useState("Semua");
  const [kind, setKind] = useState<"all" | "idx" | "berita">("all");
  const [picked, setPicked] = useState<string | null>(null);
  const rows = useMemo(() => new Map((idx.data?.rows ?? []).map((r) => [r.code, r])), [idx.data]);
  const all = useMemo(() => (data?.items ?? []).filter((i) => kind === "all" || (kind === "idx") === (i.kind === "idx")), [data, kind]);
  const topics = useMemo(() => ["Semua", ...new Set(all.flatMap((i) => i.topics))], [all]);
  const items = useMemo(() => all.filter((i) => topic === "Semua" || i.topics.includes(topic)), [all, topic]);
  const selected = items.find((i) => i.link === picked) ?? null;
  const ai = data?.ai;
  const st = data?.aiStatus;
  const nIdx = (data?.items ?? []).filter((i) => i.kind === "idx").length;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Pills<"all" | "idx" | "berita"> value={kind} onChange={(k) => { setKind(k); setTopic("Semua"); }} options={[["all", "Semua sumber"], ["idx", `Keterbukaan IDX (${nIdx})`], ["berita", "Berita media"]]} />
        {topics.length > 1 && <Pills<string> value={topic} onChange={setTopic} options={topics.map((t) => [t, t] as [string, string])} />}
      </div>
      {st && (
        <p className={`rounded-lg border px-3 py-2 text-[12.5px] ${st.error ? "border-warn/40 bg-warn/5 text-warn" : "border-line text-fg-dim"}`}>
          {!st.enabled
            ? "Sentimen saat ini dihitung dari kata kunci judul berita."
            : st.error
              ? "Analisis AI sedang dijeda sebentar dan akan dicoba lagi otomatis."
              : `Analisis AI otomatis: ${st.analyzed} dari ${st.total} sudah selesai${waiting ? `, ${st.pending} sedang diproses (halaman menyegarkan sendiri)` : ""}${st.failed ? `, ${st.failed} gagal setelah dicoba ulang` : ""}.`}
        </p>
      )}
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_24rem] xl:grid-cols-[minmax(0,1fr)_28rem]">
        <Panel title="Berita & keterbukaan informasi" meta={`${items.length} item · ${freshness(data, error)}`}>
          {items.length === 0 ? (
            <Notice error={!!error}>{error ?? (data ? "Tidak ada item untuk filter ini." : "Memuat...")}</Notice>
          ) : (
            <ul className="divide-y divide-line/70">
              {items.map((i) => {
                const active = i.link === picked;
                const a = ai?.[i.link];
                return (
                  <li key={i.link}>
                    <button type="button" aria-pressed={active} onClick={() => setPicked(active ? null : i.link)} className="w-full px-4 py-3 text-left transition-colors hover:bg-raised/60 aria-pressed:bg-raised aria-pressed:shadow-[inset_3px_0_0_var(--color-tick)]">
                      <span className="block font-medium">{i.title}</span>
                      {a && a.model !== "aturan" && <span className="mt-1 line-clamp-2 block text-[12.5px] text-fg-dim">{a.ringkasan}</span>}
                      <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-fg-faint">
                        <span>{i.kind === "idx" ? "IDX" : i.source} · {when(i.at)} WIB</span>
                        <SentimentChip value={sentimentOf(i, a)} />
                        <MaterialChip ai={a} />
                        {stocksFor(i, a).map((t) => <span key={t} className="chip text-tick">{t}</span>)}
                        {i.topics.filter((t) => t !== "Keterbukaan IDX").map((t) => <span key={t} className="chip">{t}</span>)}
                        {st?.enabled && !a && <span className="chip text-fg-faint">{waiting ? "AI memproses…" : "AI belum"}</span>}
                      </span>
                    </button>
                    {active && <div className="border-t border-line/70 bg-canvas/40 lg:hidden"><NewsDetail item={i} rows={rows} auto={a} aiOn={st?.enabled} waiting={waiting} /></div>}
                  </li>
                );
              })}
            </ul>
          )}
          {data && (
            <p className="border-t border-line/70 px-4 py-3 text-[12px] text-fg-faint">
              {data.sources.map((s) => `${s.name}: ${s.ok ? `${s.count} item` : "tidak tersedia sementara"}`).join(" · ")}. Keterbukaan informasi resmi lengkap ada di idx.co.id.
            </p>
          )}
        </Panel>
        <aside aria-label="Analisis berita" className="panel sticky top-3 hidden max-h-[calc(100dvh-7rem)] overflow-y-auto! lg:block">
          <h2 className="panel-title border-b border-line/70">
            <span>{selected ? "Analisis berita" : "Suasana berita"}</span>
            {selected && <button type="button" onClick={() => setPicked(null)} className="text-[12px] font-normal text-fg-dim hover:text-fg">Tutup</button>}
          </h2>
          {selected ? <NewsDetail key={selected.link} item={selected} rows={rows} auto={ai?.[selected.link]} aiOn={st?.enabled} waiting={waiting} /> : <NewsOverview items={items} rows={rows} onPick={setPicked} ai={ai} status={st} />}
        </aside>
      </div>
    </div>
  );
}
