"use client";

import type { Evidence, WhaleVerdict } from "@/server/whaleIntel";

export type Confluence = { status: string; text: string } | null;
const tone = (d: number) => (d > 0.05 ? "text-up" : d < -0.05 ? "text-down" : "text-fg-dim");
const leanTone = (l: string) => (l === "LONG" ? "text-up" : l === "SHORT" ? "text-down" : "text-tick");
const CONF: Record<string, string> = { selaras: "border-up/50 bg-up/10", bertentangan: "border-down/50 bg-down/10", "bukti-awal": "border-tick/50 bg-tick/10", netral: "border-line bg-raised/50", "tanpa-konfirmasi": "border-line bg-raised/50" };

function EvidenceRow({ e }: { e: Evidence }) {
  const w = Math.abs(e.dir) * 50;
  return (
    <div className="rounded-2xl border border-line/40 bg-raised/40 px-3 py-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-[12.5px] font-medium">{e.label}</p>
        <span className={`chip ${e.certainty === "terverifikasi" ? "text-up" : "text-tick"}`}>{e.certainty}</span>
      </div>
      <p className="mt-0.5 text-[12px] text-fg-dim">{e.value}</p>
      <div className="relative mt-2 h-1.5 rounded-full bg-raised">
        <div className="absolute inset-y-[-2px] left-1/2 w-px bg-line-strong" />
        <div className={`absolute inset-y-0 rounded-full ${e.dir >= 0 ? "bg-up" : "bg-down"}`} style={e.dir >= 0 ? { left: "50%", width: `${w}%` } : { right: "50%", width: `${w}%` }} />
      </div>
      <p className="mt-1.5 text-[11px] text-fg-faint">Sumber: {e.source} · kekuatan {(e.strength * 100).toFixed(0)}%</p>
    </div>
  );
}

/** Verdict whale → pasar: arah, bukti, hubungan dengan struktur pasar, dan risiko. Dipakai di tab Quant dan Whale Intel. */
export function WhaleVerdictCard({ w, confluence }: { w: WhaleVerdict; confluence: Confluence }) {
  const sinceMin = Math.round(w.coverage.sinceMs / 60000);
  return (
    <div className="space-y-4 p-4">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
        <div>
          <p className="text-[11.5px] text-fg-dim">Kondisi whale {w.coin}</p>
          <p className={`font-mono text-[30px] leading-none font-extrabold ${leanTone(w.lean)}`}>{w.lean}</p>
        </div>
        <div>
          <p className="text-[11.5px] text-fg-dim">Skor whale (-1…+1)</p>
          <p className={`font-mono text-[18px] font-semibold ${tone(w.score)}`}>{w.score > 0 ? "+" : ""}{w.score.toFixed(2)}</p>
        </div>
        <div>
          <p className="text-[11.5px] text-fg-dim">Keyakinan</p>
          <p className={`font-mono text-[18px] font-semibold ${w.confidence === "sedang" ? "text-tick" : "text-down"}`}>{w.confidence}</p>
        </div>
        <div>
          <p className="text-[11.5px] text-fg-dim">Bukti aktif</p>
          <p className="font-mono text-[18px] font-semibold">{w.evidence.length}</p>
        </div>
      </div>

      {confluence && (
        <p className={`rounded-xl border px-3 py-2.5 text-[13px] leading-relaxed ${CONF[confluence.status] ?? CONF.netral}`}>
          <span className="font-semibold">Konfluensi dengan Quant: {confluence.status.replace("-", " ")}. </span>
          {confluence.text}
        </p>
      )}

      {w.evidence.length ? (
        <div className="grid gap-2 md:grid-cols-2">{w.evidence.map((e) => <EvidenceRow key={e.id} e={e} />)}</div>
      ) : (
        <p className="text-[12.5px] text-fg-dim">Belum ada bukti whale yang memenuhi ambang untuk {w.coin}.</p>
      )}

      {w.relations.length > 0 && (
        <div>
          <p className="mb-1 text-[12px] font-semibold">Hubungan whale ↔ struktur pasar</p>
          <ul className="list-disc space-y-1 pl-5 text-[12.5px] text-fg-dim">{w.relations.map((r, i) => <li key={i}>{r}</li>)}</ul>
        </div>
      )}
      <div>
        <p className="mb-1 text-[12px] font-semibold text-down">Risiko dan keterbatasan</p>
        <ul className="list-disc space-y-1 pl-5 text-[12px] text-fg-dim">{w.risks.map((r, i) => <li key={i}>{r}</li>)}</ul>
      </div>
      <p className="text-[11px] text-fg-faint">
        {w.realtime}. Watcher berjalan ±{sinceMin} menit · {w.coverage.trackedAccounts} akun Hyperliquid dipantau
        {Object.keys(w.coverage.errors).length ? ` · sumber bermasalah: ${Object.keys(w.coverage.errors).join(", ")}` : ""}.
      </p>
    </div>
  );
}
