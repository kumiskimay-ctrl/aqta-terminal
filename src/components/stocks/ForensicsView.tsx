"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Notice, Panel } from "@/components/ui";
import { FIELDS, SAMPLE, analyze, type Year, type YearKey } from "@/lib/stocks/forensics";
import { AiButton } from "./AiResult";
import { AutoForensicsPanel } from "./AutoForensics";
import { CodePicker, useDetail } from "./useDetail";
import { DISCLAIMER, NUM_INPUT } from "./shared";

const blank = (): Record<YearKey, string> => Object.fromEntries(FIELDS.map(([k]) => [k, ""])) as Record<YearKey, string>;
const fromYear = (y: Year): Record<YearKey, string> => Object.fromEntries(FIELDS.map(([k]) => [k, String(y[k])])) as Record<YearKey, string>;
const toYear = (r: Record<YearKey, string>): Year => Object.fromEntries(FIELDS.map(([k]) => [k, r[k].trim() === "" ? NaN : Number(r[k])])) as unknown as Year;
const LV = { ok: "text-up", warn: "text-warn", bad: "text-down" } as const;

/** Forensik keuangan dari angka yang diketik pengguna (laporan keuangan emiten). Tidak ada data yang diambil otomatis. */
function ManualForensics() {
  const [t, setT] = useState(blank);
  const [p, setP] = useState(blank);
  const [mcap, setMcap] = useState("");
  const out = useMemo(() => {
    try {
      return { r: analyze(toYear(t), toYear(p), mcap.trim() === "" ? undefined : Number(mcap)), err: null as string | null };
    } catch (e) {
      return { r: null, err: e instanceof Error ? e.message : "Input tidak valid." };
    }
  }, [t, p, mcap]);
  const filled = FIELDS.some(([k]) => t[k] !== "" || p[k] !== "");
  const r = out.r;

  return (
    <div className="flex flex-col gap-3">
      <Panel title="Input laporan keuangan" meta="dua tahun, satuan bebas tapi sama untuk semua kolom">
        <div className="space-y-3 p-4">
          <p className="text-fg-dim">
            Salin angka dari laporan keuangan resmi emiten (situs BEI atau emiten). Alat ini tidak mengambil laporan keuangan otomatis karena belum ada sumber data berlisensi yang tersambung.
          </p>
          <button type="button" onClick={() => { setT(fromYear(SAMPLE.t)); setP(fromYear(SAMPLE.p)); setMcap(""); }} className="rounded-lg border border-line-strong px-3 py-1.5 text-fg-dim transition hover:bg-raised hover:text-fg">
            Isi contoh (angka fiktif)
          </button>
          <div className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-3 gap-y-2">
            <span className="text-[11.5px] text-fg-faint">Akun</span>
            <span className="text-[11.5px] text-fg-faint">Tahun terbaru</span>
            <span className="text-[11.5px] text-fg-faint">Tahun sebelumnya</span>
            {FIELDS.map(([k, label]) => (
              <div key={k} className="contents">
                <span className="truncate text-[12.5px] text-fg-dim">{label}</span>
                <input aria-label={`${label} tahun terbaru`} type="number" inputMode="decimal" step="any" value={t[k]} onChange={(e) => setT((o) => ({ ...o, [k]: e.target.value }))} className={NUM_INPUT} />
                <input aria-label={`${label} tahun sebelumnya`} type="number" inputMode="decimal" step="any" value={p[k]} onChange={(e) => setP((o) => ({ ...o, [k]: e.target.value }))} className={NUM_INPUT} />
              </div>
            ))}
            <span className="text-[12.5px] text-fg-dim">Market cap (opsional, untuk Altman Z asli)</span>
            <input aria-label="Market cap" type="number" inputMode="decimal" step="any" value={mcap} onChange={(e) => setMcap(e.target.value)} className={NUM_INPUT} />
            <span />
          </div>
        </div>
      </Panel>

      {!r && <Panel title="Hasil"><p className="px-4 py-4 text-fg-dim">{filled ? out.err : "Isi semua kolom (atau pakai contoh) untuk melihat hasil."}</p></Panel>}

      {r && (
        <>
          <Panel title="Beneish M-Score" meta={r.beneish.verdict}>
            <div className="space-y-2 p-4 text-[13px] text-fg-dim">
              <p>M = <b className="font-mono text-fg">{r.beneish.m.toFixed(2)}</b> (ambang −1,78; di atasnya = risiko manipulasi laba lebih tinggi). Skor adalah indikator statistik, bukan bukti kecurangan.</p>
              <p className="font-mono text-[12px]">{Object.entries(r.beneish.parts).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(" · ")}</p>
              {r.beneish.flags.length ? <ul className="space-y-0.5">{r.beneish.flags.map((x) => <li key={x.text} className={LV[x.level]}>! {x.text}</li>)}</ul> : <p>Tidak ada komponen yang melewati ambang peringatan.</p>}
            </div>
          </Panel>
          <Panel title="Altman Z" meta={`Z'' ${r.altman.zone2}`}>
            <div className="space-y-1 p-4 text-[13px] text-fg-dim">
              <p>Z&apos;&apos; (non-manufaktur/pasar berkembang) = <b className="font-mono text-fg">{r.altman.zPrime2.toFixed(2)}</b>: <b className="text-fg">{r.altman.zone2}</b> (&gt; 2,6 aman, 1,1–2,6 abu-abu, &lt; 1,1 distress).</p>
              {r.altman.z != null ? <p>Z asli (manufaktur) = <b className="font-mono text-fg">{r.altman.z.toFixed(2)}</b>: <b className="text-fg">{r.altman.zone}</b> (&gt; 2,99 aman, 1,81–2,99 abu-abu, &lt; 1,81 distress).</p> : <p className="text-fg-faint">Z asli tidak dihitung karena market cap tidak diisi.</p>}
              <p className="text-fg-faint">Bank dan lembaga keuangan tidak cocok dengan model ini karena struktur neracanya berbeda.</p>
            </div>
          </Panel>
          <Panel title="Piotroski F-Score" meta={`${r.piotroski.score}/9 · ${r.piotroski.verdict}`}>
            <ul className="grid gap-x-6 gap-y-1 p-4 text-[13px] sm:grid-cols-2">
              {r.piotroski.signals.map((s) => <li key={s.name} className={s.pass ? "text-up" : "text-down"}>{s.pass ? "✓" : "✕"} <span className="text-fg-dim">{s.name}</span></li>)}
            </ul>
          </Panel>
          <AiButton body={{ kind: "forensics", t: toYear(t), p: toYear(p), mcap: mcap.trim() === "" ? undefined : Number(mcap) }} label="Interpretasi AI" />
          <Panel title="Kualitas laba">
            <p className="p-4 text-[13px] text-fg-dim">
              Arus kas operasi ÷ laba bersih: <b className="font-mono text-fg">{r.quality.cfoToNi == null ? "–" : r.quality.cfoToNi.toFixed(2)}×</b> (di bawah 1× berarti laba belum sepenuhnya jadi kas). Akrual ÷ aset: <b className="font-mono text-fg">{(r.quality.accruals * 100).toFixed(1)}%</b> (positif besar = laba didorong akrual).
            </p>
          </Panel>
          <p className="px-1 text-[12px] text-fg-faint">{DISCLAIMER}</p>
        </>
      )}
    </div>
  );
}

/** Forensik: otomatis (satu periode) dari data sistem; mode dua tahun manual hanya sebagai opsi lanjutan. */
export function ForensicsView() {
  const params = useSearchParams();
  const router = useRouter();
  const code = (params.get("kode") ?? "").toUpperCase();
  const { data: d, error, loading } = useDetail(code);
  return (
    <div className="flex flex-col gap-3">
      <Panel title="Forensik otomatis" meta="pilih kode saham; semua angka diisi sistem">
        <div className="p-4"><CodePicker value={code} onChange={(c) => router.replace(c ? `/stocks?tab=forensik&kode=${c}` : "/stocks?tab=forensik", { scroll: false })} /></div>
      </Panel>
      {loading && <Panel title="Memuat"><Notice>Mengambil data {code}...</Notice></Panel>}
      {error && <Panel title="Tidak tersedia"><Notice error>{error}</Notice></Panel>}
      {d && <AutoForensicsPanel d={d} />}
      <details className="rounded-2xl border border-line/70 bg-surface/40 p-3">
        <summary className="cursor-pointer font-medium text-fg-dim">Mode lanjutan: Beneish &amp; Piotroski penuh (butuh angka dua tahun, isi manual)</summary>
        <div className="mt-3"><ManualForensics /></div>
      </details>
    </div>
  );
}
