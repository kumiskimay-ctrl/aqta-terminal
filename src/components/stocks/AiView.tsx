"use client";

import { useEffect, useState } from "react";
import { Notice, Panel, Pills } from "@/components/ui";
import type { AiResponse } from "@/lib/ai/types";
import { AiResult, useAi } from "./AiResult";
import { NUM_INPUT } from "./shared";

type Mode = "brief" | "saham" | "tanya" | "berita" | "disclosure" | "aksi";
const MODES: [Mode, string][] = [["brief", "Market Brief"], ["saham", "Analis Saham"], ["tanya", "Tanya AQUANT"], ["berita", "Berita"], ["disclosure", "Keterbukaan Info"], ["aksi", "Aksi Korporasi"]];
const BOX = "min-h-[7rem] w-full rounded-lg border border-line-strong bg-canvas/60 p-2.5 text-[13px] outline-none transition focus:border-tick";
const BTN = "rounded-xl bg-tick px-4 py-2 font-semibold text-canvas outline-none transition hover:brightness-110 focus-visible:ring-2 focus-visible:ring-fg disabled:opacity-60";

const AKSI: Record<string, { label: string; fields: [string, string][] }> = {
  dividen: { label: "Dividen", fields: [["dps", "Dividen per saham (Rp)"], ["harga", "Harga saham (Rp)"]] },
  rights: { label: "Rights issue", fields: [["saham_lama", "Rasio saham lama"], ["saham_baru", "Rasio saham baru"], ["harga_tebus", "Harga tebus (Rp)"], ["harga_cum", "Harga cum (Rp)"]] },
  buyback: { label: "Buyback", fields: [["anggaran", "Anggaran (Rp)"], ["harga_rata2", "Harga rata-rata (Rp)"], ["saham_beredar", "Saham beredar (opsional)"]] },
  split: { label: "Stock split", fields: [["rasio", "Rasio split (mis. 5)"], ["harga", "Harga (Rp)"], ["saham_beredar", "Saham beredar (opsional)"]] },
  ipo: { label: "IPO", fields: [["harga_penawaran", "Harga penawaran (Rp)"], ["saham_ditawarkan", "Saham ditawarkan"], ["total_saham_setelah", "Total saham setelah IPO"]] },
};

/** Pusat fitur AI Stocks: brief, analis saham, tanya jawab, berita, keterbukaan informasi, aksi korporasi. */
export function AiView() {
  const [mode, setMode] = useState<Mode>("brief");
  const [status, setStatus] = useState<{ enabled: boolean; model: string | null; userDailyLimit: number } | null>(null);
  const { res, busy, run, reset } = useAi();
  const [brief, setBrief] = useState<(AiResponse & { date?: string }) | null>(null);
  const [kode, setKode] = useState("");
  const [q, setQ] = useState("");
  const [teks, setTeks] = useState("");
  const [jenis, setJenis] = useState("dividen");
  const [vals, setVals] = useState<Record<string, string>>({});

  useEffect(() => {
    void fetch("/api/ai").then((r) => r.json()).then(setStatus).catch(() => setStatus(null));
    void fetch("/api/ai/brief").then((r) => r.json()).then(setBrief).catch(() => setBrief(null));
  }, []);
  const clear = (m: Mode) => {
    setMode(m);
    reset();
    setKode("");
    setTeks("");
    setQ("");
  };
  const nilai = () => Object.fromEntries(Object.entries(vals).filter(([, v]) => v.trim() !== "").map(([k, v]) => [k, Number(v)]));

  return (
    <div className="flex flex-col gap-3">
      <Panel title="AI Stock Intelligence" meta={status ? (status.enabled ? `aktif · ${status.model}` : "belum aktif") : "memeriksa"}>
        <div className="space-y-1 p-4 text-[13px] text-fg-dim">
          <p>AI menafsirkan data yang dihitung sistem; angka tidak dihitung atau dikarang oleh AI. Setiap hasil menampilkan sumber, tanggal data, dan memisahkan fakta, interpretasi, dan prediksi. Angka yang tidak ada di data otomatis dibuang.</p>
          {status && !status.enabled && <p className="text-warn">AI belum diaktifkan oleh admin (kunci API belum diisi). Fakta deterministik tetap tersedia di tab lain.</p>}
          {status?.enabled && <p className="text-fg-faint">Batas {status.userDailyLimit} analisis baru per hari per pengguna. Hasil yang sama diambil dari cache dan tidak dihitung.</p>}
        </div>
      </Panel>
      <Pills<Mode> value={mode} onChange={clear} options={MODES} />

      {mode === "brief" && (
        <>
          {brief && brief.ok ? <AiResult res={brief} busy={false} /> : <Panel title="Market Brief harian"><Notice>{brief && !brief.ok ? brief.message : "Memuat..."}</Notice></Panel>}
          <div><button type="button" disabled={busy} className={BTN} onClick={() => run({ kind: "brief" })}>Buat brief sekarang (memakai kuota)</button></div>
          <AiResult res={res} busy={busy} />
        </>
      )}
      {mode === "saham" && (
        <>
          <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void run({ kind: "stock", kode }); }}>
            <label className="block"><span className="mb-1 block text-[11.5px] text-fg-dim">Kode saham</span><input value={kode} onChange={(e) => setKode(e.target.value.toUpperCase())} maxLength={4} placeholder="BBCA" className={`${NUM_INPUT} w-32 uppercase`} /></label>
            <button type="submit" disabled={busy || kode.length !== 4} className={BTN}>Analisis</button>
          </form>
          <AiResult res={res} busy={busy} />
        </>
      )}
      {mode === "tanya" && (
        <>
          <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void run({ kind: "chat", pertanyaan: q }); }}>
            <label className="block"><span className="mb-1 block text-[11.5px] text-fg-dim">Pertanyaan (sebut kode saham dengan huruf besar, mis. BBCA)</span><textarea value={q} onChange={(e) => setQ(e.target.value)} maxLength={500} className={BOX} placeholder="Bagaimana valuasi BBCA dibanding sektornya?" /></label>
            <button type="submit" disabled={busy || q.trim().length < 5} className={BTN}>Tanya</button>
          </form>
          <AiResult res={res} busy={busy} />
        </>
      )}
      {mode === "berita" && (
        <>
          <p className="text-[12px] text-fg-faint">Merangkum judul berita dari sumber RSS di tab Berita. Isi artikel tidak dibaca.</p>
          <div><button type="button" disabled={busy} className={BTN} onClick={() => run({ kind: "news" })}>Rangkum berita terbaru</button></div>
          <AiResult res={res} busy={busy} />
        </>
      )}
      {mode === "disclosure" && (
        <>
          <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void run({ kind: "disclosure", teks }); }}>
            <label className="block"><span className="mb-1 block text-[11.5px] text-fg-dim">Tempel teks keterbukaan informasi (dari idx.co.id atau situs emiten), 80–8.000 karakter</span><textarea value={teks} onChange={(e) => setTeks(e.target.value)} maxLength={8000} className={`${BOX} min-h-[12rem]`} /></label>
            <button type="submit" disabled={busy || teks.trim().length < 80} className={BTN}>Analisis keterbukaan informasi</button>
          </form>
          <p className="text-[12px] text-fg-faint">Belum ada pengambilan otomatis dari BEI. AI hanya membaca teks yang Anda tempel dan tidak memverifikasi keasliannya.</p>
          <AiResult res={res} busy={busy} />
        </>
      )}
      {mode === "aksi" && (
        <>
          <Pills<string> value={jenis} onChange={(v) => { setJenis(v); setVals({}); }} options={Object.entries(AKSI).map(([k, v]) => [k, v.label] as [string, string])} />
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void run({ kind: "corpaction", jenis, kode: kode || undefined, teks: teks || undefined, nilai: nilai() }); }}>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {AKSI[jenis].fields.map(([k, label]) => (
                <label key={k} className="block"><span className="mb-1 block truncate text-[11.5px] text-fg-dim">{label}</span><input type="number" step="any" value={vals[k] ?? ""} onChange={(e) => setVals((o) => ({ ...o, [k]: e.target.value }))} className={NUM_INPUT} /></label>
              ))}
              <label className="block"><span className="mb-1 block text-[11.5px] text-fg-dim">Kode saham (opsional)</span><input value={kode} onChange={(e) => setKode(e.target.value.toUpperCase())} maxLength={4} className={`${NUM_INPUT} uppercase`} /></label>
            </div>
            <label className="block"><span className="mb-1 block text-[11.5px] text-fg-dim">Catatan atau teks pengumuman (opsional)</span><textarea value={teks} onChange={(e) => setTeks(e.target.value)} maxLength={4000} className={BOX} /></label>
            <button type="submit" disabled={busy} className={BTN}>Hitung dan analisis</button>
          </form>
          <AiResult res={res} busy={busy} />
        </>
      )}
    </div>
  );
}
