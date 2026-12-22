import { NextResponse, after } from "next/server";
import { ensureSmartMoney } from "@/server/idxBrokerDaily";
import { loadIdxIngest } from "@/server/idxIngest";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Data broker (total per anggota bursa) dan arus asing IDX. Terisi otomatis oleh cron atau saat halaman dibuka; `data: null` bila belum ada. */
export async function GET() {
  const d = await loadIdxIngest();
  after(() => ensureSmartMoney().then(() => undefined, () => undefined));
  return NextResponse.json({ data: d });
}
