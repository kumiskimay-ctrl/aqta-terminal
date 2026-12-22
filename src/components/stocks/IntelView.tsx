"use client";

import { useEffect, useMemo, useState } from "react";
import { Kpi, Notice, Panel, Pills, useApi } from "@/components/ui";
import { useLocal } from "@/lib/useLocal";
import { detectAnomalies } from "@/lib/stocks/anomaly";
import { propagate, sharedOwners, type Kind, type Rel } from "@/lib/stocks/linkage";
import type { Snapshot } from "@/lib/stocks/ownership";
import { qLabel, type QRow } from "@/lib/stocks/quarterly";
import { baseFromRows, DEFAULT_ASSUME, NO_SHOCK, PRESETS, simulate, tornado, ZERO_EXPOSURE, type Exposure, type Shock } from "@/lib/stocks/scenario";
import { CodePicker } from "./useDetail";
import { DISCLAIMER, NUM_INPUT, toneCls } from "./shared";

type Section = "skenario" | "lintas" | "anomali";
type Lapkeu = { status: "empty"; message: string } | { status: "ready"; code: string; name: string; rows: QRow[] };
const idr = (v: number | null | undefined) => { if (v == null || !Number.isFinite(v)) return "–"; const a = Math.abs(v), s = v < 0 ? "-" : ""; return a >= 1e12 ? `${s}${(a / 1e12).toFixed(2)} T` : a >= 1e9 ? `${s}${(a / 1e9).toFixed(1)} M` : `${s}${(a / 1e6).toFixed(0)} jt`; };
const pc = (v: number | null, d = 1) => (v == null ? "–" : `${v >= 0 ? "+" : ""}${(v * 100).toFixed(d)}%`);

const bigRp = (v: number) => (v >= 1e12 ? `${(v / 1e12).toFixed(2)} T` : v >= 1e9 ? `${(v / 1e9).toFixed(1)} M` : `${(v / 1e6).toFixed(0)} jt`);

function useStatements(code: string) {
  const r = useApi<Lapkeu>(code.length === 4 ? `/api/stocks/lapkeu?kode=${code}` : null, 3600_000);
  return { ...r, rows: r.data?.status === "ready" ? r.data.rows : null, empty: r.data?.status === "empty" ? r.data.message : null };
}

function Num({ label, value, onChange, step = 1, hint }: { label: string; value: number; onChange: (n: number) => void; step?: number; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11.5px] text-fg-dim">{label}</span>
      <input type="number" step={step} value={Number.isFinite(value) ? value : 0} onChange={(e) => onChange(Number(e.target.value))} className={NUM_INPUT} aria-label={label} />
      {hint && <span className="mt-0.5 block text-[10.5px] text-fg-faint">{hint}</span>}
    </label>
  );
}

function Scenario({ code, setCode }: { code: string; setCode: (c: string) => void }) {
  const st = useStatements(code);
  const [store, setStore] = useLocal<Record<string, Exposure>>("aqta.intel.exposure", {});
  const [shock, setShock] = useState<Shock>({ fx: 10, rateBps: 100, comm: -20, volume: -5 });
  const base = useMemo(() => (st.rows ? baseFromRows(st.rows) : null), [st.rows]);
  const exp: Exposure = { ...ZERO_EXPOSURE, ...(store[code] ?? {}) };
  const setExp = (patch: Partial<Exposure>) => setStore({ ...store, [code]: { ...exp, ...patch } });
  const res = base ? simulate(base, exp, shock) : null;
  const tor = base ? tornado(base, exp, shock) : [];
  const maxT = Math.max(1, ...tor.map((t) => Math.abs(t.dNi)));
  const pct01 = (k: keyof Exposure, label: string, hint?: string) => <Num label={label} hint={hint} step={5} value={Math.round(exp[k] * 100)} onChange={(n) => setExp({ [k]: Math.max(0, Math.min(k === "commRev" || k === "commCost" ? 300 : 100, n)) / 100 })} />;
  return (
    <div className="space-y-3">
      <Panel title="Simulasi skenario makro" meta="bagaimana jika">
        <div className="space-y-3 p-4">
          <p className="text-[12.5px] text-fg-dim">Pilih emiten, isi seberapa besar bisnisnya terpapar kurs, bunga, dan komoditas, lalu geser guncangannya. Dasarnya laporan 4 kuartal terakhir. Hasilnya hitungan orde pertama yang linear, bukan prakiraan.</p>
          <CodePicker value={code} onChange={setCode} />
          {st.loading && <Notice>Memuat laporan keuangan...</Notice>}
          {st.empty && <Notice>{st.empty}</Notice>}
          {st.error && <Notice>{st.error}</Notice>}
          {st.rows && !base && <Notice>Butuh minimal 4 kuartal lengkap (pendapatan, laba usaha, laba bersih) untuk dasar hitungan.</Notice>}
        </div>
      </Panel>
      {base && res && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label="Pendapatan 4 kuartal" value={idr(base.rev)} sub={`laba usaha ${idr(base.op)}`} />
            <Kpi label="Laba bersih 4 kuartal" value={idr(base.ni)} sub={`utang ${idr(base.debt)}`} />
            <Kpi label="Perubahan laba skenario" value={idr(res.dNi)} accent={toneCls(res.dNi)} sub={res.dNiPct == null ? "laba dasar tidak positif" : pc(res.dNiPct)} />
            <Kpi label="Selisih kurs utang USD" value={idr(res.revaluation)} accent={toneCls(res.revaluation)} sub="non-tunai, sekali jalan" />
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            <Panel title="Guncangan">
              <div className="grid grid-cols-2 gap-3 p-4">
                <Num label="Kurs USD/IDR (%)" step={1} value={shock.fx} onChange={(n) => setShock({ ...shock, fx: n })} hint="+10 = rupiah melemah 10%" />
                <Num label="Suku bunga (bps)" step={25} value={shock.rateBps} onChange={(n) => setShock({ ...shock, rateBps: n })} />
                <Num label="Harga komoditas (%)" step={5} value={shock.comm} onChange={(n) => setShock({ ...shock, comm: n })} />
                <Num label="Volume permintaan (%)" step={1} value={shock.volume} onChange={(n) => setShock({ ...shock, volume: n })} />
              </div>
              <div className="flex flex-wrap gap-2 px-4 pb-4">
                {([["Rupiah melemah 10%", { ...NO_SHOCK, fx: 10 }], ["Bunga +100 bps", { ...NO_SHOCK, rateBps: 100 }], ["Komoditas -30%", { ...NO_SHOCK, comm: -30 }], ["Resesi", { fx: 8, rateBps: 0, comm: -15, volume: -10 }]] as [string, Shock][]).map(([l, s]) => <button key={l} type="button" onClick={() => setShock(s)} className="rounded-full border border-line px-2.5 py-1 text-[11.5px] hover:border-tick">{l}</button>)}
              </div>
            </Panel>
            <Panel title="Eksposur emiten ini" meta="tebakan awal, ubah sesuai laporan tahunan">
              <div className="space-y-3 p-4">
                <select aria-label="Titik awal eksposur" className={NUM_INPUT} value="" onChange={(e) => { const p = PRESETS[e.target.value]; if (p) setStore({ ...store, [code]: p.e }); }}>
                  <option value="">Pakai titik awal...</option>
                  {Object.entries(PRESETS).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}
                </select>
                <div className="grid grid-cols-2 gap-3">
                  {pct01("usdRev", "Pendapatan USD (%)")}{pct01("usdCost", "Biaya USD (%)")}{pct01("usdDebt", "Utang USD (%)")}{pct01("floatDebt", "Utang bunga mengambang (%)")}
                  {pct01("commRev", "Ikut harga komoditas, pendapatan (%)", "100 = ikut penuh")}{pct01("commCost", "Ikut harga komoditas, biaya (%)")}
                </div>
              </div>
            </Panel>
          </div>
          <Panel title="Kontribusi tiap guncangan terhadap laba bersih">
            <ul className="space-y-1.5 p-4 text-[12.5px]">
              {tor.map((t) => <li key={t.name} className="flex items-center gap-2"><span className="w-36 text-fg-dim">{t.name}</span><span className="relative h-3 flex-1 rounded bg-raised"><span className={`absolute top-0 bottom-0 rounded ${t.dNi >= 0 ? "bg-up" : "bg-down"}`} style={t.dNi >= 0 ? { left: "50%", width: `${(Math.abs(t.dNi) / maxT) * 50}%` } : { right: "50%", width: `${(Math.abs(t.dNi) / maxT) * 50}%` }} /><span className="absolute top-0 bottom-0 left-1/2 w-px bg-line-strong" /></span><span className={`w-24 text-right font-mono ${toneCls(t.dNi)}`}>{idr(t.dNi)}</span></li>)}
            </ul>
            <p className="px-4 pb-4 text-[11.5px] text-fg-faint">Asumsi: pajak {DEFAULT_ASSUME.tax * 100}%, bunga utang {DEFAULT_ASSUME.debtRate * 100}%, {DEFAULT_ASSUME.variableCost * 100}% biaya ikut volume. Tidak memodelkan harga jual, lindung nilai, atau tanggapan manajemen. Titik awal eksposur hanyalah tebakan umum per jenis bisnis.</p>
          </Panel>
        </>
      )}
    </div>
  );
}

function Linkage({ code, setCode }: { code: string; setCode: (c: string) => void }) {
  const [rels, setRels] = useLocal<Rel[]>("aqta.intel.rels", []);
  const [draft, setDraft] = useState<{ from: string; to: string; kind: Kind; w: number }>({ from: "", to: "", kind: "pelanggan", w: 20 });
  const [shock, setShock] = useState(-20);
  const [snaps, setSnaps] = useState<Snapshot[]>([]);
  useEffect(() => { fetch("/api/stocks/ownership", { cache: "no-store" }).then((r) => r.json()).then((j: { snaps?: Snapshot[] }) => setSnaps(j.snaps ?? [])).catch(() => {}); }, []);
  const impacts = useMemo(() => (code.length === 4 ? propagate(rels, code, shock) : []), [rels, code, shock]);
  const shared = useMemo(() => (snaps.length && code.length === 4 ? sharedOwners(snaps[snaps.length - 1], code) : []), [snaps, code]);
  const ok = /^[A-Z]{4}$/.test(draft.from) && /^[A-Z]{4}$/.test(draft.to) && draft.from !== draft.to && draft.w > 0 && draft.w <= 100;
  return (
    <div className="space-y-3">
      <Panel title="Lintas emiten: pelanggan dan pemasok" meta={`${rels.length} hubungan`}>
        <div className="space-y-3 p-4">
          <p className="text-[12.5px] text-fg-dim">Tidak ada sumber terstruktur gratis untuk rantai pasok, jadi hubungan ini Anda isi dari laporan tahunan (bagian pelanggan utama dan pemasok utama). Disimpan di browser ini. Setelah ada hubungan, guncangan satu emiten dirambatkan ke yang terkait.</p>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <label className="block"><span className="mb-1 block text-[11.5px] text-fg-dim">Dari (kode)</span><input aria-label="Dari kode" value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4) })} className={`${NUM_INPUT} uppercase`} /></label>
            <label className="block"><span className="mb-1 block text-[11.5px] text-fg-dim">Ke (kode)</span><input aria-label="Ke kode" value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4) })} className={`${NUM_INPUT} uppercase`} /></label>
            <label className="block"><span className="mb-1 block text-[11.5px] text-fg-dim">Jenis</span><select aria-label="Jenis hubungan" value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as Kind })} className={NUM_INPUT}><option value="pelanggan">Dari = pelanggan Ke</option><option value="pemasok">Dari = pemasok Ke</option></select></label>
            <Num label="Bobot (%)" value={draft.w} step={5} onChange={(n) => setDraft({ ...draft, w: n })} hint={draft.kind === "pelanggan" ? "% pendapatan Ke dari Dari" : "% biaya Ke dari Dari"} />
            <div className="flex items-end"><button type="button" disabled={!ok} onClick={() => { setRels([...rels.filter((r) => !(r.from === draft.from && r.to === draft.to && r.kind === draft.kind)), { from: draft.from, to: draft.to, kind: draft.kind, w: draft.w / 100 }]); setDraft({ ...draft, from: "", to: "" }); }} className="h-9 rounded-lg bg-tick px-3 text-[12.5px] font-semibold text-canvas disabled:opacity-40">Tambah</button></div>
          </div>
          {rels.length > 0 && (
            <ul className="flex flex-wrap gap-2 text-[12px]">
              {rels.map((r, i) => <li key={i} className="flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1"><span className="font-mono">{r.from}</span><span className="text-fg-faint">{r.kind === "pelanggan" ? "pelanggan dari" : "pemasok bagi"}</span><span className="font-mono">{r.to}</span><span className="text-fg-faint">{Math.round(r.w * 100)}%</span><button type="button" aria-label={`Hapus ${r.from} ${r.to}`} onClick={() => setRels(rels.filter((_, j) => j !== i))} className="text-fg-faint hover:text-down">×</button></li>)}
            </ul>
          )}
        </div>
      </Panel>
      <Panel title="Perambatan guncangan" meta="sampai 3 lompatan">
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap items-end gap-3"><CodePicker value={code} onChange={setCode} label="Emiten yang terkena guncangan" /><div className="w-40"><Num label="Perubahan pendapatan (%)" value={shock} step={5} onChange={setShock} /></div></div>
          {code.length !== 4 ? <Notice>Pilih kode emiten.</Notice> : rels.length === 0 ? <Notice>Tambah minimal satu hubungan di atas.</Notice> : impacts.length === 0 ? <Notice>{code} belum punya hubungan keluar. Tambahkan dengan {code} di kolom “Dari”.</Notice> : (
            <table className="w-full text-[12.5px]"><thead className="text-left text-fg-faint"><tr><th className="py-1 font-normal">Emiten</th><th className="font-normal">Lompatan</th><th className="font-normal">Jalur</th><th className="text-right font-normal">Perkiraan efek</th></tr></thead>
              <tbody>{impacts.map((i) => <tr key={i.code} className="border-t border-line"><td className="py-1 font-semibold">{i.code}</td><td>{i.hops}</td><td className="font-mono text-[11.5px] text-fg-dim">{i.via}</td><td className={`text-right font-mono ${toneCls(i.pct)}`}>{i.pct >= 0 ? "+" : ""}{i.pct.toFixed(1)}%</td></tr>)}</tbody></table>
          )}
          <p className="text-[11.5px] text-fg-faint">Efek = guncangan × bobot di tiap hubungan; hubungan pemasok membalik arah. Pada jalur ganda diambil yang terbesar. Ini hitungan pertama kasar, bukan ramalan laba.</p>
        </div>
      </Panel>
      <Panel title="Kandidat afiliasi dari kepemilikan (KSEI ≥1%)" meta={snaps.length ? `per ${snaps[snaps.length - 1].date}` : "belum ada laporan"}>
        <div className="p-4 text-[12.5px]">
          {!snaps.length ? <Notice>Belum ada laporan kepemilikan di server. Unggah di tab Struktur pemilik.</Notice> : code.length !== 4 ? <Notice>Pilih kode emiten di atas.</Notice> : shared.length === 0 ? <p className="text-fg-dim">Tidak ada emiten lain dengan pemilik korporasi atau perorangan yang sama (≥10%).</p> : (
            <ul className="space-y-1">{shared.map((s) => <li key={`${s.code}${s.owner}`} className="flex flex-wrap items-center gap-2"><b>{s.code}</b><span className="text-fg-dim">{s.owner}: {s.pctA.toFixed(1)}% di {code}, {s.pctB.toFixed(1)}% di {s.code}</span><button type="button" onClick={() => setDraft({ from: code, to: s.code, kind: "pelanggan", w: 20 })} className="text-tick hover:underline">pakai sebagai hubungan</button></li>)}</ul>
          )}
          <p className="mt-2 text-[11.5px] text-fg-faint">Pemilik sama belum tentu berarti transaksi antar perusahaan. Periksa laporan tahunan sebelum memakainya sebagai hubungan.</p>
        </div>
      </Panel>
    </div>
  );
}

function Anomaly({ code, setCode }: { code: string; setCode: (c: string) => void }) {
  const st = useStatements(code);
  const res = useMemo(() => (st.rows ? detectAnomalies(st.rows) : null), [st.rows]);
  const cls = { Bersih: "border-up/40 bg-up/5", "Perlu dicermati": "border-warn/40 bg-warn/5", "Banyak tanda": "border-down/40 bg-down/5", "Data kurang": "border-line bg-surface" } as const;
  return (
    <div className="space-y-3">
      <Panel title="Anomali laporan keuangan" meta="pola yang layak ditelusuri">
        <div className="space-y-3 p-4">
          <p className="text-[12.5px] text-fg-dim">Memeriksa laporan kuartalan terhadap kebiasaan perusahaan sendiri: lonjakan tak wajar, laba tanpa kas, akrual yang menanjak, laba menumpuk di akhir tahun, kas yang dipompa utang. Melengkapi Beneish/Altman di tab Forensik, yang butuh data dua tahun penuh.</p>
          <CodePicker value={code} onChange={setCode} />
          {st.loading && <Notice>Memuat laporan keuangan...</Notice>}
          {st.empty && <Notice>{st.empty}</Notice>}
          {st.error && <Notice>{st.error}</Notice>}
        </div>
      </Panel>
      {res && (
        <>
          <div className={`rounded-xl border p-4 ${cls[res.verdict]}`}>
            <p className="text-[15px] font-semibold">{res.verdict}</p>
            <p className="mt-1 text-[12.5px] text-fg-dim">{res.items.length} tanda dari {res.checked} pemeriksaan yang bisa dihitung, memakai {res.quarters} kuartal laporan.</p>
            {res.verdict === "Data kurang" && <p className="mt-2 text-[12.5px] leading-relaxed text-fg-dim">Belum cukup pemeriksaan yang bisa dijalankan untuk menyimpulkan apa pun. Ini bukan berarti laporannya bermasalah. Biasanya penyebabnya emiten baru melapor atau laporan lama belum terkumpul. Laporan resmi dikumpulkan otomatis tiap malam, jadi coba lagi besok atau pilih emiten lain.</p>}
            {res.limited && res.verdict !== "Data kurang" && <p className="mt-2 text-[12.5px] leading-relaxed text-fg-dim">Riwayat laporan masih pendek ({res.quarters} kuartal), jadi beberapa pemeriksaan memakai batas tetap, bukan perbandingan dengan kebiasaan perusahaan sendiri. Hasil lebih kasar.</p>}
            {res.skipped.length > 0 && (
              <div className="mt-3">
                <p className="mb-1.5 text-[11.5px] text-fg-faint">Tidak bisa diperiksa karena data kurang:</p>
                <div className="flex flex-wrap gap-1.5">{res.skipped.map((x) => <span key={x} className="chip text-fg-dim">{x}</span>)}</div>
              </div>
            )}
          </div>
          {res.items.map((a) => (
            <div key={a.id} className={`rounded-lg border p-3 text-[12.5px] ${a.level === "bad" ? "border-down/40" : "border-warn/40"}`}>
              <p className="font-semibold">{a.name} <span className={a.level === "bad" ? "text-down" : "text-warn"}>· {a.level === "bad" ? "serius" : "waspada"}</span></p>
              <p className="mt-0.5 text-fg-dim">{a.text}</p>
              <p className="mt-1 text-fg-faint">{a.plain}</p>
            </div>
          ))}
          {st.rows && st.rows.length > 0 && (
            <Panel title="Data laporan yang tersedia" meta={`${st.rows.length} kuartal · ${code}`}>
              <div className="overflow-x-auto p-3">
                <table className="w-full min-w-[560px] text-[12px]">
                  <thead className="text-left text-[11.5px] text-fg-dim"><tr><th className="px-2 py-1.5 font-medium">Kuartal</th>{(["rev", "gp", "ni", "cfo", "equity", "debt"] as const).map((k) => <th key={k} className="px-2 py-1.5 text-right font-medium">{({ rev: "Pendapatan", gp: "Laba kotor", ni: "Laba bersih", cfo: "Kas operasi", equity: "Ekuitas", debt: "Utang" })[k]}</th>)}</tr></thead>
                  <tbody>
                    {st.rows.slice(0, 8).map((r) => (
                      <tr key={r.date} className="border-t border-line/60">
                        <td className="px-2 py-1.5 font-medium">{qLabel(r.date)}</td>
                        {(["rev", "gp", "ni", "cfo", "equity", "debt"] as const).map((k) => {
                          const v = r.v[k];
                          return <td key={k} className={`px-2 py-1.5 text-right font-mono ${v == null ? "text-fg-faint" : k === "ni" || k === "cfo" ? (v < 0 ? "text-down" : "") : ""}`}>{v == null ? "–" : `${v < 0 ? "-" : ""}Rp${bigRp(Math.abs(v))}`}</td>;
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-2 px-2 text-[11.5px] text-fg-faint">Angka apa adanya dari sumber; tanda “–” berarti sumber tidak menyediakannya. Tidak ada angka yang diisi atau diperkirakan.</p>
              </div>
            </Panel>
          )}
          {res.items.length === 0 && res.verdict === "Bersih" && <Notice>Tidak ada pola janggal pada pemeriksaan yang bisa dihitung.</Notice>}
        </>
      )}
    </div>
  );
}

export function IntelView() {
  const [section, setSection] = useState<Section>("skenario");
  const [code, setCode] = useState("");
  return (
    <div className="flex flex-col gap-3">
      <Pills options={[["skenario", "Simulasi skenario"], ["lintas", "Lintas emiten"], ["anomali", "Anomali laporan"]]} value={section} onChange={setSection} />
      {section === "skenario" && <Scenario code={code} setCode={setCode} />}
      {section === "lintas" && <Linkage code={code} setCode={setCode} />}
      {section === "anomali" && <Anomaly code={code} setCode={setCode} />}
      <p className="text-[11.5px] text-fg-faint">Hasil dihitung dari laporan publik dan asumsi yang ditampilkan; bukan prakiraan. {DISCLAIMER}</p>
    </div>
  );
}
