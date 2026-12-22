"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Kpi, Notice, Panel, useApi } from "@/components/ui";
import { credibility, isDue, METHOD, scoreItem, type Kind, type PromiseItem } from "@/lib/stocks/promises";
import { CodePicker } from "./useDetail";
import { DISCLAIMER, idr } from "./shared";

const KIND_LABEL: Record<Kind, string> = { min: "minimal", max: "maksimal", tepat: "anggaran", milestone: "kejadian" };

const show = (v: number | null, unit: string) => (v == null ? "–" : unit === "Rp" || unit === "US$" ? `${unit}${idr.format(v)}` : `${v.toLocaleString("id-ID")}${unit === "%" ? "%" : unit ? ` ${unit}` : ""}`);
const targetText = (p: { kind: Kind; target: number | null; targetHigh: number | null; unit: string }) =>
  p.kind === "milestone" ? "kejadian" : `${KIND_LABEL[p.kind]} ${show(p.target, p.unit)}${p.targetHigh != null ? ` – ${show(p.targetHigh, p.unit)}` : ""}`;
interface Resp { pending?: boolean; at?: number; docs?: { title: string }[]; withActuals?: boolean; items?: PromiseItem[]; error?: string }

function Row({ p }: { p: PromiseItem }) {
  const sc = scoreItem(p), due = isDue(p.year);
  const status = p.kind === "milestone" ? "kejadian: belum dinilai otomatis" : p.actual == null ? (due ? "realisasi belum terbaca otomatis, tidak masuk skor" : "belum jatuh tempo") : `realisasi ${show(p.actual, p.unit)} · nilai ${sc?.score ?? "–"}/100`;
  return (
    <li className="space-y-1 p-4 text-[12.5px]">
      <div className="flex flex-wrap items-baseline justify-between gap-2"><span><b>{p.metric}</b> {p.year} · {targetText(p)}</span><span className={sc == null ? "text-fg-faint" : sc.score >= 80 ? "text-up" : sc.score >= 50 ? "text-warn" : "text-down"}>{status}</span></div>
      <p className="text-fg-dim">{p.source.title}, {p.source.date}: “{p.source.quote.slice(0, 260)}”</p>
      {p.actualSource && <p className="text-[11.5px] text-fg-faint">{p.actualSource}</p>}
    </li>
  );
}

export function PromiseView() {
  const router = useRouter();
  const code = (useSearchParams().get("kode") ?? "").toUpperCase();
  const api = useApi<Resp>(code.length === 4 ? `/api/stocks/janji?kode=${code}` : "", 10 * 60_000);
  const items = (api.data?.items ?? []).sort((a, b) => b.year - a.year);
  const c = credibility(items);
  const go = (k: string) => router.replace(k ? `/stocks?tab=janji&kode=${k}` : "/stocks?tab=janji", { scroll: false });
  return (
    <div className="flex flex-col gap-3">
      <Panel title="Management Promise Tracker" meta="otomatis dari dokumen resmi IDX">
        <div className="space-y-3 p-4"><CodePicker value={code} onChange={go} /><p className="text-[11.5px] text-fg-faint">Target dibaca otomatis dari paparan publik dan laporan tahunan terbaru, lalu dicocokkan dengan laporan keuangan untuk pendapatan, laba bersih, EBITDA, dan capex. Tidak ada yang perlu diisi.</p></div>
      </Panel>
      {code.length !== 4 ? <Panel title="Pilih emiten"><Notice>Pilih kode saham.</Notice></Panel> : api.error ? <Notice error>Gagal memuat janji manajemen.</Notice> : !api.data ? <Notice>Membaca dokumen resmi...</Notice> : api.data.pending ? <Notice>Dokumen resmi {code} sedang diproses otomatis; hasilnya muncul sendiri setelah pembaruan malam. Anda tidak perlu mengisi apa pun.</Notice> : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label="Management Credibility Score" value={c.score == null ? "–" : `${c.score}/100`} sub={c.score == null ? `butuh ${METHOD.minItems} janji yang sudah dinilai` : `keyakinan ${c.confidence}`} />
            <Kpi label="Target terpenuhi penuh" value={c.hitRate == null ? "–" : `${c.hitRate}%`} sub={`${c.evaluated} dari ${c.total} janji dinilai`} />
            <Kpi label="Jatuh tempo belum terbaca" value={c.unreported} sub="tidak masuk skor" />
            <Kpi label="Dokumen terbaca" value={api.data.docs?.length ?? 0} sub={api.data.withActuals ? "dengan laporan keuangan" : "laporan keuangan belum tersedia"} />
          </div>
          <Panel title="Janji manajemen" meta={`${items.length} janji dari ${(api.data.docs ?? []).map((d) => d.title).join("; ") || "dokumen"}`}>
            {items.length === 0 ? <Notice>Tidak ada target berangka yang bisa dipastikan dari dokumen yang terbaca. Itu bukan berarti manajemen tidak berjanji.</Notice> : <ul className="divide-y divide-line/70">{items.slice(0, 40).map((p) => <Row key={p.id} p={p} />)}</ul>}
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
