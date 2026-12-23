"use client";

import { useState } from "react";
import type { IdxRow } from "@/app/api/idx/route";
import { IDX_STOCKS } from "@/data/idx";
import type { AiResponse } from "@/lib/ai/types";
import type { NewsAi, NewsData, NewsItem } from "@/lib/stocks/newsApi";
import { headlineSentiment, mentionedStocks, type Sentiment } from "@/lib/stocks/newsInsight";
import { sign, toneCls } from "./shared";

const NAMES = new Map(IDX_STOCKS);
export const TONE: Record<Sentiment, { text: string; bg: string; label: string }> = {
  positif: { text: "text-up", bg: "bg-up", label: "Positif" },
  netral: { text: "text-fg-dim", bg: "bg-fg-faint", label: "Netral" },
  negatif: { text: "text-down", bg: "bg-down", label: "Negatif" },
};
export const stocksOf = (i: NewsItem) => mentionedStocks(i.title, i.tickers, IDX_STOCKS);
/** Saham yang disebut di judul ditambah yang dikaitkan AI. */
export const stocksFor = (i: NewsItem, ai?: NewsAi) => [...new Set([...stocksOf(i), ...(ai?.saham ?? []).map((x) => x.kode)])].slice(0, 6);
/** Sentimen AI bila sudah ada, kalau belum dari kata kunci judul. */
export const sentimentOf = (i: NewsItem, ai?: NewsAi): Sentiment => ai?.sentimen ?? headlineSentiment(i.title).label;
const MAT = { tinggi: "text-down", sedang: "text-warn", rendah: "text-fg-faint" } as const;
export function MaterialChip({ ai }: { ai?: NewsAi }) {
  if (!ai || ai.materialitas === "rendah") return null;
  return <span className={`chip ${MAT[ai.materialitas]}`}>Materialitas {ai.materialitas}</span>;
}

export function SentimentChip({ value }: { value: Sentiment }) {
  return (
    <span className={`chip ${TONE[value].text}`}>
      <span aria-hidden className={`size-1.5 rounded-full ${TONE[value].bg}`} />
      {TONE[value].label}
    </span>
  );
}

function Stock({ code, note, row }: { code: string; note?: string; row?: IdxRow }) {
  return (
    <li className="rounded-lg border border-line bg-canvas/40 px-3 py-2">
      <div className="flex items-baseline gap-2">
        <span className="font-semibold text-tick">{code}</span>
        <span className="min-w-0 flex-1 truncate text-[12px] text-fg-dim">{NAMES.get(code)}</span>
        {row && (
          <span className="font-mono text-[12px]">
            {row.price?.toLocaleString("id-ID") ?? "–"} <span className={toneCls(row.ch)}>{sign(row.ch, 2)}</span>
          </span>
        )}
      </div>
      {note && <p className="mt-1 text-[12px] text-fg-dim">{note}</p>}
    </li>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-1.5 text-[13px] font-semibold">{title}</h3>
      {children}
    </section>
  );
}

/** Ringkasan suasana dari semua judul yang sedang tampil. */
export function NewsOverview({ items, rows, onPick, ai, status }: { items: NewsItem[]; rows: Map<string, IdxRow>; onPick: (link: string) => void; ai?: NewsData["ai"]; status?: NewsData["aiStatus"] }) {
  const count: Record<Sentiment, number> = { positif: 0, netral: 0, negatif: 0 };
  const stocks = new Map<string, number>();
  for (const i of items) {
    count[sentimentOf(i, ai?.[i.link])]++;
    for (const c of stocksFor(i, ai?.[i.link])) stocks.set(c, (stocks.get(c) ?? 0) + 1);
  }
  const top = [...stocks].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const material = items.filter((i) => ai?.[i.link] && ai[i.link].materialitas !== "rendah").sort((a, b) => (ai![b.link].materialitas === "tinggi" ? 1 : 0) - (ai![a.link].materialitas === "tinggi" ? 1 : 0)).slice(0, 5);
  const notable = material.length ? material : items.filter((i) => sentimentOf(i, ai?.[i.link]) !== "netral").slice(0, 4);
  const keys = Object.keys(count) as Sentiment[];
  return (
    <div className="space-y-4 p-4">
      <Block title={`Sentimen ${items.length} berita`}>
        <div className="flex h-2 gap-0.5 overflow-hidden rounded-full">
          {keys.map((k) => (count[k] ? <span key={k} className={TONE[k].bg} style={{ flexGrow: count[k] }} /> : null))}
        </div>
        <div className="mt-2 flex justify-between text-[12px]">
          {keys.map((k) => <span key={k} className={TONE[k].text}>{TONE[k].label} <b className="font-mono">{count[k]}</b></span>)}
        </div>
      </Block>
      <Block title="Saham yang disebut">
        {top.length ? (
          <ul className="space-y-1.5">{top.map(([c, n]) => <Stock key={c} code={c} note={`${n} berita`} row={rows.get(c)} />)}</ul>
        ) : (
          <p className="text-[12.5px] text-fg-faint">Belum ada judul yang menyebut emiten tertentu.</p>
        )}
      </Block>
      {notable.length > 0 && (
        <Block title={material.length ? "Paling material" : "Layak dibaca"}>
          <ul className="space-y-1">
            {notable.map((i) => (
              <li key={i.link}>
                <button type="button" onClick={() => onPick(i.link)} className="flex w-full items-start gap-2 text-left text-[12.5px] text-fg-dim hover:text-fg">
                  <span aria-hidden className={`mt-1.5 size-1.5 shrink-0 rounded-full ${TONE[sentimentOf(i, ai?.[i.link])].bg}`} />
                  {i.title}
                </button>
              </li>
            ))}
          </ul>
        </Block>
      )}
      <p className="text-[12px] text-fg-faint">
        {status?.enabled ? `Analisis AI otomatis: ${status.analyzed} dari ${status.total} berita sudah dianalisis${status.pending ? `, ${status.pending} menunggu` : ""}${status.failed ? `, ${status.failed} gagal` : ""}.` : "AI belum aktif: sentimen dihitung dari kata kunci pada judul."} Pilih berita untuk melihat analisis lengkapnya.
      </p>
      {status?.error && <p className="text-[12px] text-fg-faint">Analisis AI sedang dijeda sebentar dan akan dicoba lagi otomatis.</p>}
    </div>
  );
}

/** Analisis satu berita: bagian otomatis selalu ada, bagian AI diminta lewat tombol. */
export function NewsDetail({ item, rows, auto, aiOn, waiting }: { item: NewsItem; rows: Map<string, IdxRow>; auto?: NewsAi; aiOn?: boolean; waiting?: boolean }) {
  const [res, setRes] = useState<AiResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const s = headlineSentiment(item.title);
  const a = res?.ok ? res.analysis : null;
  const words = [...s.positive, ...s.negative];
  const direct = stocksOf(item);
  const related = [...(auto?.saham ?? []), ...(a?.saham_terkait ?? [])].filter((x, k, all) => !direct.includes(x.kode) && all.findIndex((y) => y.kode === x.kode) === k);

  const analyze = async () => {
    setBusy(true);
    setRes(null);
    try {
      const r = await fetch("/api/stocks/news/analyze", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ link: item.link }) });
      setRes((await r.json()) as AiResponse);
    } catch {
      setRes({ ok: false, code: "llm", message: "Server tidak menjawab. Coba lagi." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 p-4">
      <div>
        <h2 className="text-[15px] leading-snug font-semibold">{item.title}</h2>
        <a href={item.link} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-[12px] text-tick hover:underline">Baca di {item.source}</a>
      </div>
      <Block title="Sentimen">
        <div className="flex flex-wrap items-center gap-2 text-[12px] text-fg-dim">
          <SentimentChip value={a?.sentimen ?? auto?.sentimen ?? s.label} />
          <MaterialChip ai={auto} />
          {auto?.jenis && <span className="chip">{auto.jenis}</span>}
          <span>{a?.sentimen || auto ? "menurut AI" : words.length ? `dari kata: ${words.join(", ")}` : "tidak ada kata penanda di judul"}</span>
        </div>
        {auto?.sentimen_alasan && <p className="mt-1.5 text-[12.5px] text-fg-dim">{auto.sentimen_alasan}</p>}
      </Block>
      {auto ? (
        <>
          <Block title="Ringkasan AI"><p className="text-[13px] leading-relaxed">{auto.ringkasan}</p></Block>
          {auto.dampak.length > 0 && <Block title="Dampak"><ul className="list-disc space-y-1 pl-4 text-[12.5px] text-fg-dim">{auto.dampak.map((x, i) => <li key={i}>{x}</li>)}</ul></Block>}
          {auto.risiko.length > 0 && <Block title="Risiko"><ul className="list-disc space-y-1 pl-4 text-[12.5px] text-warn">{auto.risiko.map((x, i) => <li key={i}>{x}</li>)}</ul></Block>}
        </>
      ) : aiOn ? (
        <p className="rounded-lg border border-line px-3 py-2 text-[12.5px] text-fg-dim">{waiting ? "Analisis AI otomatis sedang diproses untuk berita ini. Halaman akan diperbarui sendiri." : "Analisis AI otomatis belum berhasil untuk berita ini. Anda bisa meminta analisis mendalam di bawah."}</p>
      ) : (
        <p className="rounded-lg border border-line px-3 py-2 text-[12.5px] text-fg-dim">AI belum diaktifkan; hanya sentimen kata kunci yang tersedia.</p>
      )}
      <Block title="Saham terkait">
        {direct.length || related.length ? (
          <ul className="space-y-1.5">
            {direct.map((c) => <Stock key={c} code={c} note={item.kind === "idx" && item.code === c ? "Emiten penerbit pengumuman" : "Disebut di judul"} row={rows.get(c)} />)}
            {related.map((x) => <Stock key={x.kode} code={x.kode} note={`Menurut AI: ${x.alasan}`} row={rows.get(x.kode)} />)}
          </ul>
        ) : (
          <p className="text-[12.5px] text-fg-faint">Judul tidak menyebut emiten tertentu.</p>
        )}
      </Block>

      {!a && aiOn && (
        <button type="button" onClick={analyze} disabled={busy} className="btn w-full disabled:opacity-60">
          {busy ? "Menganalisis..." : "Analisis mendalam (skenario)"}
        </button>
      )}
      <div aria-live="polite" className="space-y-4">
        {res && !res.ok && <p className="rounded-lg border border-line-strong px-3 py-2 text-[12.5px] text-warn">{res.message}</p>}
        {a && res?.ok && (
          <>
            {!auto && <Block title="Ringkasan AI"><p className="text-[13px] leading-relaxed">{a.ringkasan}</p></Block>}
            {a.fakta.length > 0 && (
              <Block title="Fakta">
                <ul className="list-disc space-y-1 pl-4 text-[12.5px] text-fg-dim">{a.fakta.map((f, i) => <li key={i}>{f.t}</li>)}</ul>
              </Block>
            )}
            {a.interpretasi.length > 0 && (
              <Block title={auto ? "Dampak (analisis mendalam)" : "Dampak"}>
                <ul className="space-y-2 text-[12.5px]">{a.interpretasi.map((x, i) => <li key={i}>{x.t}<span className="block text-fg-dim">{x.alasan}</span></li>)}</ul>
              </Block>
            )}
            {a.prediksi.length > 0 && (
              <Block title="Skenario">
                <ul className="space-y-2 text-[12.5px]">
                  {a.prediksi.map((x, i) => (
                    <li key={i} className="rounded-lg border border-line bg-canvas/40 px-3 py-2">
                      {x.t}
                      <span className="mt-1 block text-fg-dim">Keyakinan {x.keyakinan}. Batal jika: {x.syarat}</span>
                    </li>
                  ))}
                </ul>
              </Block>
            )}
            {a.risiko.length > 0 && (
              <Block title={auto ? "Risiko (analisis mendalam)" : "Risiko"}>
                <ul className="list-disc space-y-1 pl-4 text-[12.5px] text-warn">{a.risiko.map((x, i) => <li key={i}>{x}</li>)}</ul>
              </Block>
            )}
            <p className="text-[11.5px] text-fg-faint">{a.celah_data.join(" ")}</p>
          </>
        )}
      </div>
      <p className="text-[11.5px] text-fg-faint">{auto ? (auto.model === "aturan" ? "Pengumuman rutin: dinilai dengan aturan, tidak dikirim ke AI. " : `Dianalisis otomatis, ${new Date(auto.at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} WIB, dari judul dan ringkasan saja (isi artikel tidak dibaca). `) : ""}Bukan saran investasi.</p>
    </div>
  );
}
