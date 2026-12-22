"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { DataTable, Kpi, Notice, Panel, Pills, type Column } from "@/components/ui";
import { flowStats, marketFlow, parseSummary, RULES, type Day, type FlowStat, type Signal } from "@/lib/stocks/flow";
import { unpackDay, type PackedDay } from "@/lib/stocks/flowAuto";
import { readCsv, readXlsx } from "@/lib/stocks/sheet";
import { clearDays, loadDays, saveDays } from "./flowStore";
import { DISCLAIMER, rp, sign, toneCls, useIdx } from "./shared";

const IDX_PAGE = "https://www.idx.co.id/id/data-pasar/ringkasan-perdagangan/ringkasan-saham";
const SIGNALS: Signal[] = ["Akumulasi diam-diam", "Asing borong", "Jual saat harga naik", "Asing keluar", "Transaksi membesar", "Volume meledak", "Crossing besar"];
const pct = (x: number | null, d = 1) => (x == null ? "–" : `${(x * 100).toFixed(d)}%`);
const times = (x: number | null) => (x == null ? "–" : `${x.toFixed(1)}×`);
const SIG_CLS: Record<Signal, string> = {
  "Akumulasi diam-diam": "border-up/40 bg-up/10 text-up",
  "Asing borong": "border-up/40 bg-up/10 text-up",
  "Jual saat harga naik": "border-down/40 bg-down/10 text-down",
  "Asing keluar": "border-down/40 bg-down/10 text-down",
  "Transaksi membesar": "border-warn/40 bg-warn/10 text-warn",
  "Volume meledak": "border-warn/40 bg-warn/10 text-warn",
  "Crossing besar": "border-line-strong bg-raised text-fg-dim",
};
/** Angka dengan batang berskala di belakangnya; batang tumbuh dari tengah bila ada nilai negatif. */
function BarCell({ value, max, text, diverging = true }: { value: number | null; max: number; text: string; diverging?: boolean }) {
  const w = value == null || max <= 0 ? 0 : Math.min(1, Math.abs(value) / max) * (diverging ? 50 : 100);
  const neg = (value ?? 0) < 0;
  return (
    <span className="relative ml-auto flex h-7 w-36 items-center justify-end overflow-hidden rounded px-2">
      <span aria-hidden className={`absolute top-1 bottom-1 rounded-sm opacity-25 ${neg ? "bg-down" : "bg-up"}`} style={diverging ? (neg ? { right: "50%", width: `${w}%` } : { left: "50%", width: `${w}%` }) : { right: 0, width: `${w}%` }} />
      {diverging && <span aria-hidden className="absolute top-1 bottom-1 left-1/2 w-px bg-line-strong" />}
      <span className={`relative font-mono text-[12.5px] ${toneCls(value)}`}>{text}</span>
    </span>
  );
}

export function FlowView() {
  const router = useRouter();
  const idx = useIdx();
  const [days, setDays] = useState<Day[] | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [window_, setWindow] = useState<"1" | "5" | "20">("5");
  const [signal, setSignal] = useState<"semua" | Signal>("semua");
  const [minValue, setMinValue] = useState<"0" | "1e9" | "1e10">("1e9");

  // Data otomatis dari server (Ringkasan Saham IDX, diisi cron harian dan pengisian mandiri). Dipanggil ulang selama masih menyiapkan.
  const [auto, setAuto] = useState<{ days: Day[]; loaded: boolean; building: boolean; have: number; target: number; error?: string }>({ days: [], loaded: false, building: false, have: 0, target: 25 });
  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const pull = async (n: number) => {
      try {
        const r = await fetch("/api/stocks/flow", { cache: "no-store" });
        if (!r.ok) throw new Error(`server menjawab ${r.status}`);
        const j = (await r.json()) as { days: PackedDay[]; building: boolean; have: number; target: number; status?: { ok: boolean; error?: string } | null };
        if (stop) return;
        setAuto({ days: j.days.map(unpackDay), loaded: true, building: j.building, have: j.have, target: j.target, error: j.status && !j.status.ok ? j.status.error : undefined });
        if (j.building && n < 12) timer = setTimeout(() => void pull(n + 1), 4_000);
      } catch (e) {
        if (!stop) setAuto((a) => ({ ...a, loaded: true, building: false, error: e instanceof Error ? e.message : "gagal dimuat" }));
      }
    };
    void pull(0);
    return () => { stop = true; clearTimeout(timer); };
  }, []);

  useEffect(() => { loadDays().then(setDays).catch(() => { setDays([]); setNotes(["Penyimpanan browser tidak tersedia; data hilang saat halaman ditutup."]); }); }, []);

  const upload = async (files: FileList) => {
    const out: Day[] = [];
    const log: string[] = [];
    for (const f of [...files]) {
      try {
        if (f.size > 5_000_000) throw new Error("berkas lebih dari 5 MB");
        const table = /\.csv$/i.test(f.name) ? readCsv(await f.text()) : await readXlsx(await f.arrayBuffer());
        const d = parseSummary(table, f.name);
        out.push(d);
        log.push(`${f.name}: ${d.date}, ${d.rows.length} saham`);
      } catch (e) {
        log.push(`${f.name}: GAGAL, ${e instanceof Error ? e.message : "tidak terbaca"}`);
      }
    }
    await saveDays(out).catch(() => log.push("Gagal menyimpan ke browser."));
    setDays((prev) => [...(prev ?? []).filter((d) => !out.some((n) => n.date === d.date)), ...out]);
    setNotes(log);
  };

  // Otomatis dan unggahan digabung per tanggal; unggahan manual menimpa bila tanggalnya sama.
  const sorted = useMemo(() => {
    const m = new Map<string, Day>();
    for (const d of auto.days) m.set(d.date, d);
    for (const d of days ?? []) m.set(d.date, d);
    return [...m.values()].sort((a, b) => a.date.localeCompare(b.date));
  }, [days, auto.days]);
  const stats = useMemo(() => flowStats(sorted, Number(window_)), [sorted, window_]);
  const market = useMemo(() => marketFlow(sorted), [sorted]);
  const sectorOf = useMemo(() => new Map((idx.data?.rows ?? []).map((r) => [r.code, r.sector])), [idx.data]);
  const sectors = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of stats) { const k = sectorOf.get(s.code); if (k) m.set(k, (m.get(k) ?? 0) + s.netValue); }
    return [...m].sort((a, b) => b[1] - a[1]);
  }, [stats, sectorOf]);
  const rows = stats.filter((s) => s.avgValue >= Number(minValue) && (signal === "semua" || s.signals.includes(signal)));
  const have = Math.min(sorted.length, Number(window_));
  const windowNet = market.slice(-Number(window_)).reduce((a, m) => a + m.net, 0);
  const maxSector = Math.max(1, ...sectors.map(([, v]) => Math.abs(v)));
  const maxDay = Math.max(1, ...market.map((m) => Math.abs(m.net)));

  const nameOf = new Map((idx.data?.rows ?? []).map((r) => [r.code, r.name]));
  const maxNet = Math.max(1, ...rows.map((r) => Math.abs(r.netValue)));
  const maxRatio = Math.max(0.01, ...rows.map((r) => Math.abs(r.netRatio ?? 0)));
  const netDiv = rows.some((r) => r.netValue < 0);
  const ratioDiv = rows.some((r) => (r.netRatio ?? 0) < 0);
  const columns: Column<FlowStat>[] = [
    { key: "code", label: "Kode", value: (r) => r.code, sticky: true, render: (r) => (<span className="block min-w-[5.5rem] pl-1"><b className="block leading-tight">{r.code}</b><span className="block max-w-[9rem] truncate text-[10.5px] text-fg-faint">{nameOf.get(r.code) ?? sectorOf.get(r.code) ?? ""}</span></span>) },
    { key: "net", label: "Neto asing", align: "right", value: (r) => r.netValue, render: (r) => <BarCell value={r.netValue} max={maxNet} text={rp(r.netValue)} diverging={netDiv} /> },
    { key: "ratio", label: "% volume", align: "right", value: (r) => r.netRatio, render: (r) => <BarCell value={r.netRatio} max={maxRatio} text={pct(r.netRatio)} diverging={ratioDiv} /> },
    { key: "change", label: "Harga", align: "right", value: (r) => r.change, render: (r) => <span className={`inline-block min-w-[3.6rem] rounded-md px-1.5 py-0.5 text-center font-mono text-[12px] ${r.change > 0 ? "bg-up/10" : r.change < 0 ? "bg-down/10" : "bg-raised"} ${toneCls(r.change)}`}>{sign(r.change * 100)}</span> },
    { key: "streak", label: "Beruntun", align: "right", value: (r) => r.streak, render: (r) => (r.streak === 0 ? <span className="text-fg-faint">–</span> : <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11.5px] ${r.streak > 0 ? "border-up/40 text-up" : "border-down/40 text-down"}`}>{r.streak > 0 ? "▲" : "▼"} {Math.abs(r.streak)} hr {r.streak > 0 ? "beli" : "jual"}</span>) },
    { key: "part", label: "Porsi asing", align: "right", hideMobile: true, value: (r) => r.participation, render: (r) => (
      <span className="inline-flex items-center justify-end gap-2"><span aria-hidden className="h-1.5 w-12 overflow-hidden rounded-full bg-raised"><span className="block h-full rounded-full bg-tick" style={{ width: `${Math.min(100, (r.participation ?? 0) * 100)}%` }} /></span><span className="w-9 text-right font-mono text-[12.5px]">{pct(r.participation, 0)}</span></span>
    ) },
    { key: "trade", label: "Ukuran trx", align: "right", hideMobile: true, value: (r) => r.bigTrade, render: (r) => <span className={`font-mono text-[12.5px] ${r.bigTrade != null && r.bigTrade >= 2 ? "text-warn" : "text-fg-dim"}`}>{times(r.bigTrade)}</span> },
    { key: "spike", label: "Volume", align: "right", hideMobile: true, value: (r) => r.spike, render: (r) => <span className={`font-mono text-[12.5px] ${r.spike != null && r.spike >= 3 ? "text-warn" : "text-fg-dim"}`}>{times(r.spike)}</span> },
    { key: "sig", label: "Sinyal", value: (r) => r.signals.length, render: (r) => (r.signals.length === 0 ? <span className="text-fg-faint">–</span> : <span className="flex flex-wrap gap-1">{r.signals.map((x) => <span key={x} className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] ${SIG_CLS[x]}`}>{x}</span>)}</span>) },
  ];

  return (
    <div className="flex flex-col gap-3">
      <Panel title="Arus Asing & Smart Money" meta={sorted.length ? `${sorted.length} hari · ${sorted[0].date} s/d ${sorted[sorted.length - 1].date}` : "belum ada data"}>
        <div className="space-y-3 p-4">
          <p className="text-[12.5px] text-fg-dim">
            {auto.days.length > 0
              ? `Otomatis dari Ringkasan Saham IDX: ${auto.days.length} hari tersimpan di server, diperbarui setiap hari bursa setelah tutup.${auto.building ? " Masih menyiapkan riwayat lebih lama..." : ""}`
              : auto.building || !auto.loaded
                ? "Menyiapkan data otomatis dari Ringkasan Saham IDX. Halaman ini terisi sendiri, tidak perlu unggah berkas."
                : "Data otomatis belum tersedia."}
            {auto.error && <span className="text-warn"> Catatan sumber: {auto.error}.</span>}
          </p>
          <p className="text-[11.5px] text-fg-faint">
            Opsional: tambah atau koreksi manual dengan unduhan dari <a href={IDX_PAGE} target="_blank" rel="noreferrer" className="text-tick underline">Ringkasan Saham di IDX</a> (centang semua kolom). Berkas yang tanggalnya sama menimpa data otomatis.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <label className="cursor-pointer rounded-lg bg-tick px-3.5 py-2 text-[12.5px] font-semibold text-canvas hover:brightness-110">
              Tambah berkas manual (opsional)
              <input type="file" multiple accept=".xlsx,.csv" className="hidden" onChange={(e) => { if (e.target.files?.length) void upload(e.target.files); e.target.value = ""; }} />
            </label>
            {sorted.length > 0 && <button type="button" className="text-[12px] text-fg-faint hover:text-down" onClick={() => { if (window.confirm("Hapus semua riwayat yang tersimpan di browser ini?")) void clearDays().then(() => { setDays([]); setNotes([]); }); }}>Hapus riwayat</button>}
          </div>
          {notes.length > 0 && <ul className="max-h-28 overflow-auto text-[11.5px] text-fg-dim">{notes.map((n, i) => <li key={i} className={n.includes("GAGAL") ? "text-down" : ""}>{n}</li>)}</ul>}
        </div>
      </Panel>

      {days === null || !auto.loaded ? <Panel title="Memuat"><Notice>Membaca riwayat...</Notice></Panel> : sorted.length === 0 ? <Panel title={auto.building ? "Menyiapkan data" : "Belum ada data"}><Notice>{auto.building ? "Mengambil Ringkasan Saham IDX per hari bursa. Biasanya selesai dalam beberapa menit; halaman ini memperbaruinya sendiri." : `Pengambilan otomatis dari IDX belum berhasil${auto.error ? ` (${auto.error})` : ""}. Sistem mencoba lagi sendiri; sementara itu Anda bisa menambah berkas manual. Sinyal transaksi dan volume butuh ${RULES.history + 1} hari.`}</Notice></Panel> : (
        <>
          <Pills options={[["1", "1 hari"], ["5", "5 hari"], ["20", "20 hari"]]} value={window_} onChange={setWindow} />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label={`Neto asing pasar (${have} hari data)`} value={rp(windowNet)} accent={toneCls(windowNet)} sub="taksiran, semua saham" />
            <Kpi label="Akumulasi diam-diam" value={rows.filter((r) => r.signals.includes("Akumulasi diam-diam")).length} sub="sesuai filter" />
            <Kpi label="Jual saat harga naik" value={rows.filter((r) => r.signals.includes("Jual saat harga naik")).length} sub="sesuai filter" />
            <Kpi label="Transaksi membesar" value={rows.filter((r) => r.signals.includes("Transaksi membesar")).length} sub={sorted.length > RULES.history ? "sesuai filter" : `butuh ${RULES.history + 1} hari`} />
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            <Panel title="Neto asing harian">
              <ul className="space-y-1 p-4 text-[12px]">
                {market.slice(-10).map((m) => (
                  <li key={m.date} className="flex items-center gap-2"><span className="w-20 font-mono text-fg-faint">{m.date.slice(5)}</span><span className="h-2 flex-1 rounded bg-raised"><span className={`block h-2 rounded ${m.net >= 0 ? "bg-up" : "bg-down"}`} style={{ width: `${(Math.abs(m.net) / maxDay) * 100}%` }} /></span><span className={`w-24 text-right font-mono ${toneCls(m.net)}`}>{rp(m.net)}</span></li>
                ))}
              </ul>
            </Panel>
            <Panel title="Rotasi asing per sektor" meta={`${have} hari`}>
              {sectors.length === 0 ? <Notice>Menunggu data sektor dari screener.</Notice> : (
                <ul className="space-y-1 p-4 text-[12px]">
                  {sectors.map(([k, v]) => (
                    <li key={k} className="flex items-center gap-2"><span className="w-36 truncate text-fg-dim">{k}</span><span className="h-2 flex-1 rounded bg-raised"><span className={`block h-2 rounded ${v >= 0 ? "bg-up" : "bg-down"}`} style={{ width: `${(Math.abs(v) / maxSector) * 100}%` }} /></span><span className={`w-24 text-right font-mono ${toneCls(v)}`}>{rp(v)}</span></li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
          <div className="flex flex-col gap-2">
            <Pills options={[["semua", "Semua"], ...SIGNALS.map((s) => [s, s] as [Signal, string])]} value={signal} onChange={setSignal} />
            <Pills options={[["0", "Semua likuiditas"], ["1e9", "Nilai ≥ Rp1 M/hari"], ["1e10", "≥ Rp10 M/hari"]]} value={minValue} onChange={setMinValue} />
          </div>
          <Panel title="Saham" meta={`${rows.length} saham · klik untuk detail`}>
            <div className="flex max-h-[32rem] flex-col">
              <DataTable rows={rows} columns={columns} rowKey={(r) => r.code} initialSort={{ key: "net", dir: -1 }} onSelect={(r) => router.push(`/stocks?tab=detail&kode=${r.code}`)} />
            </div>
          </Panel>
        </>
      )}
      <Panel title="Cara membaca">
        <ul className="list-disc space-y-1 py-4 pr-4 pl-8 text-[12.5px] text-fg-dim">
          <li>Neto asing (Rp) = taksiran: lembar beli dikurangi jual asing × harga rata-rata hari itu.</li>
          <li>Akumulasi diam-diam: neto beli ≥5% volume, harga bergerak tidak lebih dari ±3%. Asing borong: neto beli ≥5% dengan harga bergerak lebih besar.</li>
          <li>Jual saat harga naik / Asing keluar: neto jual ≥5% saat harga naik / turun lebih dari 3%.</li>
          <li>Transaksi membesar: nilai per transaksi ≥2× rata-rata hingga 20 hari sebelumnya. Volume meledak: ≥3×. Crossing besar: pasar non-reguler ≥30% nilai.</li>
          <li>Data ini tidak menunjukkan broker mana yang membeli saham tertentu. “Asing” mengikuti klasifikasi bursa, dan sinyal belum diuji terhadap return ke depan. {DISCLAIMER}</li>
        </ul>
      </Panel>
    </div>
  );
}
