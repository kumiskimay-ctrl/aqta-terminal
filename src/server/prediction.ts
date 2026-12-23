import { predict, type Prediction } from "@/lib/stocks/prediction";
import { cached } from "./cache";
import { fetchPx } from "./factorData";
import { loadVerdict } from "./verdictData";

/** Prediksi arah satu saham; dihitung sekali dan dipakai semua pengguna (cache 15 menit). */
export function loadPrediction(code: string) {
  return cached(`predict:${code}`, 15 * 60_000, async (): Promise<{ code: string; at: number; p: Prediction } | null> => {
    const v = await loadVerdict(code).then((x) => x.value).catch(() => null);
    const px = await fetchPx(code, v?.sector ?? null).catch(() => null);
    if (!v && !px) return null;
    const i = v?.input;
    const f = v ? { score: v.verdict.avg, coverage: v.verdict.coverage, dims: v.verdict.dims.map((d) => ({ name: d.name, score: d.score })), vol60: i?.vol60 ?? null, price: i?.price ?? null, support: i?.support ?? null, resistance: i?.resistance ?? null, sma200: i?.sma200 ?? null } : null;
    return { code, at: Date.now(), p: predict(px ? { c: px.adj, vol: px.vol } : null, f) };
  });
}
