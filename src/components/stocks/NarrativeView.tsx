"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Notice, Panel, Pills, useApi } from "@/components/ui";
import { median } from "@/lib/stocks/market";
import { assess, DIM_LABEL, EMPTY_EVIDENCE, THEMES, themeSentences, WEIGHTS, type Dim, type Evidence, type ThemeId } from "@/lib/stocks/narrative";
import type { StoredNarrative } from "@/lib/stocks/narrativeAuto";
import type { NewsData } from "@/lib/stocks/newsApi";
import { useLocal } from "@/lib/useLocal";
import { CodePicker, useDetail } from "./useDetail";
import { DISCLAIMER, NUM_INPUT, rp, useIdx } from "./shared";

interface Saved { evidence: Evidence; text: string }
const THEME_OPTS = Object.entries(THEMES).map(([id, t]) => [id as ThemeId, t.label] as [ThemeId, string]);
const numOrNull = (s: string) => (s.trim() === "" || !Number.isFinite(Number(s)) ? null : Math.max(0, Number(s)));
const LEVEL_CLS = { wacana: "text-warn", komitmen: "text-tick", realisasi: "text-up" };

function Detector({ code, theme }: { code: string; theme: ThemeId }) {
  const [store, setStore] = useLocal<Record<string, Saved>>("aqta-narrative-v1", {});
  const key = `${code}:${theme}`;
  const saved = store[key] ?? { evidence: EMPTY_EVIDENCE, text: "" };
  const e = saved.evidence;
  const save = (patch: Partial<Saved>) => setStore((s) => ({ ...s, [key]: { ...(s[key] ?? { evidence: EMPTY_EVIDENCE, text: "" }), ...patch } }));
  const setE = (patch: Partial<Evidence>) => save({ evidence: { ...e, ...patch } });
  const [showAll, setShowAll] = useState(false);

  const idx = useIdx();
  const news = useApi<NewsData>("/api/stocks/news", 10 * 60_000);
  const { data: detail } = useDetail(code);
  const row = idx.data?.rows.find((r) => r.code === code);
  const sectorM3 = row?.sector ? median((idx.data?.rows ?? []).filter((r) => r.sector === row.sector && r.m3 != null).map((r) => r.m3!)) : null;
  const excess = row?.m3 != null && sectorM3 != null ? row.m3 - sectorM3 : null;
  const re = THEMES[theme].re;
  const name = row?.name.replace(/\b(PT|Tbk\.?|\(Persero\))\b/g, "").trim().toLowerCase() ?? "";
  const hits = (news.data?.items ?? []).filter((n) => {
    const t = `${n.title} ${n.summary ?? ""}`;
    return (n.tickers.includes(code) || new RegExp(`\\b${code}\\b`).test(t) || (name.length > 4 && t.toLowerCase().includes(name))) && re.test(t);
  });
  const found = themeSentences(saved.text, theme);
  const ttm = detail?.fund?.usable ? (detail.fund.values.revenue ?? null) : null;
  // Bukti otomatis (dihitung harian di server dari dokumen resmi IDX). Isian manual, bila ada, menimpa otomatis per dimensi.
  const auto = useApi<{ pending: boolean; result?: StoredNarrative }>(`/api/stocks/narrative?kode=${code}`, 10 * 60_000);
  const stored = auto.data?.result;
  const at = stored?.themes[theme];
  const ae = at?.evidence ?? EMPTY_EVIDENCE;
  const manualSet: Record<Dim, boolean> = { revenue: e.revenuePct != null, contract: e.contractRp != null, capex: e.capexPct != null, capacity: e.capacity != null, operations: e.operations != null };
  const eff: Evidence = {
    revenuePct: e.revenuePct ?? ae.revenuePct,
    contractRp: e.contractRp ?? ae.contractRp,
    annualRevenueRp: e.annualRevenueRp ?? ttm,
    capexPct: e.capexPct ?? ae.capexPct,
    capacity: e.capacity ?? ae.capacity,
    operations: e.operations ?? ae.operations,
    sources: Object.fromEntries((Object.keys(WEIGHTS) as Dim[]).map((d) => [d, manualSet[d] ? e.sources[d] : ae.sources[d]]).filter(([, v]) => typeof v === "string" && v.trim())) as Evidence["sources"],
  };
  const a = assess(eff, {
    news: Math.max(hits.length, stored?.signals.news30d[theme] ?? 0),
    planSentences: found.filter((f) => f.level === "wacana").length + (at?.planCount ?? 0),
    excessReturn3m: excess ?? stored?.signals.excess3m ?? null,
  });
  const whyOf = (d: { dim: Dim; points: number | null; why: string }) => {
    if (d.points !== null || manualSet[d.dim] || !at) return d.why;
    const s = at.status[d.dim];
    return s === "tidak ditemukan" ? "dicek otomatis, tidak ditemukan di dokumen" : s === "tidak dicek" ? "belum ada dokumen yang terbaca" : d.why;
  };
  const wib = (ms: number) => new Date(ms).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" });
  const tone = a.verdict === "Eksposur nyata" ? "text-up" : a.verdict === "Narasi mendahului bisnis" ? "text-down" : a.verdict === "Eksposur sebagian" ? "text-warn" : "text-fg-dim";

  const source = (d: Dim) => (
    <input value={e.sources[d] ?? ""} onChange={(ev) => setE({ sources: { ...e.sources, [d]: ev.target.value } })} placeholder="sumber: dokumen dan halaman" aria-label={`Sumber ${DIM_LABEL[d]}`} className={`${NUM_INPUT} mt-1`} />
  );
  const numField = (d: Dim, label: string, k: "revenuePct" | "contractRp" | "capexPct") => (
    <div className="text-[11.5px] text-fg-dim">
      <label>{label}<input type="number" min="0" value={e[k] ?? ""} onChange={(ev) => setE({ [k]: numOrNull(ev.target.value) })} placeholder={ae[k] != null ? `otomatis: ${ae[k]}` : "kosong = belum diperiksa"} className={`${NUM_INPUT} mt-1`} /></label>
      {source(d)}
    </div>
  );
  const pick = <T extends string>(d: Dim, label: string, value: T | null, options: T[], set: (v: T | null) => void) => (
    <div className="text-[11.5px] text-fg-dim">
      <label>{label}
        <select aria-label={label} value={value ?? ""} onChange={(ev) => set((ev.target.value || null) as T | null)} className={`${NUM_INPUT} mt-1`}>
          <option value="">{(d === "capacity" ? ae.capacity : ae.operations) ? `otomatis: ${d === "capacity" ? ae.capacity : ae.operations}` : "belum diperiksa"}</option>{options.map((o) => <option key={o}>{o}</option>)}
        </select>
      </label>
      {source(d)}
    </div>
  );

  return (
    <>
      <Panel title={`${code} · ${THEMES[theme].label}`} meta={a.provisional ? `sementara: ${a.checked}/5 dimensi diperiksa` : "lengkap"}>
        <div className="grid gap-4 p-4 sm:grid-cols-3">
          <div><p className="text-[11.5px] text-fg-dim">Kesimpulan</p><p className={`text-[18px] font-semibold ${tone}`}>{a.verdict}</p></div>
          <div><p className="text-[11.5px] text-fg-dim">Skor bisnis nyata</p><p className="font-mono text-[18px] font-semibold">{a.low === a.high ? a.low : `${a.low}–${a.high}`}/100</p><p className="text-[11px] text-fg-faint">rentang = bagian yang belum diperiksa</p></div>
          <div><p className="text-[11.5px] text-fg-dim">Intensitas narasi</p><p className="font-mono text-[18px] font-semibold">{a.narrative.score}/100</p></div>
        </div>
        <div className="grid gap-4 border-t border-line/70 p-4 text-[12.5px] sm:grid-cols-2">
          <ul className="space-y-1">{a.dims.map((d) => <li key={d.dim} className="flex justify-between gap-3"><span className="text-fg-dim">{DIM_LABEL[d.dim]}{d.why && ` · ${whyOf(d)}`}</span><span className="shrink-0 font-mono">{d.points ?? "?"}/{WEIGHTS[d.dim]}</span></li>)}</ul>
          <ul className="space-y-1">{a.narrative.parts.map((p) => <li key={p.label} className="flex justify-between gap-3"><span className="text-fg-dim">{p.label}</span><span className="shrink-0 font-mono">{p.points}/{p.max}</span></li>)}</ul>
        </div>
      </Panel>

      <Panel title="Pembaruan otomatis" meta={stored ? `dihitung ${wib(stored.at)} WIB · 1x per hari · tanpa AI` : "1x per hari · tanpa AI"}>
        <div className="space-y-2 p-4 text-[12.5px]">
          {auto.error && <Notice>Hasil otomatis gagal dimuat. Isian manual di bawah tetap berfungsi.</Notice>}
          {auto.data?.pending && <Notice>{code} baru masuk antrean. Bukti dari dokumen resmi diisi otomatis pada pembaruan harian berikutnya (malam hari, setelah bursa tutup). Isian manual di bawah tetap bisa dipakai.</Notice>}
          {stored && (
            <>
              <p className="text-fg-dim">
                Dokumen terbaca: {stored.docs.length ? stored.docs.map((d) => `${d.title} (${d.pages} hlm)`).join("; ") : "belum ada"}
                {!stored.complete && " · sebagian dokumen menunggu pembaruan berikutnya"}
              </p>
              {at && at.quotes.length > 0 && (
                <ul className="space-y-1.5">
                  {at.quotes.slice(0, 8).map((q, i) => (
                    <li key={i} className="flex gap-2"><span className="chip h-fit shrink-0">{DIM_LABEL[q.dim as Dim] ?? q.dim}</span><span className="text-fg-dim">{q.doc}, hlm {q.page}: “{q.quote.slice(0, 240)}”</span></li>
                  ))}
                </ul>
              )}
              {at && at.quotes.length === 0 && stored.docs.length > 0 && <p className="text-fg-faint">Tidak ada bukti bisnis untuk tema ini yang bisa dipastikan otomatis dari dokumen yang terbaca. Dimensi tersebut tetap masuk rentang skor, tidak dihitung nol.</p>}
              {stored.errors.length > 0 && <p className="text-warn">Catatan: {stored.errors.join("; ")}</p>}
            </>
          )}
          <p className="text-[11.5px] text-fg-faint">Angka hanya diambil dari kalimat di dokumen resmi (laporan tahunan, laporan keuangan, paparan publik) dengan halaman sumber. Kalimat rencana, target, dan MoU tidak dihitung. Dokumen hasil pindai tanpa teks tidak terbaca.</p>
        </div>
      </Panel>

      <Panel title="1. Dokumen resmi (opsional)" meta="tempel manual untuk menambah; kalimat bertema dipilah otomatis">
        <div className="space-y-3 p-4">
          <textarea value={saved.text} onChange={(ev) => save({ text: ev.target.value.slice(0, 100_000) })} placeholder="Tempel teks Public Expose / laporan tahunan / keterbukaan informasi..." aria-label="Teks dokumen" className="min-h-28 w-full rounded-lg border border-line-strong bg-canvas/60 p-2.5 text-[13px] outline-none focus:border-tick" />
          {saved.text && (found.length === 0 ? <Notice>Tidak ada kalimat tentang {THEMES[theme].label} di teks ini.</Notice> : (
            <ul className="space-y-1.5 text-[12.5px]">
              {found.slice(0, showAll ? 40 : 8).map((f, i) => <li key={i} className="flex gap-2"><span className={`chip h-fit shrink-0 ${LEVEL_CLS[f.level]}`}>{f.level}</span><span className="text-fg-dim">{f.quote}</span></li>)}
              {found.length > 8 && <li><button type="button" className="text-tick" onClick={() => setShowAll(!showAll)}>{showAll ? "Ringkas" : `Lihat semua ${found.length}`}</button></li>}
            </ul>
          ))}
          <p className="text-[11.5px] text-fg-faint">Label wacana/komitmen/realisasi adalah tebakan dari kata kunci. Ia membantu mencari bukti; yang dihitung hanya isian di bawah.</p>
        </div>
      </Panel>

      <Panel title="2. Koreksi manual (opsional)" meta="kosong = pakai hasil otomatis; isian di sini menimpanya. Isi 0 atau “tidak ada” bila sudah dicek dan memang tidak ada">
        <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
          {numField("revenue", "Pendapatan dari tema (% total)", "revenuePct")}
          <div>
            {numField("contract", "Kontrak mengikat (Rp penuh, MoU tidak dihitung)", "contractRp")}
            <label className="mt-1 block text-[11.5px] text-fg-dim">Pendapatan setahun (Rp)
              <input type="number" min="0" value={e.annualRevenueRp ?? ""} onChange={(ev) => setE({ annualRevenueRp: numOrNull(ev.target.value) })} placeholder={ttm ? `otomatis TTM ${rp(ttm)}` : "isi manual"} className={`${NUM_INPUT} mt-1`} />
            </label>
          </div>
          {numField("capex", "Capex tema (% capex terealisasi)", "capexPct")}
          {pick("capacity", "Kapasitas", e.capacity, ["beroperasi", "konstruksi", "tidak ada"], (capacity) => setE({ capacity }))}
          {pick("operations", "Realisasi bisnis", e.operations, ["komersial", "uji coba", "tidak ada"], (operations) => setE({ operations }))}
        </div>
      </Panel>

      <Panel title="Berita terkait" meta={news.data ? `${hits.length} dari ${news.data.items.length} berita RSS terbaru` : news.error ? "gagal dimuat" : "memuat"}>
        {hits.length === 0 ? <Notice>Tidak ada berita terbaru yang menyebut {code} bersama tema ini. RSS hanya memuat berita baru, jadi ini bukan bukti narasinya sepi.</Notice> : (
          <ul className="space-y-1.5 p-4 text-[12.5px]">{hits.slice(0, 8).map((n) => <li key={n.link}><a href={n.link} target="_blank" rel="noreferrer" className="hover:text-tick">{n.title}</a> <span className="text-fg-faint">· {n.source}</span></li>)}</ul>
        )}
      </Panel>
    </>
  );
}

export function NarrativeView() {
  const params = useSearchParams();
  const router = useRouter();
  const code = (params.get("kode") ?? "").toUpperCase();
  const t = params.get("tema");
  const theme: ThemeId = t && t in THEMES ? (t as ThemeId) : "ai";
  const go = (k: string, th: ThemeId) => router.replace(`/stocks?tab=narasi&tema=${th}${k ? `&kode=${k}` : ""}`, { scroll: false });
  return (
    <div className="flex flex-col gap-3">
      <Panel title="Narrative vs Reality" meta="tema ramai vs bisnis nyata">
        <div className="space-y-3 p-4">
          <CodePicker value={code} onChange={(c) => go(c, theme)} />
          <Pills options={THEME_OPTS} value={theme} onChange={(th) => go(code, th)} />
        </div>
      </Panel>
      {code.length === 4 ? <Detector key={`${code}:${theme}`} code={code} theme={theme} /> : <Panel title="Pilih emiten"><Notice>Pilih kode saham dan tema.</Notice></Panel>}
      <Panel title="Metodologi">
        <ul className="list-disc space-y-1 py-4 pr-4 pl-8 text-[12.5px] text-fg-dim">
          <li>Bisnis nyata (100): pendapatan 40, kontrak mengikat 20, capex terealisasi 15, kapasitas 15, operasi 10. Nilai positif tanpa sumber tidak dihitung.</li>
          <li>Narasi (100): berita 40 (penuh pada 5), kalimat rencana di dokumen 35 (penuh pada 5), kelebihan return 3 bulan vs median sektor 25 (penuh pada +30 poin).</li>
          <li>Eksposur nyata: skor bisnis ≥50. Sebagian: 20–49. Di bawah 20: “Narasi mendahului bisnis” bila narasi ≥40, selain itu “Belum terlihat”.</li>
          <li>Kurang dari 3 dimensi diperiksa: tidak ada kesimpulan, kecuali hasilnya sudah pasti dari yang ada.</li>
          <li>Bobot dan ambang adalah pilihan desain, belum diuji terhadap data historis. {DISCLAIMER}</li>
        </ul>
      </Panel>
    </div>
  );
}
