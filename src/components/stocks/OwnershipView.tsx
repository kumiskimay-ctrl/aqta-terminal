"use client";

import { useEffect, useMemo, useState } from "react";
import { DataTable, Kpi, Notice, Panel, Pills, type Column } from "@/components/ui";
import { allStructures, changes, ego, GRAPH_SIZE, history, investors, looksLikeFivePercent, normName, ownerGroups, parseOwnership, structureOf, groupByCode, TYPE_LABEL, type Change, type Focus, type InvAgg, type InvType, type Snapshot, type Structure } from "@/lib/stocks/ownership";
import { extractPdfPages, tableFromPages } from "@/lib/stocks/ownershipPdf";
import { readCsv, readXlsx } from "@/lib/stocks/sheet";
import { clearSnaps, loadSnaps, saveSnaps } from "./ownStore";
import { DISCLAIMER, NUM_INPUT } from "./shared";
import { OwnershipInsights } from "./OwnershipInsights";
import { buildInsights } from "@/lib/stocks/ownershipInsights";
import { BarRow, HowTo, OWN_TABS, TabCards, TypeLegend } from "./OwnershipParts";

const IDX_ANNOUNCE = "https://www.idx.co.id/id/berita/pengumuman/";
const KSEI_PAGE = "https://www.idx.co.id/id/perusahaan-tercatat/data-kepemilikan-saham/";
type Section = "temuan" | "struktur" | "jaringan" | "pemilik" | "perubahan" | "grup" | "treasuri";
const TYPE_CLS: Record<InvType, string> = { ID: "#e0a458", CP: "#5aa9e6", MF: "#8e8e93", IB: "#7bc47f", SC: "#b58ae0", IS: "#e07a8f", PF: "#4fc1b0", OT: "#8e8e93" };
const n0 = new Intl.NumberFormat("id-ID");
const p2 = (x: number) => `${x.toFixed(2)}%`;
const LINES = ["#5aa9e6", "#e0a458", "#7bc47f", "#b58ae0", "#e07a8f", "#4fc1b0", "#c9c24f", "#8e8e93"];

function Graph({ snap, focus, onPick }: { snap: Snapshot; focus: Focus; onPick: (f: Focus) => void }) {
  const g = useMemo(() => ego(snap, focus), [snap, focus]);
  const byId = new Map(g.nodes.map((n) => [n.id, n]));
  const maxPct = Math.max(1, ...g.edges.map((e) => e.pct));
  if (!g.nodes.length) return <Notice>Tidak ada data untuk dipetakan.</Notice>;
  const center = g.nodes[0];
  const ring1 = g.nodes.filter((n) => n.ring === 1);
  const ring2 = g.nodes.filter((n) => n.ring === 2);
  const isIssuer = focus.kind === "issuer";
  const w1 = isIssuer ? "pemegang" : "emiten";
  const w2 = isIssuer ? "emiten lain" : "pemegang lain";
  const pctOf = (x: string, y: string) => g.edges.find((e) => (e.a === x && e.b === y) || (e.a === y && e.b === x))?.pct;
  const short = (n: { kind: string; label: string }) => (n.kind === "issuer" ? n.label : n.label.replace(/^PT\.? /i, ""));
  const present = [...new Set(g.nodes.filter((n) => n.kind === "holder").map((n) => n.type ?? "OT"))];
  const detail = ring1.map((n) => ({ n, pct: pctOf(center.id, n.id) ?? 0, next: ring2.map((m) => ({ m, pct: pctOf(n.id, m.id) })).filter((x) => x.pct != null).sort((x, y) => (y.pct ?? 0) - (x.pct ?? 0)) })).sort((x, y) => y.pct - x.pct);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Kpi label={isIssuer ? "Saham di pusat" : "Pemegang di pusat"} value={short(center)} sub={center.sub} />
        <Kpi label={`Terhubung langsung`} value={ring1.length} sub={`${w1}${g.hidden > 0 ? " (terbesar)" : ""}`} />
        <Kpi label="Hubungan lanjutan" value={ring2.length} sub={`${w2} di ujung peta`} />
        <Kpi label="Garis di peta" value={g.edges.length} sub={g.hidden > 0 ? `+${g.hidden} lebih kecil disembunyikan` : "semua ditampilkan"} />
      </div>
      <svg viewBox={`0 0 ${GRAPH_SIZE} ${GRAPH_SIZE}`} className="mx-auto h-auto w-full max-w-[680px]" role="img" aria-label="Jaringan pemilik dan emiten">
        {g.edges.map((e, i) => { const a = byId.get(e.a)!, b = byId.get(e.b)!; return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="currentColor" className="text-line-strong" strokeOpacity={0.35 + 0.5 * (e.pct / maxPct)} strokeWidth={0.6 + 3.4 * (e.pct / maxPct)} />; })}
        {g.nodes.map((n) => {
          const fill = n.kind === "issuer" ? "#2f6fed" : TYPE_CLS[n.type ?? "OT"];
          return (
            <g key={n.id} tabIndex={0} role="button" aria-label={`${n.label}, ${n.sub}`} className="cursor-pointer outline-none" onClick={() => n.ring > 0 && onPick({ kind: n.kind, key: n.key })} onKeyDown={(ev) => { if (ev.key === "Enter" && n.ring > 0) onPick({ kind: n.kind, key: n.key }); }}>
              <title>{`${n.label} · ${n.sub}`}</title>
              <circle cx={n.x} cy={n.y} r={n.r} fill={fill} fillOpacity={n.ring === 0 ? 0.95 : 0.78} stroke={n.foreign ? "#fff" : "none"} strokeDasharray={n.foreign ? "3 2" : undefined} strokeWidth={1.4} />
              <text x={n.x} y={n.y + n.r + 12} textAnchor="middle" className="fill-current text-fg" style={{ fontSize: n.ring === 0 ? 13 : 10.5, fontWeight: n.ring < 2 ? 600 : 400 }}>{(() => { const t = n.kind === "issuer" ? n.label : n.label.replace(/^PT\.? /i, ""); return t.length > 20 ? `${t.slice(0, 19)}…` : t; })()}</text>
            </g>
          );
        })}
      </svg>
      <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-[11.5px] text-fg-dim">
        <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: "#2f6fed" }} />Emiten (saham)</li>
        {present.map((t) => <li key={t} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: TYPE_CLS[t] }} />{TYPE_LABEL[t]}</li>)}
        <li className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-full border border-dashed border-fg" />Asing</li>
      </ul>
      <div className="space-y-2">
        <p className="text-[12.5px] font-semibold">Rincian {ring1.length} {w1} langsung</p>
        <ul className="space-y-2">
          {detail.map(({ n, pct, next }) => (
            <li key={n.id} className="rounded-lg border border-line p-2.5 text-[12.5px]">
              <button type="button" onClick={() => onPick({ kind: n.kind, key: n.key })} className="flex w-full items-baseline justify-between gap-3 text-left hover:text-tick">
                <span className="min-w-0 truncate font-semibold">{short(n)}<span className="ml-1.5 font-normal text-fg-faint">{n.sub}{n.foreign ? " · asing" : ""}</span></span>
                <span className="shrink-0 font-mono">{p2(pct)}</span>
              </button>
              <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-raised"><span className="block h-full rounded-full" style={{ width: `${Math.min(100, (pct / Math.max(1, detail[0].pct)) * 100)}%`, background: n.kind === "issuer" ? "#2f6fed" : TYPE_CLS[n.type ?? "OT"] }} /></span>
              <p className="mt-1.5 text-[11.5px] text-fg-faint">{next.length ? <>Juga {isIssuer ? "memegang" : "dimiliki oleh"}: {next.slice(0, 6).map((x, i) => <span key={x.m.id}>{i > 0 && " · "}<b className="font-mono font-medium text-fg-dim">{short(x.m)}</b> {p2(x.pct!)}</span>)}{next.length > 6 ? ` +${next.length - 6} lagi` : ""}</> : "Tidak ada hubungan lanjutan yang tampil."}</p>
            </li>
          ))}
        </ul>
      </div>
      <p className="mt-1 text-center text-[11.5px] text-fg-faint">Tebal garis dan ukuran lingkaran = persen kepemilikan. Klik lingkaran atau nama di rincian untuk memindahkan pusat peta.</p>
    </div>
  );
}

function HistoryChart({ snaps, code }: { snaps: Snapshot[]; code: string }) {
  const h = useMemo(() => history(snaps, code), [snaps, code]);
  const series = h.series.slice(0, 8);
  if (h.dates.length < 2) return <Notice>Butuh minimal 2 laporan bulanan untuk grafik riwayat. Unggah laporan bulan lain.</Notice>;
  const W = 640, H = 220, L = 38, B = 22;
  const max = Math.max(1, ...series.flatMap((s) => s.pct.filter((x): x is number => x != null)));
  const x = (i: number) => L + ((W - L - 8) * i) / (h.dates.length - 1);
  const y = (v: number) => 8 + (H - B - 8) * (1 - v / max);
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Riwayat persen kepemilikan ${code}`}>
        {[0, 0.5, 1].map((t) => <g key={t}><line x1={L} x2={W - 8} y1={y(max * t)} y2={y(max * t)} className="text-line" stroke="currentColor" strokeWidth={0.6} /><text x={L - 4} y={y(max * t) + 3} textAnchor="end" style={{ fontSize: 9 }} className="fill-current text-fg-faint">{(max * t).toFixed(0)}%</text></g>)}
        {h.dates.map((d, i) => <text key={d} x={x(i)} y={H - 6} textAnchor="middle" style={{ fontSize: 9 }} className="fill-current text-fg-faint">{d.slice(2, 7)}</text>)}
        {series.map((s, k) => {
          const pts = s.pct.map((v, i) => (v == null ? null : [x(i), y(v)] as const));
          const path = pts.reduce((a, p, i) => (p ? `${a}${pts[i - 1] ? "L" : "M"}${p[0]},${p[1]}` : a), "");
          return <g key={s.key}><path d={path} fill="none" stroke={LINES[k % LINES.length]} strokeWidth={2} />{pts.map((p, i) => p && <circle key={i} cx={p[0]} cy={p[1]} r={2.6} fill={LINES[k % LINES.length]}><title>{`${s.name} ${h.dates[i]}: ${s.pct[i]}%`}</title></circle>)}</g>;
        })}
      </svg>
      <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-fg-dim">{series.map((s, k) => <li key={s.key} className="flex items-center gap-1.5"><span className="inline-block h-2 w-3 rounded-sm" style={{ background: LINES[k % LINES.length] }} />{s.name}</li>)}</ul>
    </div>
  );
}

export function OwnershipView() {
  const [local, setSnaps] = useState<Snapshot[] | null>(null);
  const [remote, setRemote] = useState<Snapshot[] | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [section, setSection] = useState<Section>("temuan");
  const [code, setCode] = useState("");
  const [focus, setFocus] = useState<Focus | null>(null);
  const [q, setQ] = useState("");
  const [minPct, setMinPct] = useState<"10" | "20" | "30">("20");

  useEffect(() => { fetch("/api/stocks/ownership", { cache: "no-store" }).then((r) => r.json()).then((j: { snaps?: Snapshot[] }) => setRemote(j.snaps ?? [])).catch(() => setRemote([])); }, []);
  // Server dan unggahan digabung per tanggal; unggahan sendiri menimpa tanggal yang sama.
  const snaps = useMemo(() => {
    if (local === null || remote === null) return null;
    const m = new Map<string, Snapshot>();
    for (const x of remote) m.set(x.date, x);
    for (const x of local) m.set(x.date, x);
    return [...m.values()].sort((a, b) => a.date.localeCompare(b.date));
  }, [local, remote]);
  useEffect(() => { loadSnaps().then((s) => setSnaps(s.sort((a, b) => a.date.localeCompare(b.date)))).catch(() => { setSnaps([]); setNotes(["Penyimpanan browser tidak tersedia; data hilang saat halaman ditutup."]); }); }, []);

  const upload = async (files: FileList) => {
    const out: Snapshot[] = [];
    const log: string[] = [];
    for (const f of [...files]) {
      try {
        if (f.size > 40_000_000) throw new Error("berkas lebih dari 25 MB");
        const table = /\.pdf$/i.test(f.name) ? tableFromPages(await extractPdfPages(new Uint8Array(await f.arrayBuffer()))) : /\.csv$/i.test(f.name) ? readCsv(await f.text()) : await readXlsx(await f.arrayBuffer());
        const s = parseOwnership(table, f.name);
        const five = looksLikeFivePercent(s, f.name);
        if (five.yes) throw new Error(`berkas ini daftar pemegang ≥5% (pemegang terkecil ${five.min.toFixed(2)}%), bukan ≥1%. Unduh yang berjudul “Pemegang Saham di atas 1% (KSEI)”`);
        out.push(s);
        log.push(`${f.name}: ${s.date}, ${s.rows.length} baris pemegang, ${new Set(s.rows.map((r) => r.c)).size} emiten`);
      } catch (e) { log.push(`${f.name}: GAGAL, ${e instanceof Error ? e.message : "tidak terbaca"}`); }
    }
    await saveSnaps(out).catch(() => log.push("Gagal menyimpan ke browser."));
    setSnaps((prev) => [...(prev ?? []).filter((d) => !out.some((n) => n.date === d.date)), ...out].sort((a, b) => a.date.localeCompare(b.date)));
    setNotes(log);
  };

  const cur = snaps?.length ? snaps[snaps.length - 1] : null;
  const fromServer = remote?.length ?? 0;
  const prev = snaps && snaps.length > 1 ? snaps[snaps.length - 2] : null;
  const structs = useMemo(() => (cur ? allStructures(cur) : []), [cur]);
  const byCode = useMemo(() => new Map(structs.map((s) => [s.code, s])), [structs]);
  const invs = useMemo(() => (cur ? investors(cur) : []), [cur]);
  const groups = useMemo(() => (cur ? ownerGroups(cur, Number(minPct)) : []), [cur, minPct]);
  const chg = useMemo(() => (cur && prev ? changes(prev, cur) : []), [cur, prev]);
  const ins = useMemo(() => (cur ? buildInsights(structs, invs, prev ? chg : null) : null), [cur, prev, structs, invs, chg]);
  const sel = byCode.get(code.toUpperCase()) ?? null;
  const pick = (c: string) => { setCode(c); setFocus({ kind: "issuer", key: c }); };
  const openIssuer = (c: string) => { pick(c); setSection("struktur"); };
  const showInvestor = (k: string) => { setFocus({ kind: "holder", key: k }); setSection("jaringan"); };

  const structCols: Column<Structure>[] = [
    { key: "code", label: "Kode", sticky: true, value: (r) => r.code, render: (r) => <b className="pl-1">{r.code}</b> },
    { key: "top1", label: "Terbesar", align: "right", value: (r) => r.top1, render: (r) => <span className="font-mono">{p2(r.top1)}</span> },
    { key: "top3", label: "3 besar", align: "right", hideMobile: true, value: (r) => r.top3, render: (r) => <span className="font-mono">{p2(r.top3)}</span> },
    { key: "rest", label: "Di luar ≥1%", align: "right", value: (r) => r.rest, render: (r) => <span className="font-mono">{p2(r.rest)}</span> },
    { key: "hhi", label: "Konsentrasi", align: "right", hideMobile: true, value: (r) => r.hhi, render: (r) => <span className="font-mono">{n0.format(Math.round(r.hhi))}</span> },
    { key: "for", label: "Asing", align: "right", hideMobile: true, value: (r) => r.foreignPct, render: (r) => <span className="font-mono">{p2(r.foreignPct)}</span> },
    { key: "scrip", label: "Warkat", align: "right", hideMobile: true, value: (r) => r.scripPct, render: (r) => <span className="font-mono">{r.scripPct > 0 ? p2(r.scripPct) : "–"}</span> },
    { key: "tr", label: "Treasuri", align: "right", value: (r) => r.treasury?.pct ?? 0, render: (r) => <span className="font-mono">{r.treasury ? p2(r.treasury.pct) : "–"}</span> },
  ];
  const filteredStructs = structs.filter((s) => !q || s.code.includes(q.toUpperCase()) || s.issuer.toUpperCase().includes(q.toUpperCase()));
  const invCols: Column<InvAgg>[] = [
    { key: "name", label: "Investor", sticky: true, value: (r) => r.name, render: (r) => <span className="block max-w-[16rem] truncate pl-1">{r.name}</span> },
    { key: "type", label: "Jenis", hideMobile: true, value: (r) => r.type, render: (r) => <span className="text-fg-dim">{TYPE_LABEL[r.type]}{r.lf === "A" ? " · asing" : ""}</span> },
    { key: "n", label: "Emiten", align: "right", value: (r) => r.n, render: (r) => <span className="font-mono">{r.n}</span> },
    { key: "codes", label: "Saham (terbesar)", value: (r) => r.items[0]?.pct ?? 0, render: (r) => <span className="font-mono text-[12px] text-fg-dim">{r.items.slice(0, 5).map((i) => `${i.c} ${i.pct.toFixed(1)}%`).join(" · ")}</span> },
  ];
  const chgCols: Column<Change>[] = [
    { key: "code", label: "Kode", sticky: true, value: (r) => r.code, render: (r) => <b className="pl-1">{r.code}</b> },
    { key: "inv", label: "Pemegang", value: (r) => r.inv, render: (r) => <span className="block max-w-[15rem] truncate">{r.inv}</span> },
    { key: "kind", label: "Perubahan", value: (r) => r.kind, render: (r) => <span className={r.kind === "BARU" || r.kind === "NAIK" ? "text-up" : r.kind === "PERSEN" ? "text-fg-dim" : "text-down"}>{r.kind === "KELUAR" ? "Keluar ≥1%" : r.kind === "BARU" ? "Baru ≥1%" : r.kind === "PERSEN" ? "Persen berubah" : r.kind === "NAIK" ? "Tambah" : "Kurang"}</span> },
    { key: "d", label: "Selisih lembar", align: "right", value: (r) => r.dTot, render: (r) => <span className="font-mono">{r.dTot > 0 ? "+" : ""}{n0.format(r.dTot)}</span> },
    { key: "p", label: "Persen", align: "right", value: (r) => r.dPct, render: (r) => <span className="font-mono text-[12px]">{r.prevPct == null ? "–" : r.prevPct.toFixed(2)} → {r.curPct == null ? "–" : r.curPct.toFixed(2)}</span> },
  ];

  const treasuryRows = structs.filter((s) => s.treasury).sort((a, b) => (b.treasury?.pct ?? 0) - (a.treasury?.pct ?? 0));
  const scripRows = structs.filter((s) => s.scripPct > 0).sort((a, b) => b.scripPct - a.scripPct);

  return (
    <div className="flex flex-col gap-3">
      <Panel title="Kepemilikan Saham ≥1% (KSEI)" meta={cur ? `${snaps!.length} laporan · terbaru ${cur.date}` : "belum ada data"}>
        <div className="space-y-3 p-4">
          <details key={cur ? "ada" : "kosong"} open={!cur} className="group rounded-xl">
            <summary className="cursor-pointer select-none text-[12.5px] text-fg-dim hover:text-fg">Cara mendapatkan dan mengunggah laporan</summary>
            <div className="mt-2 space-y-3">
          <p className="text-[12.5px] text-fg-dim">Unggah laporan bulanan “Pemegang Saham di atas 1% (KSEI)” dari IDX apa adanya (PDF; CSV/XLSX hasil olahan juga bisa). Dari sini muncul struktur pemilik, jaringan pemilik, perubahan posisi, treasuri dan porsi warkat. Unggah beberapa bulan untuk melihat perubahan dan riwayat.</p>
          <ol className="space-y-1.5 rounded-xl bg-raised/40 px-3.5 py-3 text-[12px] leading-relaxed text-fg-dim">
            <li><b className="mr-1.5 font-mono text-fg-faint">1</b>Buka <a href={IDX_ANNOUNCE} target="_blank" rel="noreferrer" className="text-tick underline">IDX › Berita › Pengumuman</a> (atau <a href={KSEI_PAGE} target="_blank" rel="noreferrer" className="text-tick underline">Perusahaan Tercatat › Data Kepemilikan Saham</a>).</li>
            <li><b className="mr-1.5 font-mono text-fg-faint">2</b>Cari judul <span className="font-medium text-fg">“Pemegang Saham di atas 1% (KSEI) [Semua Emiten Saham]”</span>. Jangan ambil yang bertuliskan “di atas 5%”; itu daftar lain dan akan ditolak di sini.</li>
            <li><b className="mr-1.5 font-mono text-fg-faint">3</b>Unduh berkasnya (PDF, atau XLSX/CSV) lalu unggah di bawah.</li>
          </ol>
            </div>
          </details>
          <p className="text-[11.5px] text-fg-faint">Unggahan disimpan hanya di browser ini. {fromServer > 0 ? `Server menyediakan ${fromServer} laporan untuk semua pengguna.` : "Server belum menyediakan laporan; pemilik dapat mengirim otomatis lewat scripts/collector/kirim-kepemilikan.mjs."}</p>
          <div className="flex flex-wrap items-center gap-2">
            <label className="cursor-pointer rounded-lg bg-tick px-3.5 py-2 text-[12.5px] font-semibold text-canvas hover:brightness-110">Unggah laporan<input type="file" multiple accept=".pdf,.xlsx,.csv" className="hidden" onChange={(e) => { if (e.target.files?.length) void upload(e.target.files); e.target.value = ""; }} /></label>
            {!!local?.length && <button type="button" className="text-[12px] text-fg-faint hover:text-down" onClick={() => { if (window.confirm("Hapus semua laporan unggahan di browser ini? (Data dari server tetap ada.)")) void clearSnaps().then(() => { setSnaps([]); setNotes([]); }); }}>Hapus semua</button>}
          </div>
          {notes.length > 0 && <ul className="max-h-28 overflow-auto text-[11.5px] text-fg-dim">{notes.map((n, i) => <li key={i} className={n.includes("GAGAL") ? "text-down" : ""}>{n}</li>)}</ul>}
        </div>
      </Panel>

      {snaps === null ? <Panel title="Memuat"><Notice>Membaca data...</Notice></Panel> : !cur ? <Panel title="Belum ada data"><Notice>Unggah satu laporan untuk memulai.</Notice></Panel> : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label="Emiten" value={structs.length} sub={`per ${cur.date}`} />
            <Kpi label="Investor unik" value={invs.length} sub={`${invs.filter((i) => i.n >= 2).length} memegang ≥2 emiten`} />
            <Kpi label="Terdeteksi treasuri" value={treasuryRows.length} sub="nama pemegang = nama emiten" />
            <Kpi label="Ada saham warkat" value={scripRows.length} sub="emiten" />
          </div>
          <TabCards tabs={OWN_TABS} value={section} onChange={setSection} />

          {section === "temuan" && ins && <OwnershipInsights ins={ins} date={cur.date} typeColor={TYPE_CLS} onIssuer={openIssuer} onInvestor={showInvestor} />}

          {section === "struktur" && (
            <>
              <Panel title="Pemilik satu saham" meta="ketik kode">
                <div className="space-y-3 p-4">
                  <HowTo>Ketik kode saham. Batang berwarna menunjukkan siapa memegang berapa persen; bagian kosong di ujung kanan adalah pemegang kecil (&lt;1%) yang tidak dilaporkan. Klik nama pemegang untuk melihat saham lain miliknya.</HowTo>
                  <input aria-label="Kode emiten" list="own-codes" value={code} onChange={(e) => pick(e.target.value.toUpperCase().slice(0, 4))} placeholder="Kode saham, mis. ADRO" className={`${NUM_INPUT} max-w-[14rem] uppercase`} />
                  <datalist id="own-codes">{structs.map((s) => <option key={s.code} value={s.code}>{s.issuer}</option>)}</datalist>
                  {code && !sel && <Notice>Kode tidak ada dalam laporan ini.</Notice>}
                  {sel && (
                    <div className="space-y-3">
                      <p className="text-[13px] font-semibold">{sel.issuer}</p>
                      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                        <Kpi label="Tercatat ≥1%" value={p2(sel.disclosed)} sub="jumlah semua baris" />
                        <Kpi label="Di luar ≥1%" value={p2(sel.rest)} sub="bukan free float resmi" />
                        <Kpi label="Pemegang terbesar" value={p2(sel.top1)} sub={`3 besar ${p2(sel.top3)}`} />
                        <Kpi label="Saham beredar (taksiran)" value={sel.listedEst ? n0.format(sel.listedEst) : "–"} sub="lembar pemegang terbesar ÷ persennya" />
                      </div>
                      <div className="flex h-5 overflow-hidden rounded bg-raised" aria-label="Komposisi pemilik">
                        {sel.holders.map((h) => <span key={h.inv} title={`${h.inv} ${h.pct}%`} style={{ width: `${h.pct}%`, background: TYPE_CLS[h.type] }} className="border-r border-canvas" />)}
                      </div>
                      <TypeLegend items={(Object.keys(sel.byType) as InvType[]).map((t) => ({ label: TYPE_LABEL[t], color: TYPE_CLS[t], pct: sel.byType[t] ?? 0 })).sort((a, b) => b.pct - a.pct)} />
                      <div className="overflow-auto">
                        <table className="w-full min-w-[34rem] text-[12.5px]">
                          <thead className="text-left text-fg-faint"><tr><th className="py-1 pr-2 font-normal">Pemegang</th><th className="pr-2 font-normal">Jenis</th><th className="pr-2 text-right font-normal">Tanpa warkat</th><th className="pr-2 text-right font-normal">Warkat</th><th className="text-right font-normal">%</th></tr></thead>
                          <tbody>{sel.holders.map((h) => (
                            <tr key={h.inv} className="border-t border-line"><td className="py-1 pr-2"><button type="button" className="text-left hover:text-tick" onClick={() => showInvestor(normName(h.inv))}>{h.inv}</button>{h.lf === "A" && <span className="ml-1 text-[11px] text-fg-faint">asing{h.dom ? ` · ${h.dom}` : ""}</span>}</td><td className="pr-2 text-fg-dim">{TYPE_LABEL[h.type]}</td><td className="pr-2 text-right font-mono">{n0.format(h.sl)}</td><td className="pr-2 text-right font-mono">{h.sc ? n0.format(h.sc) : "–"}</td><td className="text-right font-mono">{h.pct.toFixed(2)}</td></tr>
                          ))}</tbody>
                        </table>
                      </div>
                      {sel.treasury && <Notice>Baris “{sel.treasury.inv}” ({p2(sel.treasury.pct)}) bernama sama dengan emitennya, jadi kemungkinan saham treasuri hasil buyback. Ini dugaan dari nama, bukan label resmi.</Notice>}
                      <HistoryChart snaps={snaps} code={sel.code} />
                    </div>
                  )}
                </div>
              </Panel>
              <Panel title="Semua emiten" meta={`${filteredStructs.length} emiten`}>
                <div className="p-3"><input aria-label="Cari emiten" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari kode atau nama" className={`${NUM_INPUT} max-w-[16rem]`} /></div>
                <div className="flex max-h-[30rem] flex-col"><DataTable rows={filteredStructs} columns={structCols} rowKey={(r) => r.code} initialSort={{ key: "top1", dir: -1 }} onSelect={(r) => { pick(r.code); window.scrollTo({ top: 0, behavior: "smooth" }); }} /></div>
              </Panel>
            </>
          )}

          {section === "jaringan" && (
            <Panel title="Peta hubungan pemilik dan emiten" meta={focus ? (focus.kind === "issuer" ? focus.key : focus.key.toLowerCase()) : "pilih emiten atau investor"}>
              <div className="space-y-3 p-4">
                <HowTo>Ketik satu kode saham sebagai pusat peta. Garis menghubungkan saham dengan pemegangnya, lalu pemegang itu dengan saham lain yang ia pegang. Klik sebuah nama untuk memindahkan pusat peta. Berguna untuk melihat apakah beberapa saham dikendalikan pihak yang sama.</HowTo>
                <input aria-label="Kode emiten untuk jaringan" list="own-codes" onChange={(e) => { const v = e.target.value.toUpperCase().slice(0, 4); if (byCode.has(v)) setFocus({ kind: "issuer", key: v }); }} placeholder="Kode saham pusat jaringan" className={`${NUM_INPUT} max-w-[14rem] uppercase`} />
                {focus ? <Graph snap={cur} focus={focus} onPick={setFocus} /> : <Notice>Ketik kode emiten, atau klik nama pemegang di tab Struktur / Investor lintas emiten.</Notice>}
                <p className="text-[11.5px] text-fg-faint">Catatan: pemegang dianggap sama bila namanya sama persis (PT, Tbk, tanda baca diabaikan). Nama berbeda untuk pemilik yang sama tidak otomatis tergabung. Hanya pemegang ≥1% yang tampak.</p>
              </div>
            </Panel>
          )}

          {section === "pemilik" && (
            <Panel title="Investor yang memegang banyak saham" meta={`${invs.filter((i) => i.n >= 2).length} investor`}>
              <div className="p-3"><HowTo>Daftar nama yang muncul sebagai pemegang ≥1% di dua emiten atau lebih. Kolom “Emiten” = jumlah saham yang dipegang. Klik baris untuk melihat petanya. Hati-hati: perusahaan efek dan bank kustodian muncul di mana-mana karena menyimpan saham nasabah, bukan karena mereka pemilik akhirnya.</HowTo></div>
              <div className="flex max-h-[34rem] flex-col"><DataTable rows={invs.filter((i) => i.n >= 2)} columns={invCols} rowKey={(r) => r.key} initialSort={{ key: "n", dir: -1 }} onSelect={(r) => showInvestor(r.key)} /></div>
            </Panel>
          )}

          {section === "perubahan" && (
            <Panel title="Perubahan pemilik antar bulan" meta={prev ? `${prev.date} → ${cur.date}` : "butuh 2 laporan"}>
              {!prev ? <Notice>Unggah laporan bulan sebelumnya untuk membandingkan. Ini perubahan posisi bulanan di batas ≥1%, bukan transaksi harian.</Notice> : (
                <>
                  <div className="p-3 pb-0"><HowTo>Membandingkan dua laporan bulanan. “Baru ≥1%” = pemegang baru muncul. “Keluar ≥1%” = hilang dari daftar (dijual habis atau turun di bawah 1%). “Tambah/Kurang” = jumlah lembar naik/turun. Ini perubahan bulanan, bukan transaksi harian.</HowTo></div>
                  <div className="grid grid-cols-2 gap-3 p-3 lg:grid-cols-4">
                    {(["BARU", "KELUAR", "NAIK", "TURUN"] as const).map((k) => <Kpi key={k} label={k === "BARU" ? "Baru ≥1%" : k === "KELUAR" ? "Keluar ≥1%" : k === "NAIK" ? "Tambah" : "Kurang"} value={chg.filter((c) => c.kind === k).length} sub="posisi" />)}
                  </div>
                  <div className="flex max-h-[32rem] flex-col"><DataTable rows={chg} columns={chgCols} rowKey={(r) => `${r.code}|${r.inv}`} initialSort={{ key: "p", dir: -1 }} onSelect={(r) => { pick(r.code); setSection("struktur"); }} /></div>
                  <p className="p-3 text-[11.5px] text-fg-faint">“Persen berubah” = jumlah lembar tetap, tetapi persennya bergeser karena saham beredar bertambah atau berkurang.</p>
                </>
              )}
            </Panel>
          )}

          {section === "grup" && (
            <Panel title="Kelompok pemilik (perkiraan)" meta={`${groups.length} kelompok`}>
              <div className="space-y-3 p-4">
                <HowTo>Mengelompokkan emiten yang kemungkinan satu induk: punya pemilik besar yang sama, atau pemiliknya sendiri adalah emiten lain. Pilih ambang di bawah; makin tinggi ambang, makin yakin hubungannya. Klik kode untuk melihat petanya.</HowTo>
                <Pills options={[["10", "Pemilik ≥10%"], ["20", "≥20%"], ["30", "≥30%"]]} value={minPct} onChange={setMinPct} />
                <ul className="space-y-2">
                  {groups.slice(0, 40).map((g) => (
                    <li key={g.id} className="rounded-lg border border-line p-3 text-[12.5px]">
                      <p className="text-fg-dim"><b className="text-fg">{g.issuers.length} emiten</b> · pemilik: {g.owners.slice(0, 4).join(", ")}{g.owners.length > 4 ? ` +${g.owners.length - 4}` : ""}{g.chain ? " · berantai" : ""}</p>
                      <p className="mt-1 flex flex-wrap gap-1">{g.issuers.map((c) => <button key={c} type="button" onClick={() => { pick(c); setSection("jaringan"); }} className="rounded border border-line px-1.5 py-0.5 font-mono text-[11.5px] hover:border-tick">{c}</button>)}</p>
                    </li>
                  ))}
                </ul>
                <p className="text-[11.5px] text-fg-faint">Ini dugaan dari data ≥1%, bukan struktur grup resmi.</p>
              </div>
            </Panel>
          )}

          {section === "treasuri" && (
            <div className="space-y-3">
              <HowTo title="Dua istilah">Treasuri = saham yang dibeli kembali oleh perusahaan sendiri (buyback); di laporan terlihat sebagai pemegang yang namanya sama dengan emitennya. Warkat = saham yang masih berbentuk sertifikat kertas, belum dititipkan di KSEI, sehingga lebih sulit diperdagangkan. Klik sebuah baris untuk membuka pemilik lengkap saham itu.</HowTo>
              <div className="grid gap-3 lg:grid-cols-2">
                <Panel title="Saham treasuri (dugaan)" meta={`${treasuryRows.length} emiten`}>
                  <p className="px-4 pt-3 text-[12px] text-fg-dim">Angka = persen dari seluruh saham perusahaan yang dipegang perusahaan itu sendiri.</p>
                  {treasuryRows.length === 0 ? <Notice>Tidak ada pemegang bernama sama dengan emitennya di laporan ini.</Notice> : (
                    <ul className="max-h-[30rem] overflow-auto p-2">
                      {treasuryRows.map((s) => <BarRow key={s.code} code={s.code} name={s.issuer} pct={s.treasury!.pct} max={Math.max(...treasuryRows.map((r) => r.treasury!.pct))} color="#5aa9e6" valueLabel={p2(s.treasury!.pct)} onOpen={() => { setSection("struktur"); pick(s.code); window.scrollTo({ top: 0, behavior: "smooth" }); }} />)}
                    </ul>
                  )}
                  <p className="p-3 pt-0 text-[11.5px] text-fg-faint">Dugaan dari kesamaan nama, bukan label resmi. Treasuri di bawah 1% tidak muncul. Cocokkan dengan keterbukaan buyback di IDX sebelum dipakai.</p>
                </Panel>
                <Panel title="Saham warkat" meta={`${scripRows.length} emiten`}>
                  <p className="px-4 pt-3 text-[12px] text-fg-dim">Angka = persen seluruh saham perusahaan yang berbentuk warkat. Teks kecil = porsinya dari saham milik pemegang ≥1%.</p>
                  {scripRows.length === 0 ? <Notice>Tidak ada saham warkat di laporan ini.</Notice> : (
                    <ul className="max-h-[30rem] overflow-auto p-2">
                      {scripRows.map((s) => <BarRow key={s.code} code={s.code} name={s.issuer} sub={`${p2(s.scripOfDisclosed)} dari saham pemegang ≥1%`} pct={s.scripPct} max={Math.max(...scripRows.map((r) => r.scripPct))} color="#e0a458" valueLabel={p2(s.scripPct)} onOpen={() => { setSection("struktur"); pick(s.code); window.scrollTo({ top: 0, behavior: "smooth" }); }} />)}
                    </ul>
                  )}
                  <p className="p-3 pt-0 text-[11.5px] text-fg-faint">Dihitung hanya dari pemegang ≥1%. Warkat besar berarti sebagian pemilik sulit dilacak dan likuiditas bisa lebih rendah.</p>
                </Panel>
              </div>
            </div>
          )}
        </>
      )}
      <p className="text-[11.5px] text-fg-faint">Sumber: laporan KSEI/IDX yang Anda unggah. Hanya pemegang ≥1% yang dilaporkan; sisanya tidak teridentifikasi. {DISCLAIMER}</p>
    </div>
  );
}
