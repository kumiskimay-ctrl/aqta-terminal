/**
 * Mesin intelijen lintas pasar (deterministik, tanpa AI, tanpa angka karangan).
 * Menyatukan kondisi makro global, kripto, dan saham Indonesia menjadi: rezim, konfluensi, divergensi, korelasi lintas pasar
 * yang diuji signifikansinya, dan kualitas data. Setiap temuan membawa bukti, keyakinan, risiko, kerangka waktu,
 * skenario alternatif, dan syarat batal. Semua adalah ATURAN TRANSPARAN yang belum di-backtest; itu dinyatakan di keluaran.
 */

export interface SeriesIn { t: number[]; close: number[] } // t: detik epoch
export type Kind = "aktual" | "hitungan";
export interface Evidence { text: string; value: string; source: string; asOf: number | null; kind: Kind }
export type Tone = "positif" | "negatif" | "netral";
export type Market = "Global" | "Kripto" | "Saham ID";

export interface Trend {
  last: number; asOf: number; n: number;
  sma50: number | null; sma200: number | null;
  ret1m: number | null; ret3m: number | null;
  /** jarak dari puncak 252 hari terakhir (≤0) */
  fromHigh: number | null;
  volAnn: number | null;
  /** persentil harga terakhir di rentang 252 hari (0–1) */
  pctile: number | null;
  state: "naik" | "turun" | "sideways";
}

const ok = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const mean = (a: number[]) => a.reduce((p, q) => p + q, 0) / a.length;
const sd = (a: number[]) => { const m = mean(a); return Math.sqrt(a.reduce((p, q) => p + (q - m) ** 2, 0) / (a.length - 1)); };
const smaN = (c: number[], n: number) => (c.length >= n ? mean(c.slice(-n)) : null);

export function trendOf(s: SeriesIn): Trend | null {
  const c = s.close;
  if (c.length < 60) return null;
  const last = c[c.length - 1];
  const sma50 = smaN(c, 50), sma200 = smaN(c, 200);
  const back = (k: number) => (c.length > k ? last / c[c.length - 1 - k] - 1 : null);
  const win = c.slice(-252);
  const hi = Math.max(...win), lo = Math.min(...win);
  const rets: number[] = [];
  for (let i = Math.max(1, c.length - 20); i < c.length; i++) rets.push(Math.log(c[i] / c[i - 1]));
  let state: Trend["state"] = "sideways";
  if (sma50 != null && last > sma50 && (sma200 == null || sma50 > sma200)) state = "naik";
  else if (sma50 != null && last < sma50 && (sma200 == null || sma50 < sma200)) state = "turun";
  return {
    last, asOf: s.t[s.t.length - 1], n: c.length, sma50, sma200,
    ret1m: back(21), ret3m: back(63), fromHigh: last / hi - 1,
    volAnn: rets.length > 5 ? sd(rets) * Math.sqrt(252) : null,
    pctile: hi > lo ? (last - lo) / (hi - lo) : null,
    state,
  };
}

const dayKey = (t: number) => new Date(t * 1000).toISOString().slice(0, 10);
/** log-return harian dipetakan per tanggal UTC; return dihitung antar observasi berurutan milik seri itu sendiri. */
export function returnsByDate(s: SeriesIn): Map<string, number> {
  const m = new Map<string, number>();
  for (let i = 1; i < s.close.length; i++) if (s.close[i] > 0 && s.close[i - 1] > 0) m.set(dayKey(s.t[i]), Math.log(s.close[i] / s.close[i - 1]));
  return m;
}
export interface Corr { r: number; n: number; sig: boolean; crit: number }
export function pearson(x: number[], y: number[]): number | null {
  if (x.length < 3 || x.length !== y.length) return null;
  const mx = mean(x), my = mean(y);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < x.length; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : null;
}
/** Korelasi return pada tanggal yang sama-sama ada (`lag` hari: y digeser maju). Signifikan bila |r| > 1,96/√n (≈95%). */
export function corrAligned(a: Map<string, number>, b: Map<string, number>, last: number, lag = 0): Corr | null {
  const dates = [...a.keys()].filter((d) => b.has(shift(d, lag))).sort().slice(-last);
  if (dates.length < 20) return null;
  const r = pearson(dates.map((d) => a.get(d)!), dates.map((d) => b.get(shift(d, lag))!));
  if (r == null) return null;
  const crit = 1.96 / Math.sqrt(dates.length);
  return { r, n: dates.length, sig: Math.abs(r) > crit, crit };
}
function shift(d: string, days: number): string { return days === 0 ? d : new Date(Date.parse(d) + days * 86400_000).toISOString().slice(0, 10); }

export interface IntelInput {
  now: number;
  series: Partial<Record<"btc" | "ihsg" | "spx" | "dxy" | "gold" | "vix" | "us10y" | "usdidr", SeriesIn>>;
  crypto: { rows: { ch24h: number | null; ch7d: number | null; ch30d: number | null; volume: number | null; rank: number | null; symbol: string }[]; at: number } | null;
  fng: { value: number; label: string } | null;
  /** median funding 8 jam (desimal) dari koin dengan open interest terbesar, plus jumlah koin dan waktu data */
  derivs?: { fundingMedian: number; coins: number; at: number } | null;
  idx: { rows: { ch: number | null; value: number | null; sector: string | null }[]; at: number; sectors: { sector: string; phase: string; rs: number | null; m1: number | null }[] } | null;
}

export interface Insight {
  id: string;
  title: string;
  markets: Market[];
  tone: Tone;
  summary: string;
  evidence: Evidence[];
  confidence: number; // 0–100
  confidenceWhy: string;
  risks: string[];
  timeframe: string;
  alternative: string;
  invalidation: string[];
}
export interface Component { market: Market; name: string; score: number; text: string; src: string; asOf: number | null; kind: Kind }
export interface Regime { market: Market; label: "Risk-on" | "Risk-off" | "Campuran" | "Data kurang"; score: number | null; n: number; components: Component[] }
export interface CorrRow { pair: string; r30: Corr | null; r90: Corr | null; r180: Corr | null; lead: { lag: number; c: Corr } | null; note: string }
export interface SourceQ { name: string; asOf: number | null; ageHours: number | null; status: "segar" | "usang" | "tidak ada"; note: string }
export interface IntelOut {
  at: number;
  regimes: Regime[];
  overall: { label: string; align: number; against: number; note: string };
  insights: Insight[];
  anomalies: string[];
  correlations: CorrRow[];
  quality: SourceQ[];
  limits: string[];
}

const pct = (x: number | null, d = 1) => (x == null ? "–" : `${(x * 100).toFixed(d)}%`);
const sg = (x: number | null, d = 1) => (x == null ? "–" : `${x >= 0 ? "+" : ""}${(x * 100).toFixed(d)}%`);
const clamp = (x: number, a = -1, b = 1) => Math.min(b, Math.max(a, x));

function trendScore(t: Trend): number {
  let s = t.state === "naik" ? 0.6 : t.state === "turun" ? -0.6 : 0;
  if (t.ret1m != null) s += clamp(t.ret1m / 0.1, -1, 1) * 0.4;
  return clamp(s);
}

export function buildIntel(i: IntelInput): IntelOut {
  const tr = Object.fromEntries(Object.entries(i.series).map(([k, v]) => [k, v ? trendOf(v) : null])) as Record<string, Trend | null>;
  const comps: Component[] = [];
  const add = (c: Component | null) => { if (c) comps.push(c); };
  const T = (market: Market, name: string, t: Trend | null, sign: 1 | -1, src: string, why: string): Component | null =>
    t ? { market, name, score: sign * trendScore(t), text: `${name} ${t.state}, 1 bln ${sg(t.ret1m)}, ${t.fromHigh != null ? `${pct(t.fromHigh)} dari puncak 1 th` : ""}${why ? `; ${why}` : ""}`, src, asOf: t.asOf * 1000, kind: "hitungan" } : null;

  // ── Global
  add(T("Global", "S&P 500", tr.spx, 1, "Yahoo Finance ^GSPC", "ekuitas AS = selera risiko global"));
  if (tr.vix) {
    const v = tr.vix; const hi = (v.pctile ?? 0.5) > 0.75, lo = (v.pctile ?? 0.5) < 0.25;
    add({ market: "Global", name: "VIX", score: hi ? -0.8 : lo ? 0.6 : 0, text: `VIX ${v.last.toFixed(1)} (persentil ${pct(v.pctile, 0)} dari rentang 1 th)${hi ? ": tekanan volatilitas" : lo ? ": volatilitas rendah" : ""}`, src: "Yahoo Finance ^VIX", asOf: v.asOf * 1000, kind: "aktual" });
  }
  add(T("Global", "Indeks dolar (DXY)", tr.dxy, -1, "Yahoo Finance DX-Y.NYB", "dolar kuat menekan aset berisiko dan pasar berkembang"));
  if (tr.us10y) add({ market: "Global", name: "Yield AS 10 th", score: clamp(-(tr.us10y.ret1m ?? 0) / 0.08), text: `Yield AS 10 th ${(tr.us10y.last > 20 ? tr.us10y.last / 10 : tr.us10y.last).toFixed(2)}%, perubahan 1 bln ${sg(tr.us10y.ret1m)} (relatif); naik = biaya modal naik`, src: "Yahoo Finance ^TNX", asOf: tr.us10y.asOf * 1000, kind: "aktual" });
  // ── Kripto
  add(T("Kripto", "Bitcoin", tr.btc, 1, "Yahoo Finance BTC-USD", ""));
  if (i.crypto) {
    const top = i.crypto.rows.filter((r) => (r.rank ?? 999) <= 100 && (r.volume ?? 0) > 1_000_000);
    const w = top.filter((r) => r.ch7d != null);
    if (w.length >= 30) {
      const up = w.filter((r) => r.ch7d! > 0).length / w.length;
      add({ market: "Kripto", name: "Breadth kripto 7 hari", score: clamp((up - 0.5) * 2), text: `${pct(up, 0)} dari ${w.length} koin top-100 naik dalam 7 hari`, src: "CoinGecko", asOf: i.crypto.at, kind: "hitungan" });
    }
    const btcRow = i.crypto.rows.find((r) => r.symbol.toLowerCase() === "btc");
    const alts = top.filter((r) => r.symbol.toLowerCase() !== "btc" && r.ch30d != null);
    if (btcRow?.ch30d != null && alts.length >= 30) {
      const m = [...alts.map((r) => r.ch30d!)].sort((a, b) => a - b)[alts.length >> 1];
      const rel = m - btcRow.ch30d;
      add({ market: "Kripto", name: "Altcoin vs BTC 30 hari", score: clamp(rel / 15), text: `median altcoin 30 hari ${m.toFixed(1)}% vs BTC ${btcRow.ch30d.toFixed(1)}% (selisih ${rel >= 0 ? "+" : ""}${rel.toFixed(1)} poin)`, src: "CoinGecko", asOf: i.crypto.at, kind: "hitungan" });
    }
  }
  if (i.fng) add({ market: "Kripto", name: "Fear & Greed", score: clamp((i.fng.value - 50) / 50) * 0.5, text: `Fear & Greed ${i.fng.value} (${i.fng.label})`, src: "Indeks sentimen kripto", asOf: null, kind: "aktual" });
  if (i.derivs && i.derivs.coins >= 10) {
    const f = i.derivs.fundingMedian * 100; // % per 8 jam
    // Kontrarian: funding tinggi berarti posisi long padat (rawan koreksi); funding negatif berarti short padat (rawan squeeze).
    add({ market: "Kripto", name: "Funding perpetual", score: clamp(-f / 0.04) * 0.6, text: `median funding ${f >= 0 ? "+" : ""}${f.toFixed(4)}% per 8 jam pada ${i.derivs.coins} koin dengan open interest terbesar${f > 0.03 ? ": posisi long padat" : f < -0.01 ? ": posisi short padat" : ": wajar"}`, src: "Pasar derivatif (perpetual)", asOf: i.derivs.at, kind: "aktual" });
  }
  // ── Saham ID
  add(T("Saham ID", "IHSG", tr.ihsg, 1, "Yahoo Finance ^JKSE", ""));
  if (i.idx) {
    const r = i.idx.rows.filter((x) => x.ch != null && (x.value ?? 0) > 1e9);
    if (r.length >= 100) {
      const up = r.filter((x) => x.ch! > 0).length / r.length;
      add({ market: "Saham ID", name: "Breadth IDX hari ini", score: clamp((up - 0.5) * 2), text: `${pct(up, 0)} dari ${r.length} saham likuid naik hari ini`, src: "Screener IDX (tertunda)", asOf: i.idx.at, kind: "hitungan" });
    }
  }
  if (tr.usdidr) add({ market: "Saham ID", name: "USD/IDR", score: clamp(-(tr.usdidr.ret1m ?? 0) / 0.03), text: `USD/IDR ${tr.usdidr.last.toLocaleString("id-ID", { maximumFractionDigits: 0 })}, 1 bln ${sg(tr.usdidr.ret1m)}; rupiah melemah menekan arus asing`, src: "Yahoo Finance IDR=X", asOf: tr.usdidr.asOf * 1000, kind: "aktual" });

  const regimes: Regime[] = (["Global", "Kripto", "Saham ID"] as Market[]).map((m) => {
    const cs = comps.filter((c) => c.market === m);
    if (cs.length < 2) return { market: m, label: "Data kurang", score: null, n: cs.length, components: cs };
    const score = mean(cs.map((c) => c.score));
    return { market: m, label: score >= 0.3 ? "Risk-on" : score <= -0.3 ? "Risk-off" : "Campuran", score, n: cs.length, components: cs };
  });
  const R = (m: Market) => regimes.find((r) => r.market === m)!;
  const g = R("Global"), c = R("Kripto"), s = R("Saham ID");
  const known = regimes.filter((r) => r.score != null);
  const align = known.filter((r) => r.label === "Risk-on").length, against = known.filter((r) => r.label === "Risk-off").length;
  const overall = {
    label: known.length < 2 ? "Data kurang" : align === known.length ? "Konfluensi risk-on" : against === known.length ? "Konfluensi risk-off" : align && against ? "Divergen antar pasar" : "Campuran",
    align, against,
    note: known.length < 2 ? "Kurang dari dua pasar yang datanya cukup." : `${align} pasar risk-on, ${against} risk-off, ${known.length - align - against} campuran (dari ${known.length} yang datanya cukup).`,
  };

  // ── Korelasi lintas pasar (return harian, tanggal sama)
  const rb = i.series.btc ? returnsByDate(i.series.btc) : null;
  const pairs: [string, keyof IntelInput["series"]][] = [["BTC–S&P 500", "spx"], ["BTC–IHSG", "ihsg"], ["BTC–DXY", "dxy"], ["BTC–Emas", "gold"], ["IHSG–S&P 500", "spx"], ["IHSG–DXY", "dxy"]];
  const correlations: CorrRow[] = [];
  for (const [pair, k] of pairs) {
    const base = pair.startsWith("IHSG") ? (i.series.ihsg ? returnsByDate(i.series.ihsg) : null) : rb;
    const other = i.series[k] ? returnsByDate(i.series[k]!) : null;
    if (!base || !other) continue;
    const r30 = corrAligned(base, other, 30), r90 = corrAligned(base, other, 90), r180 = corrAligned(base, other, 180);
    if (!r90 && !r30) continue;
    let lead: CorrRow["lead"] = null;
    for (const lag of [1]) { const cl = corrAligned(base, other, 180, lag); if (cl?.sig) lead = { lag, c: cl }; }
    const shifted = r30 && r180 && r30.sig && Math.abs(r30.r - r180.r) > 0.35;
    correlations.push({ pair, r30, r90, r180, lead, note: shifted ? `Korelasi 30 hari (${r30!.r.toFixed(2)}) menyimpang jauh dari 180 hari (${r180!.r.toFixed(2)}): kemungkinan pergantian rezim; indikatif.` : r90 && !r90.sig ? "Tidak signifikan pada 90 hari: jangan dianggap berhubungan." : "" });
  }

  // ── Insight
  const insights: Insight[] = [];
  const ev = (name: string, market: Market): Evidence | null => { const x = comps.find((q) => q.name === name && q.market === market); return x ? { text: x.text, value: x.score.toFixed(2), source: x.src, asOf: x.asOf, kind: x.kind } : null; };
  const evs = (...xs: (Evidence | null)[]) => xs.filter((x): x is Evidence => x != null);
  const fresh = (es: Evidence[]) => { const t = es.map((e) => e.asOf).filter(ok); return t.length ? (i.now - Math.min(...t)) / 3600_000 : null; };
  const conf = (nFor: number, nAgainst: number, es: Evidence[], base = 35) => {
    let v = base + nFor * 10 - nAgainst * 14;
    const age = fresh(es);
    const why: string[] = [`${nFor} bukti searah, ${nAgainst} bertentangan`];
    if (age != null && age > 96) { v -= 10; why.push(`data tertua ${Math.round(age)} jam (dikurangi)`); }
    why.push("aturan transparan, belum di-backtest (batas atas 80)");
    return { v: Math.round(clamp(v, 10, 80)), why: why.join("; ") };
  };
  function clampI(x: number, a: number, b: number) { return Math.min(b, Math.max(a, x)); }

  if (g.score != null && c.score != null) {
    const gOff = g.label === "Risk-off", cOn = c.label === "Risk-on";
    if (gOff && cOn) {
      const es = evs(ev("S&P 500", "Global"), ev("VIX", "Global"), ev("Indeks dolar (DXY)", "Global"), ev("Bitcoin", "Kripto"), ev("Breadth kripto 7 hari", "Kripto"));
      const q = conf(2, 2, es, 30);
      insights.push({ id: "crypto-vs-macro", title: "Kripto menguat tanpa dukungan makro", markets: ["Global", "Kripto"], tone: "netral", summary: "Kripto risk-on sementara kondisi global risk-off: reli seperti ini lebih rentan bila makro menekan.", evidence: es, confidence: clampI(q.v, 10, 80), confidenceWhy: q.why, risks: ["Reli bisa dipicu faktor khusus kripto (arus ETF, likuiditas) yang tidak tampak di data ini.", "Jika makro membaik, divergensi hilang tanpa koreksi."], timeframe: "1–4 minggu", alternative: "Kripto bisa memimpin lebih dulu (decoupling) bila korelasi dengan ekuitas AS memang rendah; cek tabel korelasi.", invalidation: ["S&P 500 kembali di atas SMA50 dan VIX turun", "BTC jatuh di bawah SMA50"] });
    } else if (g.label === "Risk-on" && c.label === "Risk-on") {
      const es = evs(ev("S&P 500", "Global"), ev("VIX", "Global"), ev("Indeks dolar (DXY)", "Global"), ev("Bitcoin", "Kripto"), ev("Breadth kripto 7 hari", "Kripto"), ev("Altcoin vs BTC 30 hari", "Kripto"));
      const q = conf(es.length - 1, 0, es);
      insights.push({ id: "risk-on-confluence", title: "Konfluensi risk-on global dan kripto", markets: ["Global", "Kripto"], tone: "positif", summary: "Makro global dan kripto sama-sama mendukung selera risiko.", evidence: es, confidence: clampI(q.v, 10, 80), confidenceWhy: q.why, risks: ["Konfluensi searah bisa berarti posisi sudah ramai; reli matang rentan koreksi.", "Fear & Greed ekstrem tinggi menandakan euforia."], timeframe: "1–4 minggu", alternative: "Pasar sideways bila katalis makro (data inflasi, keputusan suku bunga) mengejutkan.", invalidation: ["VIX naik tajam", "DXY menembus naik", "BTC di bawah SMA50"] });
    } else if (g.label === "Risk-off" && c.label === "Risk-off") {
      const es = evs(ev("S&P 500", "Global"), ev("VIX", "Global"), ev("Indeks dolar (DXY)", "Global"), ev("Bitcoin", "Kripto"), ev("Breadth kripto 7 hari", "Kripto"));
      const q = conf(es.length - 1, 0, es);
      insights.push({ id: "risk-off-confluence", title: "Konfluensi risk-off global dan kripto", markets: ["Global", "Kripto"], tone: "negatif", summary: "Tekanan makro dan kripto searah turun; modal cenderung keluar dari aset berisiko.", evidence: es, confidence: clampI(q.v, 10, 80), confidenceWhy: q.why, risks: ["Kondisi jenuh jual bisa memicu pantulan tajam.", "Sentimen ekstrem takut sering mendekati titik balik, namun tidak bisa dipakai sebagai pemicu."], timeframe: "1–4 minggu", alternative: "Pantulan teknis bila VIX mereda dan dolar berbalik melemah.", invalidation: ["S&P 500 reklaim SMA50", "DXY turun di bawah SMA50"] });
    }
  }
  if (s.score != null && g.score != null && s.label === "Risk-off" && (g.label === "Risk-off" || (tr.usdidr?.ret1m ?? 0) > 0.015)) {
    const es = evs(ev("IHSG", "Saham ID"), ev("USD/IDR", "Saham ID"), ev("Indeks dolar (DXY)", "Global"), ev("Yield AS 10 th", "Global"));
    const q = conf(es.length - 1, 0, es);
    insights.push({ id: "idr-pressure", title: "Tekanan asing/rupiah pada saham Indonesia", markets: ["Global", "Saham ID"], tone: "negatif", summary: "IHSG lemah bersamaan dengan dolar kuat atau rupiah melemah: pola yang lazim berhubungan dengan arus keluar investor asing.", evidence: es, confidence: clampI(q.v, 10, 80), confidenceWhy: q.why + "; arus asing aktual tidak ikut dihitung di sini (cek Aliran Dana)", risks: ["Faktor domestik (kebijakan, laba emiten) bisa dominan dan tidak tampak di data ini."], timeframe: "1–3 minggu", alternative: "Saham defensif/eksportir komoditas bisa menahan indeks meski rupiah lemah.", invalidation: ["USD/IDR berbalik turun", "IHSG reklaim SMA50"] });
  }
  if (s.score != null && c.score != null && s.label !== c.label && s.label !== "Campuran" && c.label !== "Campuran") {
    const es = evs(ev("IHSG", "Saham ID"), ev("Bitcoin", "Kripto"), ev("Breadth IDX hari ini", "Saham ID"), ev("Breadth kripto 7 hari", "Kripto"));
    insights.push({ id: "idx-crypto-split", title: `Saham ID ${s.label} sementara kripto ${c.label}`, markets: ["Saham ID", "Kripto"], tone: "netral", summary: "Dua pasar bergerak berlawanan; modal kemungkinan berputar antar kelas aset atau pasar digerakkan faktor berbeda.", evidence: es, confidence: clampI(conf(1, 1, es, 30).v, 10, 80), confidenceWhy: conf(1, 1, es, 30).why, risks: ["Korelasi BTC–IHSG biasanya rendah; selisih ini bisa normal."], timeframe: "1–2 minggu", alternative: "Tidak ada hubungan sebab-akibat; dua pasar hanya kebetulan berbeda arah.", invalidation: ["Rezim kedua pasar kembali searah"] });
  }
  // Divergensi dalam satu pasar
  const anomalies: string[] = [];
  const idxB = comps.find((x) => x.name === "Breadth IDX hari ini");
  if (tr.ihsg && idxB && tr.ihsg.state === "naik" && idxB.score < -0.3) anomalies.push(`IHSG berada dalam tren naik namun breadth harian lemah (${idxB.text}): kenaikan ditopang sedikit saham besar.`);
  const cb = comps.find((x) => x.name === "Breadth kripto 7 hari"), ab = comps.find((x) => x.name === "Altcoin vs BTC 30 hari");
  if (tr.btc && cb && tr.btc.state === "naik" && cb.score < -0.2) anomalies.push(`BTC tren naik tetapi hanya sebagian kecil koin ikut naik (${cb.text}): reli sempit.`);
  if (ab && ab.score <= -0.5) anomalies.push(`Altcoin tertinggal jauh dari BTC (${ab.text}): modal terkonsentrasi di BTC.`);
  if (i.fng && (i.fng.value <= 20 || i.fng.value >= 80)) anomalies.push(`Sentimen kripto ekstrem (${i.fng.value}, ${i.fng.label}). Ekstrem bisa bertahan lama; bukan sinyal timing.`);
  if (tr.vix && (tr.vix.pctile ?? 0) > 0.9) anomalies.push(`VIX di persentil ${pct(tr.vix.pctile, 0)} rentang 1 tahun: stres pasar global tinggi.`);
  if (tr.btc?.volAnn != null && tr.btc.volAnn > 1.2) anomalies.push(`Volatilitas BTC 20 hari ${pct(tr.btc.volAnn, 0)} (tahunan): ukuran posisi sebaiknya diperkecil.`);
  for (const cr of correlations) if (cr.note.includes("pergantian rezim")) anomalies.push(`${cr.pair}: ${cr.note}`);
  const sec = i.idx?.sectors.filter((x) => x.phase === "Memimpin").map((x) => x.sector) ?? [];
  if (sec.length && s.label === "Risk-off") anomalies.push(`IHSG lemah tetapi sektor ${sec.slice(0, 3).join(", ")} berfase Memimpin: rotasi sektor, bukan pelemahan merata.`);

  // ── Kualitas data
  const q = (name: string, asOfMs: number | null, maxH: number, note: string): SourceQ => {
    if (asOfMs == null) return { name, asOf: null, ageHours: null, status: "tidak ada", note: note || "tidak tersedia pada pemuatan ini" };
    const age = (i.now - asOfMs) / 3600_000;
    return { name, asOf: asOfMs, ageHours: age, status: age > maxH ? "usang" : "segar", note };
  };
  const lastOf = (k: keyof IntelInput["series"]) => (i.series[k] ? i.series[k]!.t[i.series[k]!.t.length - 1] * 1000 : null);
  const quality: SourceQ[] = [
    q("BTC (harian)", lastOf("btc"), 36, "Yahoo Finance, tidak resmi"),
    q("IHSG (harian)", lastOf("ihsg"), 96, "Yahoo Finance, tidak resmi; libur bursa wajar"),
    q("S&P 500 (harian)", lastOf("spx"), 96, "Yahoo Finance"),
    q("DXY / VIX / yield / emas / USDIDR", [lastOf("dxy"), lastOf("vix"), lastOf("us10y"), lastOf("gold"), lastOf("usdidr")].filter(ok).sort()[0] ?? null, 96, "Yahoo Finance"),
    q("Pasar kripto top-300", i.crypto?.at ?? null, 1, "CoinGecko"),
    q("Screener IDX", i.idx?.at ?? null, 24, "TradingView, tertunda"),
    q("Fear & Greed", i.fng ? i.now : null, 48, ""),
  ];
  const limits = [
    "Semua temuan adalah aturan transparan dari data publik gratis; belum di-backtest dan bukan prediksi atau saran investasi.",
    "Korelasi memakai return harian pada tanggal yang sama-sama ada; jam tutup pasar berbeda sehingga hubungan lintas zona waktu dapat terlihat lebih lemah atau tergeser satu hari.",
    "Korelasi signifikan tidak membuktikan sebab-akibat, dan hubungan dapat berubah antar rezim.",
    "Arus asing, posisi derivatif, dan on-chain tidak ikut dihitung di ringkasan ini; lihat modul masing-masing.",
  ];
  return { at: i.now, regimes, overall, insights, anomalies, correlations, quality, limits };
}
