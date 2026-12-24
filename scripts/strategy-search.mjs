// Pencarian 10.000 percobaan strategi saham IDX, dengan aturan ketat anti-overfitting.
// Alur: (1) unduh harga nyata, (2) bagi waktu: PENCARIAN 60% | jeda 10 hari | SIMPANAN 40%,
// (3) uji 10.000 kombinasi hanya di PENCARIAN, (4) koreksi banyak uji (Bonferroni + FDR),
// (5) uji yang lolos SATU KALI di SIMPANAN, (6) lapor jujur, termasuk bila tidak ada yang lolos.
import { writeFileSync } from "node:fs";

const TICKERS = "BBCA BBRI BMRI BBNI TLKM ASII UNVR ICBP INDF KLBF GGRM HMSP SMGR CPIN ADRO PTBA ITMG ANTM INCO MDKA TINS BRPT TPIA ESSA PGAS AKRA MNCN SCMA EXCL ISAT TOWR TBIG JSMR WIKA PTPP ADHI BSDE CTRA SMRA PWON LPKR MAPI ACES ERAA INKP TKIM AALI LSIP SSMS UNTR HRUM INDY BUMI MEDC ELSA BTPS BNGA PNBN BDMN MEGA ARTO BRIS EMTK MYOR SIDO ULTJ AMRT".split(" ");
const TRIALS = 10000, COST = 0.005, SEARCH_FRAC = 0.6, EMBARGO = 10, MIN_TRADES = 150, ALPHA = 0.05;
const LOOK = [20, 40, 60, 90, 126, 180], MOMT = [null, 0, 0.1, 0.2, 0.3], RSIC = [null, "<30", "<40", ">50", ">60"], SMAF = [null, 50, 100, 200], VOLM = [null, 1.5, 2, 3], HOLD = [5, 10, 20, 40], STOP = [null, 0.05, 0.07, 0.1];

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const normCdf = (z) => { const t = 1 / (1 + 0.2316419 * Math.abs(z)); const d = 0.3989423 * Math.exp(-z * z / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
const p2 = (t) => 2 * (1 - normCdf(Math.abs(t)));

async function load(code) {
  if (process.env.SYNTH) { const r = rng([...code].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7)); const t = [], c = [], v = []; let x = 1000; for (let i = 0; i < 2500; i++) { x *= 1 + (r() - 0.5) * 0.04; t.push(1.4e9 + i * 86400 * 1.4); c.push(x); v.push(1e6 * (0.5 + r())); } return { code, t, c, v }; }
  for (let k = 0; k < 3; k++) {
    try {
      const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${code}.JK?range=10y&interval=1d`, { headers: { "user-agent": "Mozilla/5.0 (compatible; AQUANT-research/1.0)" } });
      if (!r.ok) throw new Error(String(r.status));
      const j = (await r.json()).chart.result[0], q = j.indicators.quote[0], adj = j.indicators.adjclose?.[0]?.adjclose ?? q.close;
      const t = [], c = [], v = [];
      j.timestamp.forEach((ts, i) => { if (adj[i] > 0 && q.volume[i] != null) { t.push(ts); c.push(adj[i]); v.push(q.volume[i]); } });
      return t.length > 600 ? { code, t, c, v } : null;
    } catch { await new Promise((r) => setTimeout(r, 1500)); }
  }
  return null;
}

const sma = (a, n) => { const o = new Array(a.length).fill(NaN); let s = 0; for (let i = 0; i < a.length; i++) { s += a[i]; if (i >= n) s -= a[i - n]; if (i >= n - 1) o[i] = s / n; } return o; };
function rsi14(c) { const o = new Array(c.length).fill(NaN); let g = 0, l = 0; for (let i = 1; i < c.length; i++) { const d = c[i] - c[i - 1]; const G = Math.max(d, 0), L = Math.max(-d, 0); if (i <= 14) { g += G; l += L; if (i === 14) { g /= 14; l /= 14; o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } } else { g = (g * 13 + G) / 14; l = (l * 13 + L) / 14; o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } } return o; }

function prep(s) {
  const n = s.c.length;
  const mom = {}; for (const L of LOOK) mom[L] = s.c.map((x, i) => (i >= L ? x / s.c[i - L] - 1 : NaN));
  const sm = {}; for (const m of [50, 100, 200]) sm[m] = sma(s.c, m);
  const vr = sma(s.v, 20).map((m, i) => (m > 0 ? s.v[i] / m : NaN));
  // return maju: masuk di penutupan hari i+1, keluar sesuai tahan/stop. fwd[h][st][i] (indeks sinyal i)
  const fwd = {};
  for (const h of HOLD) for (const st of STOP) {
    const arr = new Float64Array(n).fill(NaN);
    for (let i = 0; i + 1 + h < n; i++) {
      const e = s.c[i + 1]; let ex = s.c[i + 1 + h];
      if (st) for (let k = i + 2; k <= i + 1 + h; k++) if (s.c[k] <= e * (1 - st)) { ex = s.c[k]; break; }
      arr[i] = ex / e - 1 - COST;
    }
    fwd[`${h}|${st}`] = arr;
  }
  return { ...s, n, mom, sm, vr, rsi: rsi14(s.c), fwd };
}

const week = (ts) => Math.floor(ts / 604800);
function evalCombo(P, g, lo, hi, base) {
  const key = `${g.h}|${g.st}`, cl = new Map(); let n = 0, sum = 0;
  const th = g.rc ? +g.rc.slice(1) : 0;
  for (const s of P) {
    const f = s.fwd[key], m = s.mom[g.L], sm = g.sma ? s.sm[g.sma] : null;
    for (let i = 200; i < s.n - 1; i++) {
      const ts = s.t[i]; if (ts < lo || ts >= hi) continue;
      const r = f[i]; if (r !== r) continue;
      if (!(m[i] === m[i])) continue; if (g.mt != null && !(m[i] > g.mt)) continue;
      if (sm && !(s.c[i] > sm[i])) continue;
      if (g.vm && !(s.vr[i] > g.vm)) continue;
      if (g.rc) { const R = s.rsi[i]; if (!(R === R)) continue; if (g.rc[0] === "<" ? !(R < th) : !(R > th)) continue; }
      const x = r - base[key]; n++; sum += x;
      const w = week(ts), c = cl.get(w); if (c) { c[0] += x; c[1]++; } else cl.set(w, [x, 1]);
    }
  }
  if (n < 30) return { n, mean: 0, t: 0, p: 1 };
  const mean = sum / n; let v = 0; for (const [S, k] of cl.values()) v += (S - mean * k) ** 2;
  const se = Math.sqrt(v) / n, t = se > 0 ? mean / se : 0;
  return { n, mean, t, p: p2(t), weeks: cl.size };
}
function baseline(P, lo, hi) {
  const out = {};
  for (const h of HOLD) for (const st of STOP) { const key = `${h}|${st}`; let n = 0, s = 0; for (const p of P) { const f = p.fwd[key]; for (let i = 200; i < p.n - 1; i++) { const ts = p.t[i]; if (ts < lo || ts >= hi || f[i] !== f[i]) continue; n++; s += f[i]; } } out[key] = n ? s / n : 0; }
  return out;
}
const label = (g) => `mom${g.L}d${g.mt == null ? "" : ">" + g.mt * 100 + "%"}${g.rc ? " RSI" + g.rc : ""}${g.sma ? " >SMA" + g.sma : ""}${g.vm ? " vol>" + g.vm + "x" : ""} | tahan ${g.h}h${g.st ? " stop " + g.st * 100 + "%" : ""}`;

const raw = (await Promise.all(TICKERS.map(load))).filter(Boolean);
console.log(`data: ${raw.length}/${TICKERS.length} saham berhasil diunduh`);
if (raw.length < 40) { console.error("data kurang dari 40 saham; berhenti tanpa hasil"); process.exit(1); }
const P = raw.map(prep);
const tAll = P.flatMap((s) => [s.t[200], s.t[s.n - 1]]), t0 = Math.min(...tAll), t1 = Math.max(...P.map((s) => s.t[s.n - 1]));
const cut = t0 + (t1 - t0) * SEARCH_FRAC, hoStart = cut + EMBARGO * 86400;
const iso = (x) => new Date(x * 1000).toISOString().slice(0, 10);
console.log(`PENCARIAN ${iso(t0)} s/d ${iso(cut)} | SIMPANAN ${iso(hoStart)} s/d ${iso(t1)}`);

const R = rng(20261224), seen = new Set(), combos = [];
const pick = (a) => a[Math.floor(R() * a.length)];
let guard = 0;
while (combos.length < TRIALS && guard++ < 1e6) {
  const g = { L: pick(LOOK), mt: pick(MOMT), rc: pick(RSIC), sma: pick(SMAF), vm: pick(VOLM), h: pick(HOLD), st: pick(STOP) };
  const k = JSON.stringify(g); if (!seen.has(k)) { seen.add(k); combos.push(g); }
}
const baseS = baseline(P, t0, cut), baseH = baseline(P, hoStart, t1 + 1);
const res = combos.map((g) => ({ g, ...evalCombo(P, g, t0, cut, baseS) }));
const valid = res.filter((r) => r.n >= MIN_TRADES);
console.log(`percobaan: ${combos.length}, cukup transaksi (>=${MIN_TRADES}): ${valid.length}`);
const bonf = ALPHA / combos.length;
// FDR Benjamini-Hochberg pada semua percobaan (p=1 untuk yang transaksinya kurang)
const sorted = res.map((r) => (r.n >= MIN_TRADES && r.mean > 0 ? r.p : 1)).sort((a, b) => a - b);
let kmax = 0; sorted.forEach((p, i) => { if (p <= (ALPHA * (i + 1)) / sorted.length) kmax = i + 1; });
const fdrCut = kmax ? sorted[kmax - 1] : 0;
const cand = valid.filter((r) => r.mean > 0 && r.p <= fdrCut).sort((a, b) => a.p - b.p);
const best = [...valid].sort((a, b) => b.t - a.t).slice(0, 5);
console.log(`lolos koreksi FDR 5% di data pencarian: ${cand.length} (Bonferroni murni: ${valid.filter((r) => r.mean > 0 && r.p <= bonf).length})`);
// Uji SATU KALI di simpanan. Koreksi Bonferroni sebanyak kandidat (maks 20 teratas).
const top = cand.slice(0, 20), aH = ALPHA / Math.max(top.length, 1);
const hold = top.map((r) => ({ label: label(r.g), g: r.g, search: { n: r.n, excessPct: +(r.mean * 100).toFixed(3), t: +r.t.toFixed(2), p: r.p }, ho: evalCombo(P, r.g, hoStart, t1 + 1, baseH) }));
const winners = hold.filter((h) => h.ho.n >= 40 && h.ho.mean > 0 && h.ho.p <= aH);
const summary = {
  dibuat: new Date().toISOString(), saham: raw.length, percobaan: combos.length, cukupTransaksi: valid.length,
  periode: { pencarian: [iso(t0), iso(cut)], simpanan: [iso(hoStart), iso(t1)] }, biayaBolakBalik: COST,
  lolosFDRPencarian: cand.length, diujiDiSimpanan: top.length, ambangSimpanan: aH, pemenang: winners.length,
  kesimpulan: winners.length ? "Ada strategi yang bertahan di data simpanan. Tetap bukan jaminan; pantau forward test." : "TIDAK ADA strategi yang bertahan di data simpanan. Tidak ada edge yang terbukti dari pencarian ini.",
  pemenangDetail: winners.map((w) => ({ label: w.label, pencarian: w.search, simpanan: { n: w.ho.n, excessPct: +(w.ho.mean * 100).toFixed(3), t: +w.ho.t.toFixed(2), p: w.ho.p } })),
  semuaKandidat: hold.map((w) => ({ label: w.label, pencarian: w.search, simpanan: { n: w.ho.n, excessPct: +(w.ho.mean * 100).toFixed(3), t: +w.ho.t.toFixed(2), p: w.ho.p } })),
  terbaikDiPencarianTanpaKoreksi: best.map((b) => ({ label: label(b.g), n: b.n, excessPct: +(b.mean * 100).toFixed(3), t: +b.t.toFixed(2) })),
  catatan: "Excess = rata-rata return bersih per transaksi dikurangi rata-rata semua hari yang sama (pembanding). Universe 70 saham besar saat ini: bias penyintas. Eksekusi di penutupan hari berikutnya.",
};
writeFileSync("strategy-search-result.json", JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
