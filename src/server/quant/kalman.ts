/**
 * Filter Kalman tren lokal linear pada log-harga: keadaan [level, slope]. Derau observasi mengikuti varians return harian (EWMA, sudah causal),
 * derau kemiringan = kappa × varians itu. Semua parameter TETAP (tidak dipasang dari data), jadi tidak ada kebocoran. Keluaran dipakai sebagai
 * faktor tren: slope ÷ galat-bakunya (z), yang hanya memakai data sampai t.
 */
export interface KalmanTrend { level: number[]; slope: number[]; slopeSd: number[]; z: number[] }

export function kalmanTrend(logPrice: number[], dailyVol: number[], kappa = 2e-3): KalmanTrend {
  const T = logPrice.length;
  const level = new Array(T).fill(NaN), slope = new Array(T).fill(NaN), slopeSd = new Array(T).fill(NaN), z = new Array(T).fill(NaN);
  let x0 = logPrice[0], x1 = 0;
  let P = [[1, 0], [0, 1e-4]];
  for (let t = 0; t < T; t++) {
    const v = Number.isFinite(dailyVol[t]) && dailyVol[t] > 0 ? dailyVol[t] ** 2 : NaN;
    if (!Number.isFinite(logPrice[t]) || !Number.isFinite(v)) continue;
    // prediksi
    const px0 = x0 + x1, px1 = x1;
    const p00 = P[0][0] + P[0][1] + P[1][0] + P[1][1], p01 = P[0][1] + P[1][1], p10 = P[1][0] + P[1][1], p11 = P[1][1] + kappa * v;
    // pembaruan (observasi level)
    const S = p00 + v, K0 = p00 / S, K1 = p10 / S, innov = logPrice[t] - px0;
    x0 = px0 + K0 * innov; x1 = px1 + K1 * innov;
    P = [[(1 - K0) * p00, (1 - K0) * p01], [p10 - K1 * p00, p11 - K1 * p01]];
    level[t] = x0; slope[t] = x1; slopeSd[t] = Math.sqrt(Math.max(P[1][1], 1e-18));
    z[t] = x1 / slopeSd[t];
  }
  return { level, slope, slopeSd, z };
}
