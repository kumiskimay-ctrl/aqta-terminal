/** Kunci uang asli. Semua syarat harus terpenuhi; tidak ada tombol untuk melewatinya. */
import type { EngineVerdict } from "./research";

export interface GateInput {
  mode: string | undefined; confirm: string | undefined; hasKeys: boolean; keyNoWithdraw: string | undefined; opsTested: string | undefined;
  canTrade: boolean; universe: string;
  paperDays: number; paperTrades: number; paperReturn: number; paperKilled: boolean;
  /** penurunan terdalam latihan, batasnya, dan porsi waktu bot tidak berjalan */
  paperMaxDd: number; maxDrawdown: number; paperDowntime: number;
  /** hasil riset untuk kecepatan yang dipakai, null bila belum ada atau sudah basi */
  research: EngineVerdict | null;
}
export const NEED = { days: 90, trades: 30, downtime: 0.05 };
export const CONFIRM = "SAYA-MENGERTI-RISIKONYA";

/** Batas bawah hasil latihan yang masih sejalan dengan uji data lama (kira-kira 2 simpangan baku di bawah rata-rata). */
export const expectedLow = (r: { mean: number; sd: number }, days: number) => r.mean * days - 2 * r.sd * Math.sqrt(days);

export function liveGate(g: GateInput): { open: boolean; checks: { label: string; ok: boolean }[] } {
  const research = g.research?.checks.map(({ label, ok }) => ({ label, ok })) ?? [{ label: "Uji data lama lengkap sudah selesai (paling lama 45 hari lalu)", ok: false }];
  const checks = [
    { label: "Pemilik mengizinkan mode LIVE di server", ok: g.mode === "live" && g.confirm === CONFIRM },
    { label: "API key bursa terpasang di server", ok: g.hasKeys },
    { label: "Pemilik menyatakan kunci tanpa izin tarik dana", ok: g.keyNoWithdraw === "1" },
    { label: "Akun bursa boleh trading", ok: g.canTrade },
    { label: "Pemilik sudah menguji tombol darurat dan menyalakan ulang bot", ok: g.opsTested === "1" },
    { label: "Hanya BTC dan ETH (koin lain belum teruji)", ok: g.universe === "majors" },
    ...research,
    { label: `Latihan tanpa putus minimal ${NEED.days} hari`, ok: g.paperDays >= NEED.days && g.paperDowntime <= NEED.downtime },
    { label: `Minimal ${NEED.trades} transaksi latihan selesai`, ok: g.paperTrades >= NEED.trades },
    { label: "Latihan untung setelah biaya", ok: g.paperReturn > 0 && !g.paperKilled },
    { label: "Penurunan latihan masih dalam batas", ok: g.paperDays >= NEED.days && g.paperMaxDd <= g.maxDrawdown },
    { label: "Latihan sejalan dengan uji data lama", ok: !!g.research && g.paperDays >= NEED.days && g.paperReturn >= expectedLow(g.research, g.paperDays) },
  ];
  return { open: checks.every((c) => c.ok), checks };
}
