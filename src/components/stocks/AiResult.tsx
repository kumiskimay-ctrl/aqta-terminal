"use client";

import { useCallback, useState } from "react";
import type { AiResponse } from "@/lib/ai/types";
import { Notice, Panel } from "@/components/ui";

const when = (t: number) => new Date(t).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" }) + " WIB";
const KY = { rendah: "text-fg-faint", sedang: "text-warn", tinggi: "text-up" } as const;

type Failed = Extract<AiResponse, { ok: false }> & { facts?: unknown };

/** Hook pemanggil /api/ai. Mengembalikan hasil terakhir, status memuat, dan fungsi untuk menjalankan. */
export function useAi() {
  const [res, setRes] = useState<(AiResponse & { facts?: unknown }) | null>(null);
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (body: Record<string, unknown>) => {
    setBusy(true);
    try {
      const r = await fetch("/api/ai", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      setRes((await r.json()) as AiResponse);
    } catch {
      setRes({ ok: false, code: "llm", message: "Tidak bisa menghubungi server." });
    } finally {
      setBusy(false);
    }
  }, []);
  const reset = useCallback(() => setRes(null), []);
  return { res, busy, run, reset };
}

/** Tampilan hasil analisis: fakta, interpretasi, dan prediksi dipisah; sumber, tanggal data, dan batas selalu tampil. */
export function AiResult({ res, busy }: { res: (AiResponse & { facts?: unknown }) | null; busy: boolean }) {
  if (busy) return <Panel title="Analisis AI"><Notice>Menganalisis data...</Notice></Panel>;
  if (!res) return null;
  if (!res.ok) {
    const f = res as Failed;
    return (
      <Panel title="Analisis AI" meta={f.code === "disabled" ? "belum aktif" : "tidak tersedia"}>
        <Notice error={f.code !== "disabled"}>{f.message}</Notice>
        {f.gaps && f.gaps.length > 0 && <ul className="space-y-0.5 px-4 pb-3 text-[12px] text-fg-faint">{f.gaps.map((g) => <li key={g}>Catatan data: {g}</li>)}</ul>}
      </Panel>
    );
  }
  const { analysis: a, meta: m } = res;
  const asOf = m.dataAsOf ? (typeof m.dataAsOf === "number" ? when(m.dataAsOf) : m.dataAsOf) : "input pengguna";
  const SENT = { positif: "border-up/40 bg-up/10 text-up", netral: "border-line-strong bg-raised text-fg-dim", negatif: "border-down/40 bg-down/10 text-down" } as const;
  return (
    <Panel title={a.judul || "Analisis AI"} meta={m.cached ? "dari cache" : "baru"}>
      <div className="space-y-4 p-4 text-[13px]">
        <div className="rounded-xl border border-tick/25 bg-gradient-to-br from-tick/10 via-tick/[0.03] to-transparent p-4">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-tick/30 bg-tick/10 px-2 py-0.5 text-[11px] font-semibold text-tick"><span className="size-1.5 rounded-full bg-tick" />Ringkasan AI</span>
            {a.sentimen && <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${SENT[a.sentimen]}`}>sentimen {a.sentimen}</span>}
            <span className="text-[11px] text-fg-faint">data per {asOf}</span>
          </div>
          <p className="text-[15px] leading-relaxed text-fg">{a.ringkasan}</p>
        </div>

        {a.fakta.length > 0 && (
          <Block tone="up" title="Fakta" hint="dikutip dari data sistem" count={a.fakta.length}>
            <ul className="space-y-2">
              {a.fakta.map((f, i) => (
                <li key={i} className="flex gap-2.5">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-up" />
                  <span className="text-fg">{f.t}{" "}{f.src.map((id) => <SrcChip key={id} id={id} sources={m.sources} />)}</span>
                </li>
              ))}
            </ul>
          </Block>
        )}
        {a.interpretasi.length > 0 && (
          <Block tone="tick" title="Interpretasi" hint="penalaran AI dari fakta di atas" count={a.interpretasi.length}>
            <ul className="space-y-3">
              {a.interpretasi.map((x, i) => (
                <li key={i} className="flex gap-2.5">
                  <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md bg-tick/15 font-mono text-[11px] font-semibold text-tick">{i + 1}</span>
                  <span><span className="text-fg">{x.t}</span><span className="mt-0.5 block text-[12px] text-fg-dim"><b className="font-medium text-fg-faint">Alasan:</b> {x.alasan}</span></span>
                </li>
              ))}
            </ul>
          </Block>
        )}
        {a.prediksi.length > 0 && (
          <Block tone="warn" title="Prediksi" hint="spekulatif, bukan jaminan" count={a.prediksi.length}>
            <ul className="space-y-3">
              {a.prediksi.map((x, i) => (
                <li key={i}>
                  <div className="flex flex-wrap items-center gap-2"><span className="text-fg">{x.t}</span><Confidence level={x.keyakinan} /></div>
                  <p className="mt-0.5 text-[12px] text-fg-dim"><b className="font-medium text-fg-faint">Gugur bila:</b> {x.syarat}</p>
                </li>
              ))}
            </ul>
          </Block>
        )}
        {a.saham_terkait && a.saham_terkait.length > 0 && (
          <Block tone="tick" title="Saham terkait" hint="kaitan dari analisis, bukan rekomendasi" count={a.saham_terkait.length}>
            <ul className="space-y-1.5">{a.saham_terkait.map((s) => <li key={s.kode} className="flex gap-2"><span className="rounded-md bg-raised px-1.5 py-0.5 font-mono text-[11px] font-semibold text-fg">{s.kode}</span><span className="text-fg-dim">{s.alasan}</span></li>)}</ul>
          </Block>
        )}
        {a.risiko.length > 0 && (
          <Block tone="down" title="Risiko" hint="yang perlu dipantau" count={a.risiko.length}>
            <ul className="space-y-1.5">{a.risiko.map((r, i) => <li key={i} className="flex gap-2.5"><span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-down" /><span className="text-fg-dim">{r}</span></li>)}</ul>
          </Block>
        )}
        {a.celah_data.length > 0 && (
          <details className="group rounded-xl border border-line/70 bg-raised/40 px-3.5 py-2.5">
            <summary className="flex cursor-pointer items-center justify-between text-[12px] font-medium text-fg-dim">
              <span>Keterbatasan data <span className="text-fg-faint">({a.celah_data.length})</span></span>
              <span className="text-fg-faint transition group-open:rotate-180">▾</span>
            </summary>
            <ul className="mt-2 space-y-1 text-[12px] text-fg-faint">{a.celah_data.map((g, i) => <li key={i}>• {g}</li>)}</ul>
          </details>
        )}
        <footer className="space-y-2 border-t border-line/70 pt-3 text-[11.5px] text-fg-faint">
          <div className="flex flex-wrap gap-1.5">
            <Meta k="Data per" v={asOf} />
            <Meta k="Dibuat" v={when(m.generatedAt)} />
            <Meta k="Model" v={`${m.model}${m.cached ? " · tersimpan" : ""}`} />
          </div>
          <div className="flex flex-wrap items-center gap-1.5"><span>Sumber:</span>{m.sources.map((s) => <SrcChip key={s.id} id={s.id} sources={m.sources} />)}</div>
          {m.dropped > 0 && <p className="text-warn">{m.dropped} butir dibuang otomatis karena memuat angka yang tidak ada di data atau janji keuntungan.</p>}
          <p>Dibuat AI dari data AQUANT LABS. Bukan saran investasi; periksa sumbernya sebelum mengambil keputusan.</p>
        </footer>
      </div>
    </Panel>
  );
}

const TONE = { up: "border-up/70 text-up", tick: "border-tick/70 text-tick", warn: "border-warn/70 text-warn", down: "border-down/70 text-down" } as const;

function Block({ tone, title, hint, count, children }: { tone: keyof typeof TONE; title: string; hint: string; count: number; children: React.ReactNode }) {
  return (
    <section className={`rounded-xl border border-line/70 border-l-[3px] bg-raised/30 p-3.5 ${TONE[tone].split(" ")[0]}`}>
      <h3 className="mb-2.5 flex flex-wrap items-baseline gap-x-2 text-[12px] font-semibold uppercase tracking-wider">
        <span className={TONE[tone].split(" ")[1]}>{title}</span>
        <span className="rounded-full bg-canvas/60 px-1.5 font-mono text-[10px] font-medium text-fg-faint">{count}</span>
        <span className="text-[11px] font-normal normal-case tracking-normal text-fg-faint">{hint}</span>
      </h3>
      <div className="text-fg-dim">{children}</div>
    </section>
  );
}

function SrcChip({ id, sources }: { id: string; sources: { id: string; url?: string; label?: string; nama?: string }[] }) {
  const s = sources.find((x) => x.id === id);
  const cls = "mr-1 inline-block rounded-md border border-line-strong bg-canvas/50 px-1.5 py-px align-baseline font-mono text-[10.5px] text-fg-faint transition hover:border-tick/50 hover:text-tick";
  const title = s?.label ?? s?.nama ?? id;
  return s?.url ? <a href={s.url} target="_blank" rel="noopener noreferrer" title={title} className={cls}>{id}</a> : <span title={title} className={cls}>{id}</span>;
}

function Confidence({ level }: { level: "rendah" | "sedang" | "tinggi" }) {
  const n = level === "tinggi" ? 3 : level === "sedang" ? 2 : 1;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-canvas/50 px-2 py-0.5 text-[11px] ${KY[level]}`} title={`Keyakinan ${level}`}>
      <span className="flex gap-0.5">{[1, 2, 3].map((i) => <span key={i} className={`h-1.5 w-3 rounded-full ${i <= n ? "bg-current" : "bg-line-strong"}`} />)}</span>
      keyakinan {level}
    </span>
  );
}

function Meta({ k, v }: { k: string; v: string }) {
  return <span className="rounded-md bg-raised px-2 py-0.5"><span className="text-fg-faint">{k}</span> <span className="text-fg-dim">{v}</span></span>;
}

/** Tombol analisis AI yang dipasang di panel modul lain. */
export function AiButton({ label = "Analisis AI", body }: { label?: string; body: Record<string, unknown> }) {
  const { res, busy, run } = useAi();
  return (
    <div className="space-y-3">
      <button type="button" disabled={busy} onClick={() => run(body)} className="rounded-xl bg-tick px-4 py-2 font-semibold text-canvas outline-none transition hover:brightness-110 focus-visible:ring-2 focus-visible:ring-fg disabled:opacity-60">
        {busy ? "Menganalisis..." : label}
      </button>
      <AiResult res={res} busy={busy} />
    </div>
  );
}
