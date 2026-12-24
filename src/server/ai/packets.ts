import { loadLab } from "../stockQuantLab";
import { loadLinked } from "@/server/stockLinks";
import { loadIdxIngest } from "@/server/idxIngest";
import { createHash } from "node:crypto";
import type { IdxRow } from "@/app/api/idx/route";
import { IDX_STOCKS } from "@/data/idx";
import type { Packet, Source } from "@/lib/ai/types";
import * as CA from "@/lib/stocks/corpAction";
import { analyze, FIELDS, type Year, type YearKey } from "@/lib/stocks/forensics";
import { opportunities, sectorStats, volumeSignals } from "@/lib/stocks/market";
import { coinConsensus } from "../consensus";
import { loadGlobalMarket } from "../globalMarket";
import { loadIdx } from "../idxData";
import { latestClose, listDates, minutesWib, priceHistory } from "../idxHistory";
import { loadDetail } from "../stockDetail";
import { stockNews } from "../stockNews";
import { wibDate } from "./config";

/**
 * Pembuat paket data deterministik per fitur AI. Tidak ada angka yang berasal dari LLM atau dari klien
 * (kecuali teks dan angka yang diketik pengguna sendiri, yang diberi label sumber "pengguna").
 */
export type Built = { ok: true; packet: Packet; task: string; ttlSec: number } | { ok: false; code: "input" | "data"; message: string };

export const KNOWN = new Set(IDX_STOCKS.map(([c]) => c));
const hash = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
const r2 = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? null : Math.round(n * 100) / 100);
const wibTime = (ms: number) => new Date(ms).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" }) + " WIB";

const globalSource = (at: number): Source => ({ id: "global", label: `IHSG dan pasar global via TradingView (tidak resmi, bisa tertunda), diambil ${wibTime(at)}`, at });

const GAPS_MARKET = ["Harga dari screener publik TradingView (tidak resmi) dan tertunda sekitar 10 menit; bukan data real-time bursa.", "Tidak ada data broker summary, arus asing, atau laporan keuangan lengkap di sistem ini."];

/** Versi data pasar: berubah saat penutupan baru tersimpan atau tiap 3 jam saat bursa berjalan, bukan setiap tick harga. */
async function marketVersion(): Promise<string> {
  const last = (await listDates())[0] ?? "none";
  const now = Date.now();
  const post = minutesWib(now) >= 16 * 60 + 15;
  const h3 = Math.floor(minutesWib(now) / 180);
  return `close:${last}|${wibDate(now)}|${post ? "post" : `live${h3}`}`;
}

async function idxSource(): Promise<{ rows: IdxRow[]; at: number; src: Source } | null> {
  try {
    const { value, at, stale } = await loadIdx();
    return { rows: value, at, src: { id: "idx", label: `Screener IDX via TradingView (tidak resmi, tertunda ±10 menit)${stale ? ", data lama" : ""}, diambil ${wibTime(at)}`, at } };
  } catch {
    return null;
  }
}
const noData: Built = { ok: false, code: "data", message: "Data IDX belum bisa dimuat. Analisis tidak dibuat agar tidak berdasarkan data kosong." };

const ratingLabel = (r: number | null) => (r == null ? null : r > 0.5 ? "Strong buy" : r > 0.1 ? "Buy" : r >= -0.1 ? "Netral" : r >= -0.5 ? "Sell" : "Strong sell");

export async function stockFacts(code: string, rows: IdxRow[], withHistory: boolean) {
  const row = rows.find((r) => r.code === code);
  if (!row) return null;
  const stats = sectorStats(rows).find((s) => s.sector === row.sector) ?? null;
  const peers = rows.filter((r) => r.sector && r.sector === row.sector);
  const m3Rank = row.m3 == null ? null : peers.filter((p) => p.m3 != null && p.m3 > row.m3!).length + 1;
  const mcapRank = row.mcap == null ? null : peers.filter((p) => (p.mcap ?? 0) > row.mcap!).length + 1;
  const opp = opportunities([row], { minValue: 0, minMcap: 0 })[0];
  const hist = withHistory ? await priceHistory(code, 10).catch(() => []) : [];
  return {
    kode: row.code,
    nama: row.name,
    sektor: row.sector,
    harga: r2(row.price),
    perubahan_hari_persen: r2(row.ch),
    kinerja_persen: { minggu: r2(row.w1), bulan_1: r2(row.m1), bulan_3: r2(row.m3), ytd: r2(row.ytd), tahun_1: r2(row.y1) },
    valuasi: { per: r2(row.pe), pbv: r2(row.pb), dividen_yield_persen: r2(row.dy), market_cap_rp: row.mcap, nilai_transaksi_hari_rp: row.value, per_median_sektor: r2(stats?.pe), pbv_median_sektor: r2(stats?.pb) },
    teknikal: { rsi: r2(row.rsi), konsensus_teknikal_tradingview: ratingLabel(row.rating), volume_relatif: r2(row.rvol) },
    posisi_di_sektor: { jumlah_emiten: peers.length, peringkat_kinerja_3_bulan: m3Rank, peringkat_market_cap: mcapRank, fase_sektor: stats?.phase ?? null },
    sinyal_aturan_sistem: opp ? { skor: opp.score, alasan: opp.reasons, risiko: opp.risks } : { skor: null, alasan: [], risiko: ["PER negatif/kosong atau data tidak cukup untuk skor"] },
    riwayat_penutupan_tersimpan: hist.map((h) => ({ tanggal: h.date, harga: r2(h.price), perubahan_persen: r2(h.ch) })),
  };
}

export async function buildStock(code: string): Promise<Built> {
  const c = code.trim().toUpperCase();
  if (!/^[A-Z]{4}$/.test(c)) return { ok: false, code: "input", message: "Kode saham harus 4 huruf, mis. BBCA." };
  const d = await idxSource();
  if (!d) return noData;
  const facts = await stockFacts(c, d.rows, true);
  if (!facts) return { ok: false, code: "input", message: `Kode ${c} tidak ditemukan di data IDX saat ini.` };
  const sources: Source[] = [d.src];
  if (facts.riwayat_penutupan_tersimpan.length) sources.push({ id: "riwayat", label: "Snapshot penutupan IDX yang tersimpan di AQUANT CORE" });
  const det = await loadDetail(c).catch(() => null);
  const q = det?.quant ?? null;
  const fu = det?.fund?.usable ? det.fund.values : null;
  const extra: Record<string, unknown> = {};
  const gaps = [...GAPS_MARKET];
  if (q) {
    sources.push({ id: "kuant", label: "Hitungan kuantitatif AQUANT CORE dari harga harian Yahoo Finance (tidak resmi)" });
    const pc = (x: number | null) => (x == null ? null : r2(x * 100));
    extra.kuantitatif = {
      jumlah_hari_bursa: q.n,
      return_persen: { hari_1: pc(q.ret.d1), minggu_1: pc(q.ret.w1), bulan_1: pc(q.ret.m1), bulan_3: pc(q.ret.m3), bulan_6: pc(q.ret.m6), tahun_1: pc(q.ret.y1) },
      volatilitas_tahunan_persen: pc(q.volAnn), drawdown_maks_1thn_persen: pc(q.maxDD), drawdown_saat_ini_persen: pc(q.curDD),
      var95_harian_persen: pc(q.var95), cvar95_harian_persen: pc(q.cvar95), sharpe: r2(q.sharpe), beta_vs_ihsg: r2(q.beta), alpha_tahunan_persen: pc(q.alphaAnn),
      rezim_tren: q.regime, sma20: r2(q.sma20), sma50: r2(q.sma50), sma200: r2(q.sma200), rsi14: r2(q.rsi14), z_score_vs_sma200: r2(q.z200),
      posisi_rentang_52mgg_persen: pc(q.pos52), support_terdekat: r2(q.support), resistance_terdekat: r2(q.resistance),
      skor_kuantitatif: q.score ? { total: q.score.total, bagian: q.score.parts.map((p) => ({ nama: p.name, poin: p.pts, maks: p.max, alasan: p.why })) } : null,
    };
  } else gaps.push("Riwayat harga harian tidak tersedia, jadi tidak ada analisis kuantitatif (volatilitas, drawdown, beta).");
  if (fu) {
    sources.push({ id: "fund", label: "Fundamental screener TradingView (periode terakhir yang dilaporkan, tidak resmi)" });
    extra.fundamental = Object.fromEntries(Object.entries(fu).map(([k, v]) => [k, r2(v as number)]));
    if (det?.forensics) extra.forensik_satu_periode = det.forensics.checks.filter((x) => x.level !== "na").map((x) => ({ cek: x.name, nilai: x.value, status: x.level }));
    if (det?.valuation?.summary) {
      const m = det.valuation.methods.filter((x) => x.fair != null).map((x) => ({ metode: x.name, nilai_wajar: r2(x.fair), selisih_persen: x.upside == null ? null : r2(x.upside * 100) }));
      extra.valuasi_otomatis = { metode: m, median_nilai_wajar: r2(det.valuation.summary.mid), asumsi: det.valuation.assumptions.map((a) => `${a.name}: ${a.value}`) };
    }
    gaps.push("Fundamental hanya periode terbaru dari screener tidak resmi; tidak ada dua tahun data, catatan laporan, atau keterbukaan informasi.");
  } else gaps.push("Tidak ada laporan keuangan (pendapatan, laba, arus kas, utang) yang berhasil dimuat, jadi penilaian fundamental terbatas pada rasio PER/PBV/dividen dari screener.");
  const lk = await loadLinked(c).catch(() => null);
  if (lk?.owners) {
    sources.push({ id: "ksei", label: `Pemegang saham di atas 5% (KSEI melalui idx.co.id), per ${lk.owners.date}` });
    extra.pemilik_di_atas_5_persen = { total_persen: r2(lk.owners.totalPct), asing_persen: r2(lk.owners.foreignPct), pemegang: lk.owners.holders.slice(0, 8).map((h) => ({ nama: h.i, status: h.s === "A" ? "asing" : h.s === "L" ? "lokal" : "tidak diketahui", persen: h.pct, perubahan_saham_dari_hari_sebelumnya: h.delta })) };
  } else gaps.push("Data pemegang saham di atas 5% (KSEI) belum tersedia untuk emiten ini.");
  if (lk?.group) {
    sources.push({ id: "grup", label: "Profil emiten dan anak usaha di idx.co.id" });
    extra.grup_usaha = { jumlah_anak_usaha: lk.group.anak, dimiliki_lebih_50_persen: lk.group.majority, anak_usaha_terbesar: lk.group.top, anak_usaha_yang_juga_emiten: lk.group.listedChildren.map((l) => l.code), induk_emiten_idx: lk.group.parents.map((l) => l.code) };
  }
  if (lk?.flow) {
    sources.push({ id: "asing", label: "Ringkasan Saham IDX (arus asing, lembar saham)" });
    extra.arus_asing_lembar = { neto_5_hari: lk.flow.net5, neto_10_hari: lk.flow.net10, harian: lk.flow.days };
  } else gaps.push("Arus asing per saham belum tersedia.");
  if (lk?.disclosures.length) {
    sources.push({ id: "idx-ki", label: "Keterbukaan informasi di idx.co.id" });
    extra.keterbukaan_informasi_terbaru = lk.disclosures.map((x) => x.title);
  }
  const lab = await loadLab(c).then((x) => x.value).catch(() => null);
  if (lab) {
    sources.push({ id: "lab", label: "Lab kuantitatif AQUANT CORE (GARCH, rezim, backtest sederhana) dari harga harian Yahoo Finance (tidak resmi)" });
    const pp = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? null : r2(x * 100));
    extra.lab_kuantitatif = {
      model_volatilitas: lab.vol.model,
      rezim_volatilitas: lab.vol.regime,
      persentil_volatilitas_persen: pp(lab.vol.percentile),
      ramalan_vol_tahunan_persen: { hari_5: pp(lab.vol.forecast.d5), hari_30: pp(lab.vol.forecast.d30) },
      realisasi_vol_tahunan_persen: { hari_30: pp(lab.vol.realized.v30), hari_90: pp(lab.vol.realized.v90) },
      rasio_atr_5_per_50: r2(lab.vol.atrRatio),
      sifat_harga: lab.vol.trend.label,
      backtest_sederhana: [{ nama: "Buy & hold", cagr_persen: pp(lab.buyHold.full.cagr), sharpe: r2(lab.buyHold.full.sharpe), drawdown_maks_persen: pp(lab.buyHold.full.maxDrawdown) }, ...lab.strategies.map((x) => ({ nama: x.name, sinyal_sekarang: x.signalNow, cagr_persen: pp(x.full.cagr), sharpe: r2(x.full.sharpe), drawdown_maks_persen: pp(x.full.maxDrawdown), sharpe_sub_periode_akhir: r2(x.oos.sharpe), transaksi: x.full.trades }))],
      catatan: "Aturan tidak dioptimalkan; hanya 3 strategi diuji; biaya 0,2% per perubahan posisi; hasil historis bukan prediksi.",
    };
  } else gaps.push("Lab kuantitatif (volatilitas GARCH dan backtest) tidak tersedia karena riwayat harga gagal dimuat.");
  gaps.push("Broker summary per saham tidak tersedia: tidak bisa menyimpulkan broker mana yang membeli atau menjual saham ini. Kepemilikan di atas 5% hanya mencakup saham tanpa warkat, dan perubahan di rekening KSEI belum tentu berarti jual atau beli.");
  return {
    ok: true,
    ttlSec: 6 * 3600,
    task: `Analisis saham ${c}: fundamental (sejauh data tersedia), teknikal, valuasi relatif terhadap sektor, dan risiko. Jelaskan apa yang TIDAK bisa disimpulkan karena data kurang.`,
    packet: { feature: "stock", version: await marketVersion(), asOf: d.at, sources, facts: { saham: { ...facts, ...extra } }, gaps },
  };
}

export async function buildNews(): Promise<Built> {
  const n = await stockNews(KNOWN);
  if (!n.items.length) return { ok: false, code: "data", message: "Tidak ada berita yang berhasil dimuat dari sumber RSS." };
  const items = n.items.slice(0, 20);
  const sources: Source[] = items.map((i, k) => ({ id: `n${k + 1}`, label: `${i.source}: ${i.title}`, at: i.at, url: i.link }));
  return {
    ok: true,
    ttlSec: 3 * 3600,
    task: "Rangkum berita pasar modal Indonesia berikut: tema utama, emiten/sektor yang terdampak, dan apa yang perlu dipantau. Dampak adalah interpretasi, bukan fakta.",
    packet: {
      feature: "news",
      version: `news:${hash(items.map((i) => i.link).join("|"))}`,
      asOf: n.at,
      sources,
      facts: { berita: items.map((i, k) => ({ id: `n${k + 1}`, judul: i.title, sumber: i.source, waktu: wibTime(i.at), topik: i.topics, kode_saham: i.tickers })), status_sumber: n.sources },
      gaps: ["Hanya judul dan metadata yang tersedia; isi artikel tidak dibaca.", "Berita bisa tidak lengkap atau terlambat; sumber RSS tidak diverifikasi independen."],
    },
  };
}

export function buildDisclosure(text: string): Built {
  const t = text.trim();
  if (t.length < 80) return { ok: false, code: "input", message: "Tempelkan teks keterbukaan informasi minimal 80 karakter." };
  if (t.length > 8000) return { ok: false, code: "input", message: "Teks terlalu panjang (maksimal 8.000 karakter). Tempel bagian terpenting." };
  return {
    ok: true,
    ttlSec: 7 * 86_400,
    task: "Analisis teks keterbukaan informasi emiten ini: apa informasi materialnya (apa, siapa, kapan, berapa), jenisnya (aksi korporasi, kinerja, perubahan pengendali, litigasi, dll), dan apa implikasinya. Kutip hanya yang tertulis di teks.",
    packet: { feature: "disclosure", version: `disc:${hash(t)}`, asOf: null, sources: [{ id: "pengguna", label: "Teks yang ditempel pengguna (keaslian tidak diverifikasi)" }], facts: { teks_pengguna: t }, gaps: ["Keaslian dan kelengkapan teks tidak diverifikasi oleh sistem; rujuk dokumen resmi di idx.co.id.", "Tidak ada data harga/laporan keuangan emiten di paket ini."] },
  };
}

export function buildForensics(input: { t: Record<string, unknown>; p: Record<string, unknown>; mcap?: unknown }): Built {
  const toYear = (o: Record<string, unknown>): Year => Object.fromEntries(FIELDS.map(([k]) => [k, typeof o[k] === "number" ? (o[k] as number) : Number.NaN])) as unknown as Year;
  try {
    const t = toYear(input.t ?? {});
    const p = toYear(input.p ?? {});
    const mcap = typeof input.mcap === "number" && input.mcap > 0 ? input.mcap : undefined;
    const r = analyze(t, p, mcap);
    const keys = FIELDS.map(([k]) => k as YearKey);
    return {
      ok: true,
      ttlSec: 7 * 86_400,
      task: "Interpretasikan hasil forensik keuangan (Beneish, Altman, Piotroski, kualitas laba): anomali apa yang menonjol, mana yang wajar, dan apa yang perlu dicek di catatan laporan keuangan. Skor statistik bukan bukti kecurangan.",
      packet: {
        feature: "forensics",
        version: `for:${hash(JSON.stringify([t, p, mcap]))}`,
        asOf: null,
        sources: [{ id: "input", label: "Angka laporan keuangan yang dimasukkan pengguna (tidak diverifikasi)" }, { id: "hitung", label: "Perhitungan deterministik AQUANT CORE (Beneish 1999, Altman, Piotroski)" }],
        facts: { tahun_terbaru: Object.fromEntries(keys.map((k) => [k, t[k]])), tahun_sebelumnya: Object.fromEntries(keys.map((k) => [k, p[k]])), beneish: { m: r2(r.beneish.m), komponen: Object.fromEntries(Object.entries(r.beneish.parts).map(([k, v]) => [k, r2(v)])), vonis: r.beneish.verdict, peringatan: r.beneish.flags.map((f) => f.text) }, altman: { z_pp: r2(r.altman.zPrime2), zona_pp: r.altman.zone2, z: r2(r.altman.z), zona_z: r.altman.zone }, piotroski: { skor: r.piotroski.score, vonis: r.piotroski.verdict, sinyal: r.piotroski.signals.map((s) => `${s.pass ? "lulus" : "gagal"}: ${s.name}`) }, kualitas_laba: { cfo_per_laba: r2(r.quality.cfoToNi), akrual_per_aset: r2(r.quality.accruals) } },
        gaps: ["Angka diketik pengguna dan tidak diverifikasi terhadap laporan resmi.", "Model tidak cocok untuk bank/lembaga keuangan dan tidak memperhitungkan standar akuntansi atau peristiwa luar biasa."],
      },
    };
  } catch (e) {
    return { ok: false, code: "input", message: e instanceof Error ? e.message : "Input forensik tidak valid." };
  }
}

export async function buildVolume(): Promise<Built> {
  const d = await idxSource();
  if (!d) return noData;
  const sig = volumeSignals(d.rows).slice(0, 20);
  if (!sig.length) return { ok: false, code: "data", message: "Tidak ada saham dengan volume tak biasa saat ini." };
  const sm = await loadIdxIngest();
  const topF = sm ? [...sm.foreign].map((f) => ({ kode: f.code, net_lembar: f.buy - f.sell })).sort((a, b) => Math.abs(b.net_lembar) - Math.abs(a.net_lembar)).slice(0, 15) : [];
  const topB = sm ? [...sm.brokers].sort((a, b) => b.value - a.value).slice(0, 10).map((b) => ({ kode_broker: b.id, nama: b.name, nilai_transaksi_rp: b.value })) : [];
  return {
    ok: true,
    ttlSec: 3 * 3600,
    task: "Interpretasikan daftar saham volume tak biasa ini. INGAT: ini hanya proksi dari volume relatif, bukan data broker atau asing; jangan menyimpulkan akumulasi atau distribusi oleh pihak tertentu.",
    packet: { feature: "volume", version: await marketVersion(), asOf: d.at, sources: [d.src], facts: { sinyal_volume: sig.map((s) => ({ kode: s.code, volume_relatif: r2(s.rvol), nilai_transaksi_rp: s.value, perubahan_persen: r2(s.ch), pola: s.label })), ...(sm ? { tanggal_data_idx: sm.date, net_asing_terbesar_lembar: topF, broker_teraktif_nilai: topB } : {}) }, gaps: [...GAPS_MARKET, sm ? "Broker summary PER SAHAM tidak tersedia: data broker hanya total per anggota bursa, bukan siapa membeli saham tertentu. Arus asing dalam lembar saham, bukan nilai." : "Data broker summary dan arus asing TIDAK tersedia: tidak bisa menyimpulkan siapa yang membeli atau menjual."] },
  };
}

export async function buildSector(): Promise<Built> {
  const d = await idxSource();
  if (!d) return noData;
  const stats = sectorStats(d.rows);
  return {
    ok: true,
    ttlSec: 6 * 3600,
    task: "Bandingkan kinerja dan valuasi sektor IDX: sektor terkuat dan terlemah, rotasi yang terlihat, dan sektor yang valuasinya menonjol. Prospek adalah interpretasi/prediksi, bukan fakta.",
    packet: { feature: "sector", version: await marketVersion(), asOf: d.at, sources: [d.src], facts: { sektor: stats.map((s) => ({ nama: s.sector, emiten: s.count, market_cap_rp: s.mcap, perubahan_hari_berbobot_persen: r2(s.chW), median_1_bulan_persen: r2(s.m1), median_3_bulan_persen: r2(s.m3), median_ytd_persen: r2(s.ytd), breadth_naik_persen: r2(s.breadth), per_median: r2(s.pe), pbv_median: r2(s.pb), skor_relatif: s.rs, fase: s.phase })) }, gaps: [...GAPS_MARKET, "Tidak ada data makro, laba sektor, atau proyeksi analis."] },
  };
}

export async function buildOpportunity(): Promise<Built> {
  const d = await idxSource();
  if (!d) return noData;
  const list = opportunities(d.rows).slice(0, 15);
  if (!list.length) return { ok: false, code: "data", message: "Tidak ada kandidat yang memenuhi kriteria saat ini." };
  return {
    ok: true,
    ttlSec: 6 * 3600,
    task: "Jelaskan kandidat peluang berikut: mengapa tiap saham lolos kriteria sistem, apa risikonya, dan mana yang perlu dicek lebih dalam. Ini penyaring untuk riset, bukan rekomendasi.",
    packet: { feature: "opportunity", version: await marketVersion(), asOf: d.at, sources: [d.src], facts: { kriteria: "likuiditas >= Rp2 miliar/hari, market cap >= Rp1 triliun; skor dari value, momentum, dividen, RSI", kandidat: list.map((o) => ({ kode: o.code, sektor: o.sector, skor: o.score, label: o.tags, alasan: o.reasons, risiko: o.risks })) }, gaps: [...GAPS_MARKET, "Skor tidak memakai kualitas laba, utang, atau prospek bisnis."] },
  };
}

export async function marketFacts(rows: IdxRow[]) {
  const liquid = rows.filter((r) => (r.value ?? 0) >= 2e9 && r.ch != null);
  const up = rows.filter((r) => (r.ch ?? 0) > 0).length;
  const down = rows.filter((r) => (r.ch ?? 0) < 0).length;
  const flat = rows.filter((r) => r.ch === 0).length;
  const stats = sectorStats(rows).filter((s) => s.chW != null);
  const byCh = [...stats].sort((a, b) => b.chW! - a.chW!);
  const pick = (r: IdxRow) => ({ kode: r.code, perubahan_persen: r2(r.ch), nilai_transaksi_rp: r.value });
  const prev = await latestClose();
  return {
    jumlah_saham: rows.length,
    naik: up,
    turun: down,
    tetap: flat,
    total_nilai_transaksi_rp: rows.reduce((a, r) => a + (r.value ?? 0), 0),
    top_naik_likuid: [...liquid].sort((a, b) => b.ch! - a.ch!).slice(0, 5).map(pick),
    top_turun_likuid: [...liquid].sort((a, b) => a.ch! - b.ch!).slice(0, 5).map(pick),
    sektor_terkuat_hari_ini: byCh.slice(0, 3).map((s) => ({ nama: s.sector, perubahan_berbobot_persen: r2(s.chW) })),
    sektor_terlemah_hari_ini: byCh.slice(-3).reverse().map((s) => ({ nama: s.sector, perubahan_berbobot_persen: r2(s.chW) })),
    penutupan_tersimpan_terakhir: prev ? { tanggal: prev.date, naik: prev.rows.filter((r) => (r[2] ?? 0) > 0).length, turun: prev.rows.filter((r) => (r[2] ?? 0) < 0).length } : null,
  };
}

export async function buildBrief(): Promise<Built> {
  const d = await idxSource();
  if (!d) return noData;
  const news = await stockNews(KNOWN).catch(() => null);
  const items = (news?.items ?? []).slice(0, 6);
  const sources: Source[] = [d.src, ...items.map((i, k) => ({ id: `n${k + 1}`, label: `${i.source}: ${i.title}`, at: i.at, url: i.link }))];
  const mf = await marketFacts(d.rows);
  const g = await loadGlobalMarket();
  if (g) sources.push(globalSource(g.at));
  const date = wibDate(d.at);
  return {
    ok: true,
    ttlSec: 20 * 3600,
    task: `Buat Market Brief pasar saham Indonesia untuk ${date}: kondisi umum (naik/turun), sektor yang memimpin dan tertinggal, saham yang menonjol, IHSG dan pasar global bila datanya ada, dan tema berita. Tutup dengan apa yang perlu dipantau besok (prediksi, bersyarat).`,
    packet: { feature: "brief", version: await marketVersion(), asOf: d.at, sources, facts: { tanggal: date, pasar: mf, indeks_dan_global: g?.quotes ?? null, berita: items.map((i, k) => ({ id: `n${k + 1}`, judul: i.title, sumber: i.source, topik: i.topics })) }, gaps: g ? GAPS_MARKET : [...GAPS_MARKET, "Data IHSG dan pasar global gagal dimuat."] },
  };
}

export type CorpInput = { jenis?: unknown; kode?: unknown; teks?: unknown; nilai?: unknown };
export async function buildCorpAction(i: CorpInput): Promise<Built> {
  const jenis = String(i.jenis ?? "");
  const v = (typeof i.nilai === "object" && i.nilai ? i.nilai : {}) as Record<string, unknown>;
  const num = (k: string) => (typeof v[k] === "number" ? (v[k] as number) : Number.NaN);
  const opt = (k: string) => (typeof v[k] === "number" ? (v[k] as number) : undefined);
  let hasil: Record<string, unknown>;
  try {
    switch (jenis) {
      case "dividen": { const r = CA.dividend(num("dps"), num("harga")); hasil = { yield_persen: r2(r.yieldPct), harga_ex_teoretis: r2(r.exAdjustedPrice) }; break; }
      case "rights": { const r = CA.rightsIssue(num("saham_lama"), num("saham_baru"), num("harga_tebus"), num("harga_cum")); hasil = { terp: r2(r.terp), dilusi_persen: r2(r.dilutionPct), nilai_teoretis_hak: r2(r.rightValue), diskon_tebus_vs_cum_persen: r2(r.discountToCumPct) }; break; }
      case "buyback": { const r = CA.buyback(num("anggaran"), num("harga_rata2"), opt("saham_beredar")); hasil = { saham_dibeli: Math.round(r.shares), persen_dari_beredar: r2(r.pctOfOutstanding) }; break; }
      case "split": { const r = CA.stockSplit(num("rasio"), num("harga"), opt("saham_beredar")); hasil = { harga_baru: r2(r.newPrice), saham_baru: r.newShares == null ? null : Math.round(r.newShares) }; break; }
      case "ipo": { const r = CA.ipo(num("harga_penawaran"), num("saham_ditawarkan"), num("total_saham_setelah")); hasil = { dana_diperoleh_rp: Math.round(r.proceeds), porsi_ditawarkan_persen: r2(r.offeredPct), market_cap_saat_ipo_rp: Math.round(r.marketCap) }; break; }
      default: return { ok: false, code: "input", message: "Jenis aksi korporasi tidak dikenal." };
    }
  } catch (e) {
    return { ok: false, code: "input", message: e instanceof Error ? e.message : "Input tidak valid." };
  }
  const teks = typeof i.teks === "string" ? i.teks.trim().slice(0, 4000) : "";
  const sources: Source[] = [{ id: "hitung", label: "Perhitungan deterministik AQUANT CORE dari angka input pengguna" }, { id: "pengguna", label: "Angka dan teks yang dimasukkan pengguna (tidak diverifikasi)" }];
  let konteks: unknown = null;
  const kode = typeof i.kode === "string" ? i.kode.trim().toUpperCase() : "";
  if (kode) {
    const d = await idxSource();
    const f = d ? await stockFacts(kode, d.rows, false) : null;
    if (d && f) { sources.push(d.src); konteks = { kode: f.kode, harga: f.harga, per: f.valuasi.per, pbv: f.valuasi.pbv, dividen_yield_persen: f.valuasi.dividen_yield_persen, market_cap_rp: f.valuasi.market_cap_rp }; }
  }
  return {
    ok: true,
    ttlSec: 7 * 86_400,
    task: `Analisis dampak aksi korporasi (${jenis}) terhadap pemegang saham: dilusi, nilai teoretis, dan hal yang perlu dicek. Gunakan hanya angka hasil perhitungan.`,
    packet: { feature: "corpaction", version: `ca:${hash(JSON.stringify([jenis, v, teks, kode]))}`, asOf: null, sources, facts: { jenis, input: v, hasil_perhitungan: hasil, teks_pengguna: teks || null, konteks_saham: konteks }, gaps: ["Syarat, jadwal, dan persetujuan RUPS tidak diverifikasi; rujuk keterbukaan informasi resmi emiten.", "Efek pajak dan biaya transaksi tidak dihitung."] },
  };
}

export async function buildChat(q: string): Promise<Built> {
  const question = q.trim();
  if (question.length < 5) return { ok: false, code: "input", message: "Tulis pertanyaan minimal 5 karakter." };
  if (question.length > 500) return { ok: false, code: "input", message: "Pertanyaan maksimal 500 karakter." };
  const d = await idxSource();
  if (!d) return noData;
  const codes = [...new Set([...question.matchAll(/\b([A-Z]{4})\b/g)].map((m) => m[1]).filter((c) => KNOWN.has(c)))].slice(0, 3);
  const stocks = (await Promise.all(codes.map((c) => stockFacts(c, d.rows, true)))).filter(Boolean);
  const g = await loadGlobalMarket();
  const facts: Record<string, unknown> = { pertanyaan: question, saham_disebut: stocks, pasar: await marketFacts(d.rows), indeks_dan_global: g?.quotes ?? null };
  if (!stocks.length) facts.catatan = "Tidak ada kode saham yang dikenali dalam pertanyaan; jawaban hanya dari ringkasan pasar.";
  return {
    ok: true,
    ttlSec: 6 * 3600,
    task: "Jawab pertanyaan pengguna HANYA berdasarkan paket data. Bila pertanyaan butuh data yang tidak ada (laporan keuangan, berita spesifik, prediksi harga), katakan itu di celah_data dan jangan menebak.",
    packet: { feature: "chat", version: `${await marketVersion()}|q:${hash(question)}`, asOf: d.at, sources: g ? [d.src, globalSource(g.at)] : [d.src], facts, gaps: [...GAPS_MARKET, "Asisten hanya mengetahui data pada paket ini, bukan seluruh internet."] },
  };
}

/** Paket kripto: verdict terpadu (aturan sistem) beserta bahan dari mesin teknikal dan quant. AI hanya menjelaskan, tidak boleh mengubah verdict. */
export async function buildCrypto(coinIn: string): Promise<Built> {
  const coin = coinIn.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/USDT$/, "");
  if (!/^[A-Z0-9]{1,15}$/.test(coin)) return { ok: false, code: "input", message: "Koin tidak valid." };
  let d;
  try {
    d = await coinConsensus(coin);
  } catch {
    return { ok: false, code: "data", message: "Data pasar koin ini belum bisa dimuat." };
  }
  if (!d.tech && !d.quant) return { ok: false, code: "data", message: "Kedua mesin analisis tidak tersedia; analisis tidak dibuat." };
  const c = d.consensus;
  const sources: Source[] = [{ id: "verdict", label: "Verdict terpadu AQUANT (aturan deterministik atas dua mesin)", at: d.at }];
  if (d.tech) sources.push({ id: "teknikal", label: `Mesin teknikal AQUANT: candle ${d.tech.source} 15m/1h/4h/1d`, at: d.at });
  if (d.quant) sources.push({ id: "quant", label: "Mesin Quant AQUANT: histori harian, faktor, kalibrasi probabilitas historis", at: d.at });
  // Angka yang berubah tiap tick (harga, entry, TP) sengaja tidak dimasukkan agar cache berlaku antarpengguna.
  const facts = {
    koin: coin,
    verdict_terpadu: { final: c.final, status: c.status, tingkat: c.grade, condong: c.lean, keyakinan_gabungan: c.confidence, judul: c.headline, konflik: c.conflict, alasan: c.reasons, konteks_pasar: c.context ? { arah_dinilai: c.context.dir, sikap: c.context.stance, catatan: c.context.note, faktor: c.context.factors.map((f) => ({ nama: f.name, sikap: f.stance, isi: f.text, sumber: f.source })), skenario_alternatif: c.context.alternative, batal_bila: c.context.invalidation } : null, tindakan: c.actions, peringatan: c.caveats },
    teknikal: d.tech ? { keputusan: d.tech.decision, confidence: d.tech.confidence, validitas: d.tech.validity, skor_gabungan: r2(d.tech.score), skor_per_timeframe: d.tech.tfs, funding_persen: d.tech.derivatives ? r2(d.tech.derivatives.fundingPct) : null, jarak_stop_persen: d.tech.levels ? r2(d.tech.levels.riskPct) : null, horizon: "15 menit sampai 1 hari (timing)" } : null,
    quant: d.quant ? { keputusan: d.quant.decision, tingkat_bukti: d.quant.evidenceLevel, batas_bawah_winrate_persen: d.quant.confidence, skor_komposit: r2(d.quant.composite), rezim_volatilitas: d.quant.regime, horizon_hari: d.quant.horizonDays, win_rate_terkalibrasi: d.quant.win ? { win_rate: r2(d.quant.win.rate), ci95_bawah: r2(d.quant.win.ciLow), ci95_atas: r2(d.quant.win.ciHigh), expectancy: r2(d.quant.win.expectancy), n: d.quant.win.n, n_efektif: d.quant.win.nEff } : null, jarak_stop_persen: d.quant.levels ? r2(d.quant.levels.slPct) : null, risiko_per_trade_persen_ekuitas: d.quant.sizing ? r2(d.quant.sizing.riskPctEquity) : null } : null,
    galat_mesin: d.errors,
  };
  const hourBucket = Math.floor(d.at / 3_600_000);
  return {
    ok: true,
    ttlSec: 3600,
    task: `Jelaskan verdict terpadu ${coin}. Verdict final (verdict_terpadu.final) SUDAH ditentukan aturan sistem dan TIDAK boleh diubah, dibantah, atau diganti dengan rekomendasi lain. Tugas Anda: (1) jelaskan mengapa mesin teknikal (timing 15m–1d) dan mesin quant (edge ${d.quant?.horizonDays ?? 5} hari) sampai pada arah masing-masing; (2) bila bertentangan atau sebagian, jelaskan bahwa keduanya mengukur horizon berbeda dan apa yang perlu terjadi agar selaras; (3) sebutkan syarat yang akan mengubah verdict. Jangan menambahkan level harga atau angka baru, dan jangan menyebut perintah beli atau jual.`,
    packet: { feature: "crypto", version: `crypto:${coin}:${c.final}:${c.status}:${d.tech?.decision ?? "-"}:${d.quant?.decision ?? "-"}:${d.quant?.evidenceLevel ?? "-"}:${hourBucket}`, asOf: d.at, sources, facts, gaps: ["Harga dan candle dari API publik bursa (Binance Futures, OKX cadangan); bisa tertunda atau berbeda dari bursa lain.", "Tidak ada data on-chain, whale, atau likuidasi di paket ini.", "Probabilitas quant dikalibrasi dari histori sinyal serupa dan bukan jaminan; verdict bukan nasihat keuangan."] },
  };
}
