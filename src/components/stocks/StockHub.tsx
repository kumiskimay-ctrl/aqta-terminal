"use client";

import { Suspense, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { median } from "@/lib/stocks/market";
import { Notice, useApi } from "@/components/ui";
import type { PlanData } from "@/app/api/plan/route";
import type { Verdict } from "@/lib/stocks/verdict";
import { PlanCard } from "@/components/plan/PlanCard";
import { BarangView } from "./BarangView";
import { ChartView } from "./ChartView";
import { DetailView } from "./DetailView";
import { DossierView } from "./DossierView";
import { EventView } from "./EventView";
import { ForensicsView } from "./ForensicsView";
import { GroupView } from "./GroupView";
import { NarrativeView } from "./NarrativeView";
import { PromiseView } from "./PromiseView";
import { StatementsView } from "./StatementsView";
import { StockSearch } from "./StockSearch";
import { ValuationView } from "./ValuationView";
import { VerdictView } from "./VerdictView";
import { rp, sign, toneCls, useIdx } from "./shared";

/** Semua analisis satu saham di satu tempat; tiap bagian memakai alat yang sama dengan tab-tab lain. */
const GROUPS: { title: string; items: [string, string][] }[] = [
  { title: "Gambaran", items: [["nilai", "Penilaian"], ["detail", "Detail dan quant"], ["grafik", "Grafik"]] },
  { title: "Keuangan", items: [["lapkeu", "Laporan keuangan"], ["valuasi", "Valuasi"], ["forensik", "Forensik"]] },
  { title: "Pelaku dan arus", items: [["barang", "Akumulasi atau distribusi"], ["dossier", "Dossier pemilik"], ["grup", "Peta grup"]] },
  { title: "Peristiwa dan narasi", items: [["event", "Studi peristiwa"], ["janji", "Janji manajemen"], ["narasi", "Narasi vs realitas"]] },
];
const ALL = GROUPS.flatMap((g) => g.items);

function Body({ v }: { v: string }) {
  switch (v) {
    case "nilai": return <VerdictView />;
    case "detail": return <DetailView />;
    case "grafik": return <ChartView />;
    case "lapkeu": return <StatementsView />;
    case "valuasi": return <ValuationView />;
    case "forensik": return <ForensicsView />;
    case "barang": return <BarangView />;
    case "dossier": return <DossierView />;
    case "grup": return <GroupView />;
    case "event": return <EventView />;
    case "janji": return <PromiseView />;
    case "narasi": return <NarrativeView />;
    default: return null;
  }
}

function Inner() {
  const params = useSearchParams();
  const router = useRouter();
  const { data } = useIdx();
  const code = (params.get("kode") ?? "").toUpperCase().slice(0, 4);
  const v = ALL.some(([id]) => id === params.get("v")) ? (params.get("v") as string) : "nilai";
  const row = data?.rows.find((r) => r.code === code) ?? null;
  const sektor = params.get("sektor") ?? row?.sector ?? "";
  const okCode = /^[A-Z]{4}$/.test(code);
  const { data: planD } = useApi<PlanData>(okCode ? `/api/plan?m=stock&s=${code}` : null, 300_000);
  const { data: verD } = useApi<{ verdict: Verdict }>(okCode ? `/api/stocks/verdict?code=${code}` : null, 300_000);
  const planSig = planD?.plan.signal.id ?? null;
  const stance = verD?.verdict.stance ?? null;
  const clash = planSig && stance && ((["beli", "beli-kecil"].includes(planSig) && stance === "Condong negatif") || (["hindari", "jual"].includes(planSig) && stance === "Condong positif"));
  const peers = useMemo(() => (data && sektor ? data.rows.filter((r) => r.sector === sektor) : []), [data, sektor]);
  const rank = useMemo(() => {
    if (!row || row.m1 == null) return null;
    const list = peers.filter((p) => p.m1 != null).sort((a, b) => b.m1! - a.m1!);
    const i = list.findIndex((p) => p.code === code);
    return i < 0 ? null : { i: i + 1, n: list.length };
  }, [peers, row, code]);
  const med = useMemo(() => ({ pe: median(peers.map((p) => p.pe).filter((x): x is number => x != null && x > 0)), pb: median(peers.map((p) => p.pb).filter((x): x is number => x != null && x > 0)), m1: median(peers.map((p) => p.m1).filter((x): x is number => x != null)) }), [peers]);
  const near = useMemo(() => [...peers].filter((p) => p.mcap != null).sort((a, b) => b.mcap! - a.mcap!).slice(0, 10), [peers]);
  const go = (patch: Record<string, string>) => {
    const u = new URLSearchParams({ tab: "saham", kode: code, v, ...(sektor ? { sektor } : {}), ...patch });
    router.replace(`/stocks?${u}`, { scroll: false });
  };
  // Saham baru: sektor lama tidak ikut terbawa.
  const open = (kode: string) => router.replace(`/stocks?${new URLSearchParams({ tab: "saham", kode, v })}`, { scroll: false });
  if (!/^[A-Z]{4}$/.test(code)) return (
    <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface/60 p-4">
      <h2 className="text-[16px] font-semibold">Pilih saham</h2>
      <StockSearch onPick={open} />
    </div>
  );
  const vs = (a: number | null, b: number | null) => (a == null || b == null ? null : a - b);
  const rel = vs(row?.m1 ?? null, med.m1);
  return (
    <div className="flex flex-col gap-3">
      <nav className="flex flex-wrap items-center gap-1.5 text-[12.5px] text-fg-dim" aria-label="Jalur">
        <button className="hover:text-fg" onClick={() => router.push("/stocks?tab=sektor")}>Sektor</button><span>›</span>
        {sektor ? <button className="hover:text-fg" onClick={() => router.push(`/stocks?tab=sektor&sektor=${encodeURIComponent(sektor)}`)}>{sektor}</button> : <span>–</span>}<span>›</span>
        <span className="font-semibold text-fg">{code}</span>
      </nav>

      <StockSearch onPick={open} />

      <div className="rounded-2xl border border-line bg-gradient-to-br from-surface via-surface to-tick/10 p-4">
        <div className="flex flex-wrap items-baseline gap-3"><h2 className="text-[22px] font-semibold">{code}</h2><span className="text-[13px] text-fg-dim">{row?.name ?? ""}</span>{sektor && <span className="chip">{sektor}</span>}</div>
        {row ? (
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {([
              ["Harga", row.price == null ? "–" : `Rp${row.price.toLocaleString("id-ID")}`, "", sign(row.ch, 2), toneCls(row.ch)],
              ["Market cap", rp(row.mcap), "", "", ""],
              ["1 bulan", sign(row.m1), toneCls(row.m1), rel == null ? "" : `${rel >= 0 ? "unggul" : "tertinggal"} ${Math.abs(rel).toFixed(1)} poin dari median sektor`, rel == null ? "" : rel >= 0 ? "text-up" : "text-down"],
              ["YTD", sign(row.ytd), toneCls(row.ytd), "", ""],
              ["PER", row.pe == null ? "–" : `${row.pe.toFixed(1)}×`, "", med.pe == null ? "" : `median sektor ${med.pe.toFixed(1)}×`, "text-fg-faint"],
              ["PBV", row.pb == null ? "–" : `${row.pb.toFixed(2)}×`, "", med.pb == null ? "" : `median sektor ${med.pb.toFixed(2)}×`, "text-fg-faint"],
            ] as [string, string, string, string, string][]).map(([k, val, c, sub, sc]) => (
              <div key={k} className="rounded-xl bg-canvas/50 px-3 py-2"><div className="text-[11.5px] text-fg-dim">{k}</div><div className={`font-mono text-[16px] font-semibold ${c}`}>{val}</div>{sub && <div className={`text-[11px] ${sc}`}>{sub}</div>}</div>
            ))}
          </div>
        ) : <p className="mt-2 text-[12.5px] text-fg-faint">Data harga {code} belum ada di screener; analisis di bawah tetap berjalan bila datanya tersedia.</p>}
        {rank && <p className="mt-2 text-[12.5px] text-fg-dim">Peringkat <b className="text-fg">{rank.i} dari {rank.n}</b> saham di sektor ini menurut kenaikan 1 bulan.</p>}
        {near.length > 1 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5"><span className="text-[11.5px] text-fg-faint">Saham sektor sama:</span>{near.map((p) => <button key={p.code} onClick={() => go({ kode: p.code })} className={`chip cursor-pointer ${p.code === code ? "!bg-tick/15 !text-tick" : ""}`}>{p.code}</button>)}</div>
        )}
      </div>

      {clash && (
        <Notice>
          Dua penilaian berbeda arah dan itu wajar: rencana trading di bawah membaca harga, arus pelaku, dan fundamental untuk jangka beberapa hari sampai minggu, sedangkan Penilaian ({stance?.toLowerCase()}) merangkum kualitas bisnis, valuasi, dan risiko untuk jangka lebih panjang. Bila berbeda, kurangi ukuran posisi dan sesuaikan dengan jangka waktu Anda.
        </Notice>
      )}
      <PlanCard key={code} market="stock" symbol={code} />

      <div className="flex flex-col gap-2 rounded-2xl border border-line bg-surface/60 p-3">
        {GROUPS.map((g) => (
          <div key={g.title} className="flex flex-wrap items-center gap-1.5"><span className="w-36 shrink-0 text-[11.5px] text-fg-faint">{g.title}</span>{g.items.map(([id, label]) => <button key={id} onClick={() => go({ v: id })} className={`rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition ${v === id ? "bg-tick/15 text-tick" : "bg-raised text-fg-dim hover:text-fg"}`}>{label}</button>)}</div>
        ))}
        <div className="flex flex-wrap items-center gap-1.5"><span className="w-36 shrink-0 text-[11.5px] text-fg-faint">Alat lain</span>
          <button className="btn" onClick={() => router.push(`/stocks?tab=eagle&kode=${code}`)}>Eagle Eye</button>
          <button className="btn" onClick={() => router.push(`/stocks?tab=insider`)}>Insider flow</button>
          <button className="btn" onClick={() => router.push(`/stocks?tab=intel`)}>Intel lanjutan</button>
          <button className="btn" onClick={() => router.push(`/stocks?tab=broker&v=inventory&kode=${code}`)}>Inventory asing</button>
        </div>
      </div>

      <div key={`${code}-${v}`}><Body v={v} /></div>
    </div>
  );
}

export function StockHub() {
  return <Suspense fallback={<Notice>Memuat...</Notice>}><Inner /></Suspense>;
}
