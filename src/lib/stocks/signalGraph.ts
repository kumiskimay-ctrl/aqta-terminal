/**
 * Signal Graph per emiten (murni, deterministik): hubungan antar entitas dengan label bukti.
 *  - "verified"    : fakta dari sumber resmi/berdokumen (pemilik KSEI, anak usaha IDX, sektor, keterbukaan informasi, arus asing IDX)
 *  - "statistical" : hubungan terukur dari data historis (korelasi, lead-lag) dengan ukuran sampel dan uji; BUKAN kausalitas
 *  - "hypothesis"  : tafsir berbasis aturan yang bisa dibantah; selalu disertai syarat pembatalnya
 * Setiap koneksi wajib punya sumber, waktu, metode, dan kualitas.
 */
export type EdgeKind = "verified" | "statistical" | "hypothesis";
export type NodeType = "company" | "investor" | "sector" | "disclosure" | "flow" | "peer" | "group";
export interface GNode { id: string; type: NodeType; label: string }
export interface GEdge { id: string; from: string; to: string; kind: EdgeKind; label: string; evidence: string; source: string; asOf: string; method: string; quality: "tinggi" | "sedang" | "rendah"; href?: string }
export interface Signal { id: string; name: string; dir: 1 | -1 | 0; evidence: string; source: string }
export interface Dossier {
  code: string; name: string; sector: string | null; asOf: number;
  nodes: GNode[]; edges: GEdge[]; signals: Signal[];
  convergence: { label: "searah positif" | "searah negatif" | "campuran" | "data kurang"; pos: number; neg: number; neutral: number };
  contradictions: string[]; invalidation: string[]; changes: string[];
  timeline: { at: number; text: string; kind: EdgeKind }[]; gaps: string[];
}

export interface PeerStat { code: string; corr: number; n: number; z: number; sig: boolean; lag: { dir: "peer→saham" | "saham→peer"; r: number; sig: boolean } | null }
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
function pearson(a: number[], b: number[]) { const ma = mean(a), mb = mean(b); let s = 0, x = 0, y = 0; for (let i = 0; i < a.length; i++) { s += (a[i] - ma) * (b[i] - mb); x += (a[i] - ma) ** 2; y += (b[i] - mb) ** 2; } return x > 0 && y > 0 ? s / Math.sqrt(x * y) : NaN; }

/**
 * Korelasi return harian 250 hari terakhir terhadap seluruh peer, plus lead-lag 1 hari.
 * Batas signifikan memakai koreksi Bonferroni untuk jumlah peer×(1+2 lag), jadi hanya hubungan yang kuat yang diberi label signifikan.
 */
export function peerStats(target: { t: number[]; adj: number[] }, peers: { code: string; t: number[]; adj: number[] }[], window = 250): PeerStat[] {
  const tr = new Map<number, number>();
  for (let i = 1; i < target.t.length; i++) tr.set(target.t[i], target.adj[i] / target.adj[i - 1] - 1);
  const dates = [...tr.keys()].sort((a, b) => a - b).slice(-window);
  const tests = Math.max(1, peers.length * 3);
  const zCrit = Math.sqrt(2) * erfInv(1 - 2 * (0.05 / tests / 2)); // dua sisi
  const out: PeerStat[] = [];
  for (const p of peers) {
    const pr = new Map<number, number>();
    for (let i = 1; i < p.t.length; i++) pr.set(p.t[i], p.adj[i] / p.adj[i - 1] - 1);
    const a: number[] = [], b: number[] = [], bl: number[] = [], al: number[] = [], at: number[] = [], bt: number[] = [];
    dates.forEach((d, j) => {
      const x = tr.get(d), y = pr.get(d);
      if (x == null || y == null || !Number.isFinite(x) || !Number.isFinite(y)) return;
      a.push(x); b.push(y);
      const prev = dates[j - 1];
      const yl = prev != null ? pr.get(prev) : undefined, xl = prev != null ? tr.get(prev) : undefined;
      if (yl != null && Number.isFinite(yl)) { at.push(x); bl.push(yl); }
      if (xl != null && Number.isFinite(xl)) { bt.push(y); al.push(xl); }
    });
    if (a.length < 120) continue;
    const c = pearson(a, b);
    if (!Number.isFinite(c)) continue;
    const n = a.length, se = 1 / Math.sqrt(n);
    const l1 = at.length > 100 ? pearson(at, bl) : NaN, l2 = bt.length > 100 ? pearson(bt, al) : NaN;
    const best = Math.abs(l1) >= Math.abs(l2) ? { dir: "peer→saham" as const, r: l1 } : { dir: "saham→peer" as const, r: l2 };
    out.push({ code: p.code, corr: c, n, z: c / se, sig: Math.abs(c / se) >= zCrit, lag: Number.isFinite(best.r) ? { ...best, sig: Math.abs(best.r / se) >= zCrit } : null });
  }
  return out.sort((x, y) => y.corr - x.corr);
}
function erfInv(x: number): number { const a = 0.147, ln = Math.log(1 - x * x), t = 2 / (Math.PI * a) + ln / 2; return Math.sign(x) * Math.sqrt(Math.sqrt(t * t - ln / a) - t); }

export interface DossierInput {
  code: string; name: string; sector: string | null; asOf: number; price: number | null;
  owners: { date: string; holders: { i: string; s: string; pct: number | null; delta: number | null }[] } | null;
  group: { parents: { code: string; pct: number | null }[]; children: { code: string; pct: number | null }[]; anak: number } | null;
  flow: { net5: number; net10: number; last: string | null } | null;
  disclosures: { title: string; link: string; at: number }[];
  quant: { sma50: number | null; sma200: number | null; price: number; ret: { w1: number | null; m1: number | null; m3: number | null }; rsi14: number | null; score: number | null; support: number | null; resistance: number | null; volRatio: number | null } | null;
  valuation: { mid: number | null; upside: number | null } | null;
  forensics: { bad: number; warn: number } | null;
  lab: { regime: string; trend: string } | null;
  peers: PeerStat[] | null;
}
const fmt = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 0 });
const pct = (x: number | null | undefined) => (x == null ? "n/a" : `${(x * 100).toFixed(1)}%`);

export function buildDossier(i: DossierInput): Dossier {
  const nodes: GNode[] = [{ id: i.code, type: "company", label: i.code }];
  const edges: GEdge[] = [];
  const addNode = (n: GNode) => { if (!nodes.some((x) => x.id === n.id)) nodes.push(n); };
  const gaps: string[] = [];
  const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  if (i.sector) { addNode({ id: `sek:${i.sector}`, type: "sector", label: i.sector }); edges.push({ id: "sek", from: i.code, to: `sek:${i.sector}`, kind: "verified", label: "Anggota sektor", evidence: `${i.code} diklasifikasikan di sektor ${i.sector}`, source: "Screener TradingView (tidak resmi)", asOf: day(i.asOf), method: "klasifikasi sumber", quality: "sedang", href: "/stocks?tab=sektor" }); }
  if (i.owners) i.owners.holders.slice(0, 6).forEach((h, k) => {
    addNode({ id: `inv:${h.i}`, type: "investor", label: h.i.slice(0, 26) });
    edges.push({ id: `own${k}`, from: `inv:${h.i}`, to: i.code, kind: "verified", label: `Pemegang ${pct((h.pct ?? 0) / 100)}`, evidence: `${h.i} (${h.s === "A" ? "asing" : h.s === "L" ? "lokal" : "status tidak diketahui"}) memegang ${h.pct ?? "?"}%${h.delta ? `, perubahan ${h.delta > 0 ? "+" : ""}${fmt(h.delta)} lembar dari hari sebelumnya` : ""}`, source: "KSEI melalui idx.co.id (resmi, hanya >5% tanpa warkat)", asOf: i.owners!.date, method: "daftar pemegang resmi", quality: "tinggi", href: "/stocks?tab=pemilik" });
  }); else gaps.push("Data pemegang >5% belum tersedia untuk emiten ini.");
  if (i.group) {
    i.group.parents.forEach((p) => { addNode({ id: `grp:${p.code}`, type: "group", label: p.code }); edges.push({ id: `par${p.code}`, from: `grp:${p.code}`, to: i.code, kind: "verified", label: `Induk${p.pct != null ? ` ${p.pct}%` : ""}`, evidence: `${p.code} tercatat sebagai pemilik ${i.code}`, source: "Profil emiten idx.co.id (resmi)", asOf: day(i.asOf), method: "pencocokan nama anak usaha dengan daftar emiten", quality: "sedang", href: `/stocks?tab=grup` }); });
    i.group.children.slice(0, 6).forEach((c) => { addNode({ id: `grp:${c.code}`, type: "group", label: c.code }); edges.push({ id: `chi${c.code}`, from: i.code, to: `grp:${c.code}`, kind: "verified", label: `Anak${c.pct != null ? ` ${c.pct}%` : ""}`, evidence: `${i.code} memiliki ${c.code}${c.pct != null ? ` (${c.pct}%)` : ""}`, source: "Profil emiten idx.co.id (resmi)", asOf: day(i.asOf), method: "pencocokan nama anak usaha dengan daftar emiten", quality: "sedang", href: `/stocks?tab=grup` }); });
  }
  if (i.flow) { addNode({ id: "asing", type: "flow", label: "Investor asing" }); edges.push({ id: "flow", from: "asing", to: i.code, kind: "verified", label: `Net 5h ${i.flow.net5 > 0 ? "+" : ""}${fmt(i.flow.net5)} lbr`, evidence: `Net beli asing 5 hari ${fmt(i.flow.net5)} lembar, 10 hari ${fmt(i.flow.net10)} lembar`, source: "Ringkasan Saham idx.co.id (resmi)", asOf: i.flow.last ?? "", method: "beli dikurangi jual asing per hari", quality: "tinggi", href: `/stocks?tab=broker&v=inventory&kode=${i.code}` }); } else gaps.push("Arus asing belum tersedia.");
  i.disclosures.slice(0, 4).forEach((d, k) => { addNode({ id: `ki${k}`, type: "disclosure", label: d.title.slice(0, 30) }); edges.push({ id: `ki${k}`, from: `ki${k}`, to: i.code, kind: "verified", label: "Keterbukaan informasi", evidence: d.title, source: "idx.co.id (resmi)", asOf: day(d.at), method: "pengumuman emiten", quality: "tinggi", href: d.link }); });
  if (i.peers) {
    const top = i.peers.filter((p) => p.sig).slice(0, 5);
    top.forEach((p) => { addNode({ id: `peer:${p.code}`, type: "peer", label: p.code }); edges.push({ id: `peer${p.code}`, from: `peer:${p.code}`, to: i.code, kind: "statistical", label: `Korelasi ${p.corr.toFixed(2)}`, evidence: `Korelasi return harian ${p.corr.toFixed(2)} (n=${p.n} hari, z=${p.z.toFixed(1)})${p.lag?.sig ? `; lead-lag ${p.lag.dir} r=${p.lag.r.toFixed(2)}` : ""}`, source: "Harga harian Yahoo Finance (tidak resmi)", asOf: day(i.asOf), method: `Pearson 250 hari, ambang Bonferroni ${i.peers!.length * 3} uji`, quality: p.n >= 240 ? "sedang" : "rendah", href: `/stocks?tab=grafik&kode=${p.code}` }); });
    if (!top.length) gaps.push("Tidak ada peer yang korelasinya lolos ambang signifikansi terkoreksi.");
  } else gaps.push("Korelasi antar-saham menunggu riwayat harga universe selesai dimuat.");

  const S: Signal[] = [];
  const q = i.quant;
  if (q?.sma200 != null && q.sma50 != null) S.push({ id: "tren", name: "Tren harga", dir: q.price > q.sma200 && q.sma50 > q.sma200 ? 1 : q.price < q.sma200 && q.sma50 < q.sma200 ? -1 : 0, evidence: `Harga ${fmt(q.price)}, SMA50 ${fmt(q.sma50)}, SMA200 ${fmt(q.sma200)}`, source: "Hitungan kuantitatif AQUANT dari harga Yahoo" });
  if (q?.ret.m3 != null) S.push({ id: "mom", name: "Momentum 3 bulan", dir: q.ret.m3 > 0.05 ? 1 : q.ret.m3 < -0.05 ? -1 : 0, evidence: `Return 3 bulan ${pct(q.ret.m3)}`, source: "Hitungan kuantitatif AQUANT dari harga Yahoo" });
  if (i.flow) S.push({ id: "asing", name: "Arus asing 5 hari", dir: i.flow.net5 > 0 ? 1 : i.flow.net5 < 0 ? -1 : 0, evidence: `Net asing ${fmt(i.flow.net5)} lembar`, source: "Ringkasan Saham idx.co.id" });
  if (i.valuation?.upside != null) S.push({ id: "valuasi", name: "Valuasi otomatis", dir: i.valuation.upside > 0.15 ? 1 : i.valuation.upside < -0.15 ? -1 : 0, evidence: `Median nilai wajar ${i.valuation.mid ? "Rp" + fmt(i.valuation.mid) : "n/a"} (${pct(i.valuation.upside)} terhadap harga)`, source: "Valuasi otomatis AQUANT (asumsi sistem)" });
  if (i.forensics) S.push({ id: "forensik", name: "Forensik satu periode", dir: i.forensics.bad > 0 ? -1 : i.forensics.warn > 1 ? -1 : i.forensics.warn === 0 ? 1 : 0, evidence: `${i.forensics.bad} tanda bahaya, ${i.forensics.warn} peringatan`, source: "Forensik otomatis (screener tidak resmi, satu periode)" });
  if (i.owners) { const d = i.owners.holders.reduce((a, h) => a + (h.delta ?? 0), 0); S.push({ id: "pemilik", name: "Perubahan pemegang >5%", dir: d > 0 ? 1 : d < 0 ? -1 : 0, evidence: `Total perubahan ${d > 0 ? "+" : ""}${fmt(d)} lembar dari hari sebelumnya (hanya rekening KSEI >5%)`, source: "KSEI melalui idx.co.id" }); }
  if (q?.score != null) S.push({ id: "skor", name: "Skor kuantitatif", dir: q.score >= 65 ? 1 : q.score <= 35 ? -1 : 0, evidence: `${q.score}/100`, source: "Skor transparan AQUANT" });
  const pos = S.filter((s) => s.dir > 0).length, neg = S.filter((s) => s.dir < 0).length, neutral = S.length - pos - neg;
  const convergence: Dossier["convergence"] = S.length < 3 ? { label: "data kurang", pos, neg, neutral } : pos >= 3 && neg === 0 ? { label: "searah positif", pos, neg, neutral } : neg >= 3 && pos === 0 ? { label: "searah negatif", pos, neg, neutral } : { label: "campuran", pos, neg, neutral };
  const contradictions: string[] = [];
  const dir = (id: string) => S.find((s) => s.id === id)?.dir ?? 0;
  const rules: [string, 1 | -1, string, 1 | -1, string][] = [
    ["tren", 1, "asing", -1, "Tren harga naik tetapi asing menjual"],
    ["tren", 1, "forensik", -1, "Tren harga naik tetapi forensik memberi peringatan"],
    ["valuasi", 1, "tren", -1, "Valuasi tampak murah tetapi tren harga masih turun"],
    ["mom", 1, "asing", -1, "Momentum positif tetapi asing keluar"],
    ["tren", 1, "pemilik", -1, "Harga naik tetapi pemegang besar mengurangi kepemilikan"],
    ["tren", -1, "asing", 1, "Tren harga turun tetapi asing menambah posisi"],
  ];
  for (const [a, da, b, db, text] of rules) if (dir(a) === da && dir(b) === db) contradictions.push(text);
  const invalidation: string[] = [];
  if (q?.sma200 != null && dir("tren") > 0) invalidation.push(`Penutupan harian di bawah SMA200 (Rp${fmt(q.sma200)}) membatalkan hipotesis tren naik.`);
  if (q?.sma200 != null && dir("tren") < 0) invalidation.push(`Penutupan di atas SMA200 (Rp${fmt(q.sma200)}) dengan SMA50 menyusul membatalkan hipotesis tren turun.`);
  if (q?.support != null && dir("mom") > 0) invalidation.push(`Jebol support Rp${fmt(q.support)} membatalkan momentum positif.`);
  if (i.flow && dir("asing") > 0) invalidation.push("Net asing 5 hari berbalik negatif menandakan konfirmasi arus asing hilang.");
  if (i.valuation?.mid && dir("valuasi") > 0) invalidation.push("Laporan keuangan berikutnya yang menurunkan asumsi pertumbuhan atau laba membatalkan valuasi murah.");
  if (!invalidation.length) invalidation.push("Belum cukup sinyal untuk merumuskan syarat pembatalan yang terukur.");
  const changes: string[] = [];
  if (q?.ret.w1 != null) changes.push(`Harga ${pct(q.ret.w1)} dalam 1 minggu, ${pct(q.ret.m1)} dalam 1 bulan.`);
  if (q?.volRatio != null && q.volRatio >= 1.5) changes.push(`Volume ${q.volRatio.toFixed(1)}× rata-rata, lebih ramai dari biasa.`);
  if (i.flow) changes.push(`Net asing 5 hari ${i.flow.net5 > 0 ? "beli" : "jual"} ${fmt(Math.abs(i.flow.net5))} lembar.`);
  i.owners?.holders.filter((h) => h.delta).slice(0, 3).forEach((h) => changes.push(`${h.i.slice(0, 30)} ${h.delta! > 0 ? "menambah" : "mengurangi"} ${fmt(Math.abs(h.delta!))} lembar (per ${i.owners!.date}).`));
  i.disclosures.slice(0, 2).forEach((d) => changes.push(`Keterbukaan informasi: ${d.title}`));
  const timeline = [
    ...i.disclosures.map((d) => ({ at: d.at, text: d.title, kind: "verified" as const })),
    ...(i.owners ? [{ at: Date.parse(i.owners.date), text: `Data pemegang >5% per ${i.owners.date}`, kind: "verified" as const }] : []),
    ...(i.flow?.last ? [{ at: Date.parse(i.flow.last), text: `Arus asing terakhir ${i.flow.last}`, kind: "verified" as const }] : []),
  ].sort((a, b) => b.at - a.at).slice(0, 10);
  return { code: i.code, name: i.name, sector: i.sector, asOf: i.asOf, nodes, edges, signals: S, convergence, contradictions, invalidation, changes, timeline, gaps };
}
