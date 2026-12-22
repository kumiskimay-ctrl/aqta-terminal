"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Notice, Panel } from "@/components/ui";
import { AutoValuationPanel } from "./AutoValuation";
import { CodePicker, useDetail } from "./useDetail";

export function ValuationView() {
  const params = useSearchParams();
  const router = useRouter();
  const code = (params.get("kode") ?? "").toUpperCase();
  const { data: d, error, loading } = useDetail(code);
  return (
    <div className="flex flex-col gap-3">
      <Panel title="Valuasi otomatis" meta="pilih kode saham; semua angka diisi sistem">
        <div className="p-4"><CodePicker value={code} onChange={(c) => router.replace(c ? `/stocks?tab=valuasi&kode=${c}` : "/stocks?tab=valuasi", { scroll: false })} /></div>
      </Panel>
      {loading && <Panel title="Memuat"><Notice>Mengambil data {code}...</Notice></Panel>}
      {error && <Panel title="Tidak tersedia"><Notice error>{error}</Notice></Panel>}
      {d && <AutoValuationPanel d={d} />}
    </div>
  );
}
