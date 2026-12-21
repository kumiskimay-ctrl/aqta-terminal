/** Hitungan aksi korporasi deterministik. Semua dari input; harga dan jumlah saham dalam satuan yang sama. */
const must = (cond: boolean, msg: string) => {
  if (!cond) throw new Error(msg);
};
const pos = (x: number) => Number.isFinite(x) && x > 0;

export function dividend(dps: number, price: number) {
  must(pos(dps) && pos(price), "Dividen per saham dan harga harus positif.");
  return { yieldPct: (dps / price) * 100, exAdjustedPrice: price - dps };
}

/** Rights issue: rasio old:new, harga tebus, harga cum. TERP = harga teoretis setelah ex-rights. */
export function rightsIssue(oldShares: number, newShares: number, exercisePrice: number, cumPrice: number) {
  must(pos(oldShares) && pos(newShares) && pos(exercisePrice) && pos(cumPrice), "Semua input rights issue harus positif.");
  const terp = (oldShares * cumPrice + newShares * exercisePrice) / (oldShares + newShares);
  return {
    terp,
    dilutionPct: (newShares / (oldShares + newShares)) * 100,
    rightValue: Math.max(0, terp - exercisePrice),
    discountToCumPct: (1 - exercisePrice / cumPrice) * 100,
    /** Valuasi hak per saham lama: nilai teoretis satu HMETD */
    proceedsPerOldShare: (newShares / oldShares) * exercisePrice,
  };
}

export function buyback(budget: number, avgPrice: number, outstanding?: number) {
  must(pos(budget) && pos(avgPrice), "Anggaran dan harga rata-rata harus positif.");
  const shares = budget / avgPrice;
  return { shares, pctOfOutstanding: outstanding != null && pos(outstanding) ? (shares / outstanding) * 100 : null };
}

export function stockSplit(ratio: number, price: number, shares?: number) {
  must(pos(ratio) && ratio !== 1 && pos(price), "Rasio split dan harga harus positif; rasio bukan 1.");
  return { newPrice: price / ratio, newShares: shares != null && pos(shares) ? shares * ratio : null };
}

export function ipo(offerPrice: number, offeredShares: number, totalSharesAfter: number) {
  must(pos(offerPrice) && pos(offeredShares) && pos(totalSharesAfter), "Semua input IPO harus positif.");
  must(offeredShares <= totalSharesAfter, "Saham yang ditawarkan tidak boleh melebihi total saham setelah IPO.");
  return { proceeds: offerPrice * offeredShares, offeredPct: (offeredShares / totalSharesAfter) * 100, marketCap: offerPrice * totalSharesAfter };
}
