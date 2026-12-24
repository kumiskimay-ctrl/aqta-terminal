/**
 * Konteks pasar untuk verdict kripto: faktor NON-indikator yang menguatkan atau menentang arah (rezim makro/kripto,
 * kepadatan posisi lewat funding, kekuatan relatif terhadap BTC, sentimen ekstrem). Murni aturan, tiap faktor membawa
 * sumbernya. Konteks TIDAK membalik arah verdict; ia menurunkan tingkat bila lebih banyak faktor menentang daripada mendukung.
 */
export type Stance = "mendukung" | "menentang" | "netral";
export interface CtxFactor { name: string; stance: Stance; text: string; source: string }
export interface MarketContext {
  /** arah yang dinilai (arah verdict, atau condongan bila verdict WAIT) */
  dir: "LONG" | "SHORT" | null;
  stance: Stance | "data kurang";
  support: number;
  against: number;
  factors: CtxFactor[];
  note: string;
  alternative: string | null;
  invalidation: string[];
}
export interface CtxInput {
  dir: "LONG" | "SHORT" | "WAIT";
  coin: string;
  fundingPct: number | null;
  regimeCrypto: { label: string; score: number | null } | null;
  regimeGlobal: { label: string; score: number | null } | null;
  fng: { value: number; label: string } | null;
  coinCh7d: number | null;
  coinCh30d: number | null;
  btcCh30d: number | null;
  /** persen koin top-100 yang naik 7 hari (0–1) */
  breadth7d: number | null;
  /** verdict whale (posisi perp, akumulasi/distribusi, trade besar, arus bursa); null bila tidak tersedia */
  whale?: { lean: "LONG" | "SHORT" | "WAIT"; score: number; evidence: number; confidence: string; summary: string } | null;
}

export function buildMarketContext(i: CtxInput): MarketContext {
  if (i.dir === "WAIT") return { dir: null, stance: "data kurang", support: 0, against: 0, factors: [], note: "Tidak ada arah yang dinilai (verdict WAIT tanpa condongan).", alternative: null, invalidation: [] };
  const L = i.dir === "LONG";
  const factors: CtxFactor[] = [];
  const f = (name: string, stance: Stance, text: string, source: string) => factors.push({ name, stance, text, source });
  const on = (label: string) => (L ? label === "Risk-on" : label === "Risk-off");
  const off = (label: string) => (L ? label === "Risk-off" : label === "Risk-on");

  if (i.regimeCrypto && i.regimeCrypto.label !== "Data kurang") f("Rezim pasar kripto", on(i.regimeCrypto.label) ? "mendukung" : off(i.regimeCrypto.label) ? "menentang" : "netral", `Pasar kripto ${i.regimeCrypto.label}${i.regimeCrypto.score != null ? ` (skor ${i.regimeCrypto.score.toFixed(2)})` : ""}`, "Intelijen lintas pasar");
  if (i.regimeGlobal && i.regimeGlobal.label !== "Data kurang") f("Rezim makro global", on(i.regimeGlobal.label) ? "mendukung" : off(i.regimeGlobal.label) ? "menentang" : "netral", `Makro global ${i.regimeGlobal.label} (S&P 500, VIX, dolar, yield)`, "Intelijen lintas pasar");
  if (i.breadth7d != null) {
    const up = i.breadth7d;
    f("Keluasan pasar (7 hari)", (L ? up >= 0.6 : up <= 0.4) ? "mendukung" : (L ? up <= 0.4 : up >= 0.6) ? "menentang" : "netral", `${(up * 100).toFixed(0)}% koin top-100 naik dalam 7 hari`, "CoinGecko");
  }
  if (i.fundingPct != null) {
    const x = i.fundingPct;
    const crowdedSame = L ? x > 0.05 : x < -0.05;
    const crowdedOpp = L ? x < -0.02 : x > 0.02;
    f("Kepadatan posisi (funding)", crowdedSame ? "menentang" : crowdedOpp ? "mendukung" : "netral", `Funding ${x >= 0 ? "+" : ""}${x.toFixed(3)}%: ${crowdedSame ? `posisi ${L ? "long" : "short"} padat, rawan ${L ? "long" : "short"} squeeze` : crowdedOpp ? `posisi ${L ? "short" : "long"} padat, bahan ${L ? "short" : "long"} squeeze` : "tidak ekstrem"}`, "Binance Futures");
  }
  if (i.coin !== "BTC" && i.coinCh30d != null && i.btcCh30d != null) {
    const rel = i.coinCh30d - i.btcCh30d;
    f("Kekuatan relatif vs BTC (30 hari)", (L ? rel > 5 : rel < -5) ? "mendukung" : (L ? rel < -10 : rel > 10) ? "menentang" : "netral", `${i.coin} ${i.coinCh30d.toFixed(1)}% vs BTC ${i.btcCh30d.toFixed(1)}% (selisih ${rel >= 0 ? "+" : ""}${rel.toFixed(1)} poin)`, "CoinGecko");
  }
  if (i.coinCh30d != null) {
    const against = L ? i.coinCh30d < -20 : i.coinCh30d > 25;
    if (against) f("Melawan momentum 30 hari", "menentang", `${i.coin} ${i.coinCh30d >= 0 ? "+" : ""}${i.coinCh30d.toFixed(1)}% dalam 30 hari: ${L ? "membeli di tengah penurunan tajam" : "melawan kenaikan kuat"}`, "CoinGecko");
  }
  if (i.whale && i.whale.evidence >= 2) {
    const w = i.whale;
    f("Perilaku whale", w.lean === i.dir ? "mendukung" : w.lean === "WAIT" ? "netral" : "menentang", `${w.lean === "WAIT" ? "Whale netral" : `Whale condong ${w.lean}`} (skor ${w.score.toFixed(2)}, ${w.evidence} bukti, keyakinan ${w.confidence}): ${w.summary}`, "Pelacak whale (Hyperliquid, OKX, Coinbase, on-chain)");
  }
  if (i.fng && (i.fng.value <= 20 || i.fng.value >= 80)) {
    const contra = i.fng.value <= 20 ? "LONG" : "SHORT";
    f("Sentimen ekstrem (kontrarian)", contra === i.dir ? "mendukung" : "menentang", `Fear & Greed ${i.fng.value} (${i.fng.label}); ekstrem bisa bertahan lama, bobot lemah`, "Indeks sentimen kripto");
  }

  const support = factors.filter((x) => x.stance === "mendukung").length;
  const against = factors.filter((x) => x.stance === "menentang").length;
  const informative = support + against;
  const stance: MarketContext["stance"] = factors.length < 3 ? "data kurang" : against > support ? "menentang" : support > against ? "mendukung" : "netral";
  const dirTxt = L ? "naik" : "turun";
  const note = stance === "data kurang" ? "Faktor konteks yang tersedia kurang dari tiga; konteks tidak dinilai." : stance === "menentang" ? `Konteks pasar lebih banyak menentang arah ${dirTxt} (${against} menentang, ${support} mendukung dari ${factors.length} faktor): indikator saja tidak cukup.` : stance === "mendukung" ? `Konteks pasar sejalan dengan arah ${dirTxt} (${support} mendukung, ${against} menentang dari ${factors.length} faktor).` : `Konteks pasar seimbang (${support} mendukung, ${against} menentang); tidak menambah keyakinan.`;
  return {
    dir: i.dir, stance, support, against, factors, note,
    alternative: informative ? (L ? "Bila makro memburuk atau posisi long makin padat, kenaikan bisa berbalik tanpa peringatan dari indikator." : "Bila pasar berbalik risk-on atau short makin padat, penurunan bisa tersapu short squeeze.") : null,
    invalidation: L ? ["Rezim kripto berbalik Risk-off", "Funding naik ekstrem (>0,05%)", "Harga menembus stop"] : ["Rezim kripto berbalik Risk-on", "Funding turun ekstrem (<-0,05%)", "Harga menembus stop"],
  };
}
