"use client";

import { Check, Minus, TriangleAlert } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import type { PlanData } from "@/app/api/plan/route";
import { Notice, Panel, useApi } from "@/components/ui";
import type { Verdict } from "@/lib/stocks/verdict";
import type { EyeOut } from "@/lib/stocks/eagleEye";

type Dir = 1 | -1 | 0 | null;
const POS_SIG = ["beli", "beli-kecil"], NEG_SIG = ["jual", "hindari"];

const dirOf = {
  stance: (s: string | undefined): Dir => (s === "Condong positif" ? 1 : s === "Condong negatif" ? -1 : s === "Netral" ? 0 : null),
  signal: (s: string | undefined): Dir => (!s ? null : POS_SIG.includes(s) ? 1 : NEG_SIG.includes(s) ? -1 : 0),
  eagle: (s: string | undefined): Dir => (s === "Konfluensi positif" ? 1 : s === "Konfluensi negatif" ? -1 : s === "Campuran" ? 0 : null),
};
const TXT: Record<string, string> = { "1": "Condong positif", "-1": "Condong negatif", "0": "Netral atau campuran" };

/** Satu saham, tiga alat: apakah Penilaian, rencana trading, dan Eagle Eye searah? Hanya menyandingkan hasil alat yang sudah ada. */
export function AgreementView() {
  const params = useSearchParams();
  const router = useRouter();
  const k0 = (params.get("kode") ?? "").toUpperCase().slice(0, 4);
  const [text, setText] = useState(/^[A-Z]{4}$/.test(k0) ? k0 : "BBCA");
  const code = /^[A-Z]{4}$/.test(k0) ? k0 : "BBCA";
  const ver = useApi<{ verdict: Verdict }>(`/api/stocks/verdict?code=${code}`, 300_000);
  const plan = useApi<PlanData>(`/api/plan?m=stock&s=${code}`, 300_000);
  const eagle = useApi<EyeOut>("/api/stocks/eagle", 600_000);

  const eRow = eagle.data ? [...eagle.data.positive, ...eagle.data.negative].find((r) => r.code === code) : undefined;
  const rows: { name: string; horizon: string; label: string | null; dir: Dir; note: string }[] = [
    { name: "Penilaian", horizon: "Jangka panjang", label: ver.data?.verdict.stance ?? null, dir: dirOf.stance(ver.data?.verdict.stance), note: "Kualitas bisnis, valuasi, dan risiko" },
    { name: "Rencana trading", horizon: "Hari sampai minggu", label: plan.data?.plan.signal.label ?? null, dir: dirOf.signal(plan.data?.plan.signal.id), note: plan.data?.plan.signal.why ?? "Harga, arus pelaku, dan fundamental" },
    { name: "Eagle Eye", horizon: "Gabungan banyak alat", label: eRow?.label ?? (eagle.data ? "Tidak di daftar teratas" : null), dir: dirOf.eagle(eRow?.label), note: eRow ? `${eRow.pos} sinyal positif, ${eRow.neg} negatif` : "Hanya saham dengan konfluensi kuat yang tercantum" },
  ];
  const known = rows.filter((r) => r.dir !== null);
  const dirs = new Set(known.map((r) => r.dir));
  const clash = dirs.has(1) && dirs.has(-1);
  const same = known.length >= 2 && dirs.size === 1;
  const loading = !ver.data && !plan.data && !ver.error && !plan.error;

  return (
    <div className="flex flex-col gap-3">
      <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (/^[A-Z]{4}$/.test(text)) router.replace(`/stocks?tab=selaras&kode=${text}`, { scroll: false }); }}>
        <input className="input w-28" value={text} placeholder="Kode saham" onChange={(e) => setText(e.target.value.toUpperCase().slice(0, 4))} aria-label="Kode saham" />
        <button className="btn btn-primary" type="submit">Cek</button>
        {["BBCA", "BBRI", "TLKM", "ASII", "GOTO"].map((c) => <button key={c} type="button" className="chip cursor-pointer" onClick={() => { setText(c); router.replace(`/stocks?tab=selaras&kode=${c}`, { scroll: false }); }}>{c}</button>)}
      </form>

      {loading && <Notice>Memeriksa {code}...</Notice>}
      {!loading && (
        <div className={`rounded-2xl border p-4 ${same ? "border-up/40 bg-up/5" : clash ? "border-warn/40 bg-warn/5" : "border-line bg-surface/60"}`}>
          <p className="flex items-center gap-2 text-[15px] font-bold">
            {same ? <Check className="h-5 w-5 text-up" aria-hidden /> : clash ? <TriangleAlert className="h-5 w-5 text-warn" aria-hidden /> : <Minus className="h-5 w-5 text-fg-dim" aria-hidden />}
            {same ? `${code}: alat-alat searah (${TXT[String([...dirs][0])].toLowerCase()})` : clash ? `${code}: alat-alat berbeda arah` : `${code}: belum cukup alat untuk dibandingkan`}
          </p>
          <p className="mt-1 text-[13px] leading-relaxed text-fg-dim">
            {same ? "Beberapa cara menilai menunjuk ke arah yang sama, sehingga kesimpulan lebih kokoh. Tetap periksa risiko dan batas rugi."
              : clash ? "Perbedaan ini biasanya karena jangka waktunya tidak sama, bukan karena ada yang salah. Kalau berlawanan, kurangi ukuran posisi dan sesuaikan dengan jangka waktu Anda."
              : "Sebagian alat belum punya hasil untuk saham ini."}
          </p>
        </div>
      )}

      <Panel title={`Perbandingan untuk ${code}`} meta="tiga alat, satu saham">
        <ul className="divide-y divide-line/60">
          {rows.map((r) => (
            <li key={r.name} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
              <div className="min-w-[9rem]"><p className="text-[14px] font-bold">{r.name}</p><p className="text-[11.5px] text-fg-faint">{r.horizon}</p></div>
              <span className={`rounded-full px-3 py-1 text-[12.5px] font-semibold ${r.dir === 1 ? "bg-up/15 text-up" : r.dir === -1 ? "bg-down/15 text-down" : r.dir === 0 ? "bg-warn/15 text-warn" : "bg-raised text-fg-dim"}`}>{r.label ?? (ver.error || plan.error ? "Belum tersedia" : "Memuat...")}</span>
              <p className="basis-full text-[12.5px] leading-snug text-fg-dim sm:basis-auto sm:flex-1">{r.note}</p>
            </li>
          ))}
        </ul>
      </Panel>
      <div className="flex flex-wrap gap-2">
        <button className="btn" onClick={() => router.push(`/stocks?tab=saham&kode=${code}`)}>Buka analisis lengkap {code}</button>
        <button className="btn" onClick={() => router.push(`/stocks?tab=eagle`)}>Eagle Eye</button>
      </div>
      <p className="text-[12px] text-fg-faint">Alat ini hanya menyandingkan hasil alat lain, bukan menghitung ulang dan bukan saran investasi.</p>
    </div>
  );
}
