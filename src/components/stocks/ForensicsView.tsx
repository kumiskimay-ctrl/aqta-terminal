"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Notice, Panel } from "@/components/ui";
import { AutoForensicsPanel } from "./AutoForensics";
import { CodePicker, useDetail } from "./useDetail";


/** Forensik otomatis dari data sistem. Tanpa input manual untuk pelanggan; Beneish/Piotroski penuh menunggu data dua tahun otomatis. */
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
    </div>
  );
}
