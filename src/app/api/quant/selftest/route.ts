import { runSelfTests } from "@/server/quant/selftest";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Uji mandiri matematika & mesin backtest (data simulasi berjawaban diketahui; bukan data pasar). */
export async function GET() {
  const t = Date.now();
  const tests = runSelfTests();
  return Response.json({ at: Date.now(), ms: Date.now() - t, passed: tests.filter((x) => x.pass).length, total: tests.length, tests });
}
