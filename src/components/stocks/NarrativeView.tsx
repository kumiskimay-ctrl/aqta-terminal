"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Notice, Panel, Pills, useApi } from "@/components/ui";
import { median } from "@/lib/stocks/market";
import { assess, DIM_LABEL, EMPTY_EVIDENCE, THEMES, WEIGHTS, type Dim, type Evidence, type ThemeId } from "@/lib/stocks/narrative";
import type { StoredNarrative } from "@/lib/stocks/narrativeAuto";
import type { NewsData } from "@/lib/stocks/newsApi";
import { CodePicker, useDetail } from "./useDetail";
import { DISCLAIMER, useIdx } from "./shared";

const THEME_OPTS = Object.entries(THEMES).map(([id, t]) => [id as ThemeId, t.label] as [ThemeId, string]);

function Detector({ code, theme }: { code: string; theme: ThemeId }) {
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
  const ttm = detail?.fund?.usable ? (detail.fund.values.revenue ?? null) : null;
  // Bukti otomatis (dihitung harian di server dari dokumen resmi IDX).
  const auto = useApi<{ pending: boolean; result?: StoredNarrative }>(`/api/stocks/narrative?kode=${code}`, 10 * 60_000);
  const stored = auto.data?.result;
  const at = stored?.themes[theme];
  const ae = at?.evidence ?? EMPTY_EVIDENCE;
  const eff: Evidence = { ...ae, annualRevenueRp: ae.annualRevenueRp ?? ttm };
  const a = assess(eff, {
    news: Math.max(hits.length, stored?.signals.news30d[theme] ?? 0),
    planSentences: at?.planCount ?? 0,
    excessReturn3m: excess ?? stored?.signals.excess3m ?? null,
  });
  const whyOf = (d: { dim: Dim; points: number | null; why: string }) => {
    if (d.points !== null || !at) return d.why;
    const s = at.status[d.dim];
    return s === "tidak ditemukan" ? "dicek otomatis, tidak ditemukan di dokumen" : s === "tidak dicek" ? "belum ada dokumen yang terbaca" : d.why;
  };
  const wib = (ms: number) => new Date(ms).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" });
  const tone = a.verdict === "Eksposur nyata" ? "text-up" : a.verdict === "Narasi mendahului bisnis" ? "text-down" : a.verdict === "Eksposur sebagian" ? "text-warn" : "text-fg-dim";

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
          {auto.error && <Notice>Hasil otomatis gagal dimuat.</Notice>}
          {auto.data?.pending && <Notice>Dokumen resmi {code} sedang diproses otomatis; hasilnya muncul sendiri setelah pembaruan malam (setelah bursa tutup). Anda tidak perlu mengisi apa pun.</Notice>}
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
