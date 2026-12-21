"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Kpi, Notice, Panel } from "@/components/ui";
import { credibility, DOC_TYPES, extractPromises, isDue, METHOD, scoreItem, type Candidate, type DocType, type Kind, type Milestone, type PromiseItem } from "@/lib/stocks/promises";
import { useLocal } from "@/lib/useLocal";
import { CodePicker } from "./useDetail";
import { DISCLAIMER, idr, NUM_INPUT } from "./shared";

const KEY = "aqta-promises-v1";
const BTN = "rounded-lg bg-tick px-3.5 py-2 text-[12.5px] font-semibold text-canvas transition hover:brightness-110 disabled:opacity-50";
const BTN2 = "rounded-lg border border-line-strong px-3 py-2 text-[12.5px] text-fg-dim transition hover:text-fg disabled:opacity-50";
const KIND_LABEL: Record<Kind, string> = { min: "minimal", max: "maksimal", tepat: "anggaran", milestone: "kejadian" };

const show = (v: number | null, unit: string) => (v == null ? "–" : unit === "Rp" || unit === "US$" ? `${unit}${idr.format(v)}` : `${v.toLocaleString("id-ID")}${unit === "%" ? "%" : unit ? ` ${unit}` : ""}`);
const targetText = (p: { kind: Kind; target: number | null; targetHigh: number | null; unit: string }) =>
  p.kind === "milestone" ? "kejadian" : `${KIND_LABEL[p.kind]} ${show(p.target, p.unit)}${p.targetHigh != null ? ` – ${show(p.targetHigh, p.unit)}` : ""}`;
const numOrNull = (s: string) => (s.trim() === "" || !Number.isFinite(Number(s)) ? null : Number(s));

function Extractor({ code, onAdd }: { code: string; onAdd: (items: PromiseItem[]) => void }) {
  const [type, setType] = useState<DocType>("Public Expose");
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [found, setFound] = useState<Candidate[] | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const year = date ? Number(date.slice(0, 4)) : null;
  const ready = !!year && text.trim().length >= 40;

  const result = (c: Candidate[], info: string) => { setFound(c); setPicked(new Set()); setNote(info); };
  const byRules = () => year && result(extractPromises(text, year), "Hasil ekstraksi aturan. Periksa tiap butir sebelum disimpan.");
  const byAi = async () => {
    setBusy(true);
    setNote("");
    try {
      const r = await fetch("/api/stocks/extract", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ teks: text.slice(0, 30_000), tahun: year }) });
      if (r.status === 401) { window.location.href = "/login"; return; }
      const b = await r.json();
      if (b.ok) result(b.candidates, `AI memilih kalimat; angka dibaca sistem dari kalimat itu.${text.length > 30_000 ? " Hanya 30.000 karakter pertama yang dikirim." : ""}`);
      else setNote(b.message ?? b.error ?? "Gagal.");
    } catch {
      setNote("Tidak bisa menghubungi server.");
    } finally {
      setBusy(false);
    }
  };
  const save = () => {
    if (!found) return;
    onAdd([...picked].map((i) => {
      const c = found[i];
      return { id: crypto.randomUUID(), code, metric: c.metric, kind: c.kind, target: c.target, targetHigh: c.targetHigh, unit: c.unit, year: c.year, source: { type, title: title.trim() || type, date, url: url.trim(), quote: c.quote }, actual: null, milestone: null, actualSource: "", revised: null };
    }));
    setFound(null);
    setText("");
    setNote(`${picked.size} janji disimpan.`);
  };

  return (
    <Panel title="1. Ambil janji dari dokumen resmi" meta="salin teks dari PDF atau situs emiten">
      <div className="space-y-3 p-4">
        <div className="grid gap-3 sm:grid-cols-4">
          <label className="text-[11.5px] text-fg-dim">Jenis dokumen
            <select value={type} onChange={(e) => setType(e.target.value as DocType)} className={`${NUM_INPUT} mt-1`}>{DOC_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
          </label>
          <label className="text-[11.5px] text-fg-dim">Judul<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="mis. Pubex Tahunan 2025" className={`${NUM_INPUT} mt-1`} /></label>
          <label className="text-[11.5px] text-fg-dim">Tanggal dokumen (wajib)<input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`${NUM_INPUT} mt-1`} /></label>
          <label className="text-[11.5px] text-fg-dim">Tautan (opsional)<input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" className={`${NUM_INPUT} mt-1`} /></label>
        </div>
        <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Tempel teks Public Expose / laporan tahunan di sini..." aria-label="Teks dokumen" className="min-h-32 w-full rounded-lg border border-line-strong bg-canvas/60 p-2.5 text-[13px] outline-none focus:border-tick" />
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={BTN} disabled={!ready} onClick={byRules}>Ekstrak (tanpa AI)</button>
          <button type="button" className={BTN2} disabled={!ready || busy} onClick={byAi}>{busy ? "Memproses..." : "Ekstrak dengan AI"}</button>
          {note && <span className="text-[12px] text-fg-dim">{note}</span>}
        </div>
        {found && (found.length === 0 ? <Notice>Tidak ada target yang terbaca. Coba tempel bagian yang memuat target atau rencana.</Notice> : (
          <div className="space-y-2">
            <ul className="max-h-80 divide-y divide-line/70 overflow-auto rounded-lg border border-line">
              {found.map((c, i) => (
                <li key={i}>
                  <label className="flex cursor-pointer gap-3 p-3">
                    <input type="checkbox" checked={picked.has(i)} onChange={() => setPicked((s) => { const n = new Set(s); if (!n.delete(i)) n.add(i); return n; })} />
                    <span className="min-w-0">
                      <span className="block font-medium">{c.metric} · {targetText(c)} · {c.year}{c.yearAssumed && <span className="text-warn"> (tahun diasumsikan)</span>}</span>
                      <span className="block text-[12px] text-fg-dim">“{c.quote}”</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            <button type="button" className={BTN} disabled={!picked.size} onClick={save}>Simpan {picked.size} janji terpilih</button>
          </div>
        ))}
      </div>
    </Panel>
  );
}

function Row({ p, onChange, onRemove }: { p: PromiseItem; onChange: (patch: Partial<PromiseItem>) => void; onRemove: () => void }) {
  const s = scoreItem(p);
  const money = p.unit === "Rp" || p.unit === "US$";
  return (
    <li className="space-y-2 p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="font-medium">{p.metric} · {p.year} · target {targetText(p)}</p>
        <span className={`chip shrink-0 ${s == null ? "text-fg-faint" : s.score >= 80 ? "text-up" : s.score >= 50 ? "text-warn" : "text-down"}`}>{s == null ? (isDue(p.year) ? "belum diisi" : "berjalan") : `${s.score}/100`}</span>
      </div>
      <p className="text-[12px] text-fg-dim">“{p.source.quote}”</p>
      <p className="text-[11.5px] text-fg-faint">
        {p.source.type}: {/^https?:\/\//.test(p.source.url) ? <a href={p.source.url} target="_blank" rel="noreferrer" className="text-tick underline">{p.source.title}</a> : p.source.title} ({p.source.date})
      </p>
      <div className="grid gap-2 sm:grid-cols-4">
        {p.kind === "milestone" ? (
          <label className="text-[11.5px] text-fg-dim">Status
            <select value={p.milestone ?? ""} onChange={(e) => onChange({ milestone: (e.target.value || null) as Milestone | null })} className={`${NUM_INPUT} mt-1`}>
              <option value="">belum dinilai</option><option value="tercapai">tercapai tepat waktu</option><option value="sebagian">sebagian</option><option value="terlambat">tercapai, terlambat</option><option value="gagal">gagal / batal</option>
            </select>
          </label>
        ) : (
          <>
            <label className="text-[11.5px] text-fg-dim">Realisasi {money ? `(${p.unit} penuh)` : p.unit && `(${p.unit})`}
              <input type="number" value={p.actual ?? ""} onChange={(e) => onChange({ actual: numOrNull(e.target.value) })} className={`${NUM_INPUT} mt-1`} />
              {money && p.actual != null && <span className="text-[10.5px] text-fg-faint">= {show(p.actual, p.unit)}</span>}
            </label>
            <label className="text-[11.5px] text-fg-dim">Target revisi (bila ada)
              <input type="number" value={p.revised ?? ""} onChange={(e) => onChange({ revised: numOrNull(e.target.value) })} className={`${NUM_INPUT} mt-1`} />
            </label>
          </>
        )}
        <label className="text-[11.5px] text-fg-dim sm:col-span-2">Sumber realisasi
          <input value={p.actualSource} onChange={(e) => onChange({ actualSource: e.target.value })} placeholder="mis. Laporan keuangan audit 2025, hal. 5" className={`${NUM_INPUT} mt-1`} />
        </label>
      </div>
      <div className="flex justify-between gap-2 text-[11.5px]">
        <span className="text-warn">{s?.revisedDown && "Target diturunkan: nilai dikali 0,8. "}{s != null && !p.actualSource.trim() && "Sumber realisasi belum diisi."}</span>
        <button type="button" onClick={onRemove} className="text-fg-faint hover:text-down">Hapus</button>
      </div>
    </li>
  );
}

export function PromiseView() {
  const router = useRouter();
  const code = (useSearchParams().get("kode") ?? "").toUpperCase();
  const [all, setAll] = useLocal<PromiseItem[]>(KEY, []);
  const [importNote, setImportNote] = useState("");
  const items = all.filter((p) => p.code === code).sort((a, b) => b.year - a.year);
  const c = credibility(items);
  const codes = [...new Set(all.map((p) => p.code))].sort();
  const go = (k: string) => router.replace(k ? `/stocks?tab=janji&kode=${k}` : "/stocks?tab=janji", { scroll: false });

  const exportJson = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(all, null, 2)], { type: "application/json" }));
    a.download = "aquant-janji-manajemen.json";
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const importJson = async (file: File) => {
    try {
      const v = JSON.parse(await file.text()) as PromiseItem[];
      const valid = v.filter((p) => p && typeof p.id === "string" && typeof p.code === "string" && typeof p.metric === "string" && typeof p.year === "number" && p.source && typeof p.source.quote === "string");
      setAll((prev) => [...prev.filter((p) => !valid.some((n) => n.id === p.id)), ...valid]);
      setImportNote(`${valid.length} butir diimpor.`);
    } catch {
      setImportNote("Berkas tidak bisa dibaca.");
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <Panel title="Management Promise Tracker" meta="janji manajemen vs realisasi">
        <div className="space-y-3 p-4">
          <CodePicker value={code} onChange={go} />
          {codes.length > 0 && <div className="flex flex-wrap gap-1">{codes.map((k) => <button type="button" key={k} onClick={() => go(k)} className="chip hover:text-fg">{k}</button>)}</div>}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={BTN2} disabled={!all.length} onClick={exportJson}>Ekspor cadangan</button>
            <label className={`${BTN2} cursor-pointer`}>Impor<input type="file" accept="application/json" className="hidden" onChange={(e) => e.target.files?.[0] && void importJson(e.target.files[0])} /></label>
            <span className="text-[11.5px] text-fg-faint">Data tersimpan di browser ini saja. {importNote}</span>
          </div>
        </div>
      </Panel>
      {code.length !== 4 ? <Panel title="Pilih emiten"><Notice>Pilih kode saham untuk mulai melacak.</Notice></Panel> : (
        <>
          <Extractor key={code} code={code} onAdd={(n) => setAll((prev) => [...prev, ...n])} />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label="Management Credibility Score" value={c.score == null ? "–" : `${c.score}/100`} sub={c.score == null ? `butuh ${METHOD.minItems} janji yang sudah dinilai` : `keyakinan ${c.confidence}`} />
            <Kpi label="Target terpenuhi penuh" value={c.hitRate == null ? "–" : `${c.hitRate}%`} sub={`${c.evaluated} dari ${c.total} janji dinilai`} />
            <Kpi label="Jatuh tempo belum diisi" value={c.unreported} sub="tidak masuk skor" />
            <Kpi label="Target diturunkan" value={c.revisedDown} sub="di antara yang dinilai" />
          </div>
          {c.byYear.length > 0 && (
            <Panel title="Konsistensi per tahun">
              <ul className="space-y-2 p-4">
                {c.byYear.map((y) => (
                  <li key={y.year} className="flex items-center gap-3 text-[12.5px]">
                    <span className="w-10 font-mono">{y.year}</span>
                    <span className="h-2 flex-1 rounded bg-raised"><span className="block h-2 rounded bg-tick" style={{ width: `${y.avg}%` }} /></span>
                    <span className="w-40 text-right text-fg-dim">{y.avg}/100 · {y.met}/{y.n} terpenuhi</span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          <Panel title="2. Isi realisasi" meta={`${items.length} janji`}>
            {items.length === 0 ? <Notice>Belum ada janji tersimpan untuk {code}.</Notice> : (
              <ul className="divide-y divide-line/70">
                {items.map((p) => <Row key={p.id} p={p} onChange={(patch) => setAll((prev) => prev.map((x) => (x.id === p.id ? { ...x, ...patch } : x)))} onRemove={() => setAll((prev) => prev.filter((x) => x.id !== p.id))} />)}
              </ul>
            )}
          </Panel>
        </>
      )}
      <Panel title="Metodologi skor">
        <ul className="list-disc space-y-1 py-4 pr-4 pl-8 text-[12.5px] text-fg-dim">
          <li>Terpenuhi = 100. Kurang dari target: turun linear, menjadi 0 pada kekurangan 30% dari angka target.</li>
          <li>Target “maksimal” (mis. biaya, NPL): kelebihan dihitung sebagai kekurangan. Anggaran (capex): toleransi 5% ke atas maupun ke bawah.</li>
          <li>Kejadian: tepat waktu 100, sebagian 50, terlambat 40, gagal 0.</li>
          <li>Target yang diturunkan di tengah jalan: dinilai terhadap target awal, lalu dikali 0,8.</li>
          <li>Skor = rata-rata berbobot; tiap tahun lebih lama berbobot 0,8 kali. Minimal 3 janji dinilai.</li>
          <li>Keyakinan: tinggi ≥10 janji dalam ≥3 tahun; sedang ≥5 janji dalam ≥2 tahun; selain itu rendah.</li>
          <li>Skor hanya seakurat butir yang dipilih dan diisi. Memilih janji yang berhasil saja akan membuatnya menipu. {DISCLAIMER}</li>
        </ul>
      </Panel>
    </div>
  );
}
