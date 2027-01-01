/** Kunci uang asli. Semua syarat harus terpenuhi; tidak ada tombol untuk melewatinya. */
export interface GateInput {
  mode: string | undefined; confirm: string | undefined; hasKeys: boolean; keyNoWithdraw: string | undefined;
  canTrade: boolean;
  paperDays: number; paperTrades: number; paperReturn: number; paperKilled: boolean;
  backtestRecent: number | null;
}
export const NEED = { days: 90, trades: 30 };
export const CONFIRM = "SAYA-MENGERTI-RISIKONYA";

export function liveGate(g: GateInput): { open: boolean; checks: { label: string; ok: boolean }[] } {
  const checks = [
    { label: "Mode LIVE diminta di server", ok: g.mode === "live" && g.confirm === CONFIRM },
    { label: "API key bursa terpasang di server", ok: g.hasKeys },
    { label: "Pemilik menyatakan kunci tanpa izin tarik dana", ok: g.keyNoWithdraw === "1" },
    { label: "Akun bursa boleh trading", ok: g.canTrade },
    { label: `Latihan minimal ${NEED.days} hari`, ok: g.paperDays >= NEED.days },
    { label: `Minimal ${NEED.trades} transaksi latihan`, ok: g.paperTrades >= NEED.trades },
    { label: "Latihan untung setelah biaya", ok: g.paperReturn > 0 && !g.paperKilled },
    { label: "Uji data lama positif 2 tahun terakhir", ok: (g.backtestRecent ?? 0) > 0 },
  ];
  return { open: checks.every((c) => c.ok), checks };
}
