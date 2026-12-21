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
  return (
    <Panel title={a.judul || "Analisis AI"} meta={m.cached ? "dari cache" : "baru"}>
      <div className="space-y-4 p-4 text-[13px]">
        <p className="text-[14px] leading-relaxed">{a.ringkasan}</p>

        {a.fakta.length > 0 && (
          <section>
            <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-up">Fakta (dari data)</h3>
            <ul className="space-y-1">{a.fakta.map((f, i) => <li key={i} className="text-fg-dim">• {f.t} <span className="text-[11px] text-fg-faint">[{f.src.join(", ")}]</span></li>)}</ul>
          </section>
        )}
        {a.interpretasi.length > 0 && (
          <section>
            <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-tick">Interpretasi (penalaran AI)</h3>
            <ul className="space-y-1.5">{a.interpretasi.map((x, i) => <li key={i} className="text-fg-dim">• {x.t}<br /><span className="text-[12px] text-fg-faint">Alasan: {x.alasan}</span></li>)}</ul>
          </section>
        )}
        {a.prediksi.length > 0 && (
          <section>
            <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-warn">Prediksi (spekulatif, bukan jaminan)</h3>
            <ul className="space-y-1.5">{a.prediksi.map((x, i) => <li key={i} className="text-fg-dim">• {x.t} <span className={`chip ${KY[x.keyakinan]}`}>keyakinan {x.keyakinan}</span><br /><span className="text-[12px] text-fg-faint">Gugur bila: {x.syarat}</span></li>)}</ul>
          </section>
        )}
        {a.risiko.length > 0 && (
          <section>
            <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-down">Risiko</h3>
            <ul className="space-y-0.5 text-fg-dim">{a.risiko.map((r, i) => <li key={i}>• {r}</li>)}</ul>
          </section>
        )}
        {a.celah_data.length > 0 && (
          <section>
            <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-fg-faint">Keterbatasan data</h3>
            <ul className="space-y-0.5 text-fg-faint">{a.celah_data.map((g, i) => <li key={i}>• {g}</li>)}</ul>
          </section>
        )}
        <footer className="border-t border-line/70 pt-3 text-[11.5px] text-fg-faint">
          <p>Data per: {m.dataAsOf ? (typeof m.dataAsOf === "number" ? when(m.dataAsOf) : m.dataAsOf) : "input pengguna"} · Dibuat: {when(m.generatedAt)} · Model: {m.model}{m.cached ? " (hasil tersimpan)" : ""}</p>
          <p className="mt-1">Sumber: {m.sources.map((s) => s.url ? <a key={s.id} href={s.url} target="_blank" rel="noopener noreferrer" className="underline">{s.id}</a> : <span key={s.id} title={s.label}>{s.id}</span>).reduce<React.ReactNode[]>((acc, el, i) => (i ? [...acc, ", ", el] : [el]), [])}</p>
          {m.dropped > 0 && <p className="mt-1 text-warn">{m.dropped} butir dibuang otomatis karena memuat angka yang tidak ada di data atau janji keuntungan.</p>}
          <p className="mt-1">Dibuat AI dari data AQUANT LABS. Bukan saran investasi; periksa sumbernya sebelum mengambil keputusan.</p>
        </footer>
      </div>
    </Panel>
  );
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
