import { NextResponse } from "next/server";
import { ensureFlow, listFlowDates, loadFlowDays, missingDates, readStatus, TARGET_DAYS } from "@/server/flowDaily";

/**
 * Riwayat Ringkasan Saham IDX untuk halaman Arus Asing. Bila data kosong atau tertinggal, mengisi sendiri (±45 detik)
 * sehingga halaman tidak bergantung pada unggahan manual atau menunggu cron.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  const { missing } = await missingDates();
  let status = await readStatus();
  const calm = !!status && status.ok && !status.building && Date.now() - status.at < 120_000;
  if (missing.length > 0 && !calm) status = await ensureFlow({ deadline: Date.now() + 45_000 });
  const days = await loadFlowDays(TARGET_DAYS);
  const dates = await listFlowDates();
  return NextResponse.json({ days, have: dates.length, target: TARGET_DAYS, building: !!status?.building, status });
}
