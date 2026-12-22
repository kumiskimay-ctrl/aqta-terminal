"use client";

import { useEffect, useMemo, useState } from "react";
import type { IdxRow } from "@/app/api/idx/route";
import { Notice, Panel, Pills, useApi } from "@/components/ui";
import type { AiResponse } from "@/lib/ai/types";
import type { NewsData } from "@/lib/stocks/newsApi";
import { AiResult, useAi } from "./AiResult";
import { NUM_INPUT, sign, toneCls, useIdx } from "./shared";

type Mode = "brief" | "saham" | "tanya" | "berita" | "disclosure" | "aksi";
const MODES: [Mode, string][] = [["brief", "Market Brief"], ["saham", "Analis Saham"], ["tanya", "Tanya AQUANT"], ["berita", "Berita"], ["disclosure", "Keterbukaan Info"], ["aksi", "Aksi Korporasi"]];
const BOX = "min-h-[7rem] w-full rounded-lg border border-line-strong bg-canvas/60 p-2.5 text-[13px] outline-none transition focus:border-tick";
const BTN = "rounded-xl bg-tick px-4 py-2 font-semibold text-canvas outline-none transition hover:brightness-110 focus-visible:ring-2 focus-visible:ring-fg disabled:opacity-60";
const CHIP = "rounded-full border border-line-strong bg-panel px-3 py-1.5 text-[12.5px] text-fg-dim outline-none transition hover:border-tick hover:text-fg focus-visible:ring-2 focus-visible:ring-fg disabled:opacity-60 aria-pressed:border-tick aria-pressed:bg-raised aria-pressed:text-fg";

type Aksi = { label: string; fields: [string, string][] };
const AKSI: Record<string, Aksi> = {
  dividen: { label: "Dividen", fields: [["dps", "Dividen per saham (Rp)"], ["harga", "Harga saham (Rp)"]] },
  rights: { label: "Rights issue", fields: [["saham_lama", "Rasio saham lama"], ["saham_baru", "Rasio saham baru"], ["harga_tebus", "Harga tebus (Rp)"], ["harga_cum", "Harga cum (Rp)"]] },
  buyback: { label: "Buyback", fields: [["anggaran", "Anggaran (Rp)"], ["harga_rata2", "Harga rata-rata (Rp)"], ["saham_beredar", "Saham beredar"]] },
  split: { label: "Stock split", fields: [["rasio", "Rasio split (mis. 5)"], ["harga", "Harga (Rp)"], ["saham_beredar", "Saham beredar"]] },
  ipo: { label: "IPO", fields: [["harga_penawaran", "Harga penawaran (Rp)"], ["saham_ditawarkan", "Saham ditawarkan"], ["total_saham_setelah", "Total saham setelah IPO"]] },
};

/** Isian yang bisa dihitung dari data pasar begitu saham dipilih. Hasilnya perkiraan; pengguna tetap bisa mengubahnya. */
function autofill(jenis: string, r: IdxRow): Record<string, string> {
  const out: Record<string, string> = {};
  const price = r.price != null && r.price > 0 ? Math.round(r.price) : null;
  const shares = price && r.mcap ? String(Math.round(r.mcap / price)) : null;
  if (jenis === "dividen") {
    if (price) out.harga = String(price);
    if (price && r.dy) out.dps = String(Math.round((price * r.dy) / 100));
  } else if (jenis === "rights" && price) out.harga_cum = String(price);
  else if (jenis === "buyback") {
    if (price) out.harga_rata2 = String(price);
    if (shares) out.saham_beredar = shares;
  } else if (jenis === "split") {
    if (price) out.harga = String(price);
    if (shares) out.saham_beredar = shares;
  }
  return out;
}

/** Pilih saham tanpa mengetik: saham paling ramai hari ini sebagai tombol, plus pencarian opsional. */
function StockPick({ rows, value, onPick, busy }: { rows: IdxRow[]; value: string; onPick: (code: string) => void; busy?: boolean }) {
  const top = useMemo(() => [...rows].filter((r) => r.price != null && r.value != null).sort((a, b) => (b.value ?? 0) - (a.value ?? 0)).slice(0, 12), [rows]);
  const byCode = useMemo(() => new Map(rows.map((r) => [r.code, r])), [rows]);
  const [text, setText] = useState("");
  return (
    <div className="space-y-2">
      <p className="text-[12px] text-fg-dim">Saham paling ramai hari ini. Pilih satu, hasilnya langsung dibuat.</p>
      <div className="flex flex-wrap gap-2">
        {top.map((r) => (
          <button key={r.code} type="button" aria-pressed={value === r.code} disabled={busy} onClick={() => onPick(r.code)} className={CHIP}>
            <span className="font-semibold text-fg">{r.code}</span> <span className={`font-mono text-[11.5px] ${toneCls(r.ch)}`}>{sign(r.ch, 2)}</span>
          </button>
        ))}
      </div>
      <label className="block">
        <span className="sr-only">Cari saham lain</span>
        <input
          list="aqta-stocks"
          value={text}
          onChange={(e) => {
            const v = e.target.value;
            const code = v.trim().toUpperCase().slice(0, 4);
            setText(v);
            if (byCode.has(code) && (v.length === 4 || v.includes(" "))) { onPick(code); setText(""); }
          }}
          placeholder="Saham lain: ketik kode atau nama, lalu pilih"
          className={`${NUM_INPUT} max-w-sm font-sans`}
        />
        <datalist id="aqta-stocks">{rows.slice(0, 900).map((r) => <option key={r.code} value={`${r.code} · ${r.name}`} />)}</datalist>
      </label>
    </div>
  );
}

const sentCls = { positif: "text-up", netral: "text-fg-dim", negatif: "text-down" } as const;

/** Pusat fitur AI Stocks. Semua tab membuka dengan pilihan siap klik atau hasil otomatis; mengetik hanya untuk kebutuhan khusus. */
export function AiView() {
  const [mode, setMode] = useState<Mode>("brief");
  const [status, setStatus] = useState<{ enabled: boolean; model: string | null; userDailyLimit: number } | null>(null);
  const { res, busy, run, reset } = useAi();
  const idx = useIdx();
  const rows = useMemo(() => idx.data?.rows ?? [], [idx.data]);
  const news = useApi<NewsData>(mode === "disclosure" ? "/api/stocks/news" : null, 10 * 60_000);
  const [brief, setBrief] = useState<(AiResponse & { date?: string; pending?: boolean }) | null>(null);
  const [kode, setKode] = useState("");
  const [q, setQ] = useState("");
  const [teks, setTeks] = useState("");
  const [jenis, setJenis] = useState("dividen");
  const [vals, setVals] = useState<Record<string, string>>({});

  useEffect(() => {
    void fetch("/api/ai").then((r) => r.json()).then(setStatus).catch(() => setStatus(null));
  }, []);
  // Market Brief: server menyusunnya sendiri bila belum ada; halaman mengulang sampai selesai.
  useEffect(() => {
    if (mode !== "brief" || (brief && brief.ok)) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const load = async (n: number) => {
      try {
        const r = (await (await fetch("/api/ai/brief")).json()) as typeof brief;
        if (stop) return;
        setBrief(r);
        if (r && !r.ok && (r as { pending?: boolean }).pending && n < 8) timer = setTimeout(() => void load(n + 1), 5000);
      } catch {
        if (!stop) setBrief({ ok: false, code: "llm", message: "Tidak bisa menghubungi server. Muat ulang halaman." });
      }
    };
    void load(0);
    return () => { stop = true; clearTimeout(timer); };
  }, [mode, brief]);
  // Rangkuman berita jalan sendiri begitu tab dibuka.
  useEffect(() => {
    if (mode === "berita" && status?.enabled && !res && !busy) void run({ kind: "news" });
  }, [mode, status?.enabled, res, busy, run]);

  const clear = (m: Mode) => { setMode(m); reset(); setKode(""); setTeks(""); setQ(""); setVals({}); };
  const nilai = () => Object.fromEntries(Object.entries(vals).filter(([, v]) => v.trim() !== "").map(([k, v]) => [k, Number(v)]));
  const byCode = useMemo(() => new Map(rows.map((r) => [r.code, r])), [rows]);
  const pickAksi = (code: string, j = jenis) => {
    setKode(code);
    const r = byCode.get(code);
    setVals(r ? autofill(j, r) : {});
  };

  const movers = useMemo(() => {
    const liquid = rows.filter((r) => (r.value ?? 0) >= 2e9 && r.ch != null);
    const up = [...liquid].sort((a, b) => b.ch! - a.ch!)[0];
    const busiest = [...liquid].sort((a, b) => (b.value ?? 0) - (a.value ?? 0))[0];
    return { up, busiest };
  }, [rows]);
  const questions = [
    "Bagaimana kondisi pasar saham Indonesia hari ini?",
    "Sektor apa yang paling kuat dan paling lemah sekarang?",
    "Saham likuid mana yang valuasinya murah dibanding sektornya?",
    ...(movers.busiest ? [`Bagaimana valuasi ${movers.busiest.code} dibanding sektornya?`] : []),
    ...(movers.up ? [`Apa risiko ${movers.up.code} setelah naik ${movers.up.ch!.toFixed(1)}% hari ini?`] : []),
    "Saham apa yang volumenya tidak biasa hari ini?",
  ];
  const disclosures = (news.data?.items ?? []).filter((i) => i.kind === "idx").slice(0, 15);

  return (
    <div className="flex flex-col gap-3">
      <Panel title="AI Stock Intelligence" meta={status ? (status.enabled ? `aktif · ${status.model}` : "belum aktif") : "memeriksa"}>
        <div className="space-y-1 p-4 text-[13px] text-fg-dim">
          <p>AI menafsirkan data yang dihitung sistem; angka tidak dihitung atau dikarang oleh AI. Setiap hasil menampilkan sumber, tanggal data, dan memisahkan fakta, interpretasi, dan prediksi.</p>
          {status && !status.enabled && <p className="text-warn">AI belum aktif. Fakta tetap tersedia di tab lain.</p>}
          {status?.enabled && <p className="text-fg-faint">Batas {status.userDailyLimit} analisis baru per hari per pengguna. Hasil yang sama diambil dari cache dan tidak dihitung.</p>}
        </div>
      </Panel>
      <Pills<Mode> value={mode} onChange={clear} options={MODES} />

      {mode === "brief" && (
        <>
          {brief && brief.ok ? (
            <AiResult res={brief} busy={false} />
          ) : (
            <Panel title="Market Brief harian">
              <Notice error={!!brief && !brief.ok && !(brief as { pending?: boolean }).pending && brief.code !== "disabled"}>
                {!brief || (brief as { pending?: boolean }).pending ? "Menyusun Market Brief hari ini. Biasanya selesai dalam setengah menit." : brief.message}
              </Notice>
            </Panel>
          )}
          <p className="text-[12px] text-fg-faint">Disusun otomatis, sama untuk semua pengguna, dan diperbarui setelah penutupan bursa. Membukanya tidak memakai kuota.</p>
        </>
      )}

      {mode === "saham" && (
        <>
          <StockPick rows={rows} value={kode} busy={busy} onPick={(c) => { setKode(c); void run({ kind: "stock", kode: c }); }} />
          <AiResult res={res} busy={busy} />
        </>
      )}

      {mode === "tanya" && (
        <>
          <p className="text-[12px] text-fg-dim">Pilih pertanyaan, jawabannya langsung dibuat.</p>
          <div className="flex flex-wrap gap-2">
            {questions.map((x) => <button key={x} type="button" disabled={busy} className={CHIP} onClick={() => { setQ(x); void run({ kind: "chat", pertanyaan: x }); }}>{x}</button>)}
          </div>
          <details className="text-[13px]">
            <summary className="cursor-pointer text-fg-dim hover:text-fg">Tulis pertanyaan sendiri</summary>
            <form className="mt-2 space-y-2" onSubmit={(e) => { e.preventDefault(); void run({ kind: "chat", pertanyaan: q }); }}>
              <textarea value={q} onChange={(e) => setQ(e.target.value)} maxLength={500} className={BOX} aria-label="Pertanyaan" placeholder="Sebut kode saham dengan huruf besar, mis. BBCA" />
              <button type="submit" disabled={busy || q.trim().length < 5} className={BTN}>Tanya</button>
            </form>
          </details>
          <AiResult res={res} busy={busy} />
        </>
      )}

      {mode === "berita" && (
        <>
          <p className="text-[12px] text-fg-faint">Dirangkum otomatis dari judul berita terbaru di tab Berita. Isi artikel tidak dibaca.</p>
          {status && !status.enabled && <Notice>AI belum aktif, jadi rangkuman belum bisa dibuat.</Notice>}
          <AiResult res={res} busy={busy} />
          {res && <div><button type="button" disabled={busy} className={CHIP} onClick={() => void run({ kind: "news" })}>Perbarui rangkuman</button></div>}
        </>
      )}

      {mode === "disclosure" && (
        <>
          <Panel title="Keterbukaan informasi terbaru dari emiten" meta={`${disclosures.length} pengumuman`}>
            {disclosures.length === 0 ? (
              <Notice>{news.data ? "Belum ada pengumuman baru dari IDX. Daftar ini terisi otomatis." : "Memuat..."}</Notice>
            ) : (
              <ul className="divide-y divide-line/70">
                {disclosures.map((i) => {
                  const a = news.data?.ai?.[i.link];
                  return (
                    <li key={i.link} className="space-y-1 px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        {i.code && <span className="chip text-tick">{i.code}</span>}
                        {a && <span className={`chip ${sentCls[a.sentimen]}`}>{a.sentimen}</span>}
                        {a && <span className="chip">penting: {a.materialitas}</span>}
                        <a href={i.link} target="_blank" rel="noopener noreferrer" className="font-medium hover:underline">{i.title}</a>
                      </div>
                      {a ? <p className="text-[12.5px] text-fg-dim">{a.ringkasan}</p> : <p className="text-[12px] text-fg-faint">Analisis sedang disiapkan otomatis.</p>}
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
          <details className="text-[13px]">
            <summary className="cursor-pointer text-fg-dim hover:text-fg">Punya teks pengumuman lain? Tempel di sini</summary>
            <form className="mt-2 space-y-2" onSubmit={(e) => { e.preventDefault(); void run({ kind: "disclosure", teks }); }}>
              <textarea value={teks} onChange={(e) => setTeks(e.target.value)} maxLength={8000} aria-label="Teks keterbukaan informasi" className={`${BOX} min-h-[10rem]`} placeholder="80 sampai 8.000 karakter. AI tidak memverifikasi keasliannya." />
              <button type="submit" disabled={busy || teks.trim().length < 80} className={BTN}>Analisis teks ini</button>
            </form>
          </details>
          <AiResult res={res} busy={busy} />
        </>
      )}

      {mode === "aksi" && (
        <>
          <Pills<string> value={jenis} onChange={(v) => { setJenis(v); setVals(byCode.get(kode) ? autofill(v, byCode.get(kode)!) : {}); }} options={Object.entries(AKSI).map(([k, v]) => [k, v.label] as [string, string])} />
          <StockPick rows={rows} value={kode} busy={busy} onPick={(c) => pickAksi(c)} />
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void run({ kind: "corpaction", jenis, kode: kode || undefined, nilai: nilai() }); }}>
            {kode && <p className="text-[12px] text-fg-dim">Isian untuk {kode} diisi otomatis dari data pasar (perkiraan). Lengkapi angka dari pengumuman emiten.</p>}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {AKSI[jenis].fields.map(([k, label]) => (
                <label key={k} className="block"><span className="mb-1 block truncate text-[11.5px] text-fg-dim">{label}</span><input type="number" step="any" value={vals[k] ?? ""} onChange={(e) => setVals((o) => ({ ...o, [k]: e.target.value }))} className={NUM_INPUT} /></label>
              ))}
            </div>
            <button type="submit" disabled={busy} className={BTN}>Hitung dan analisis</button>
          </form>
          <AiResult res={res} busy={busy} />
        </>
      )}
    </div>
  );
}
