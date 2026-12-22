import { buildDossier, peerStats, type Dossier, type PeerStat } from "@/lib/stocks/signalGraph";
import { loadDetail } from "./stockDetail";
import { loadLinked } from "./stockLinks";
import { fetchPx, readyPanel } from "./factorData";

export type DossierResp = { dossier: Dossier; peers: PeerStat[] | null; peersStatus: string };

/** Kumpulkan semua sumber tersambung untuk satu emiten lalu susun Signal Graph. Peer ditunda bila riwayat universe belum siap. */
export async function loadDossier(code: string): Promise<DossierResp | null> {
  const [det, linked] = await Promise.all([loadDetail(code), loadLinked(code).catch(() => null)]);
  if (!det) return null;
  let peers: PeerStat[] | null = null;
  let peersStatus = "ok";
  try {
    const r = await readyPanel(Date.now() + 12_000);
    if (r.status === "ready") {
      let target = r.px.find((p) => p.code === code);
      if (!target) target = await fetchPx(code, det.row.sector);
      peers = peerStats(target, r.px.filter((p) => p.code !== code));
    } else peersStatus = r.status === "building" ? `riwayat universe ${r.progress.have}/${r.progress.need}` : r.error;
  } catch (e) { peersStatus = e instanceof Error ? e.message : "gagal"; }
  const q = det.quant;
  const price = det.row.price;
  const mid = det.valuation?.summary?.mid ?? null;
  const dossier = buildDossier({
    code, name: det.row.name, sector: det.row.sector, asOf: Date.now(), price,
    owners: linked?.owners ? { date: linked.owners.date, holders: linked.owners.holders.map((h) => ({ i: h.i, s: h.s, pct: h.pct, delta: h.delta })) } : null,
    group: linked?.group ? { parents: linked.group.parents.map((p) => ({ code: p.code, pct: p.pct })), children: linked.group.listedChildren.map((p) => ({ code: p.code, pct: p.pct })), anak: linked.group.anak } : null,
    flow: linked?.flow ? { net5: linked.flow.net5, net10: linked.flow.net10, last: linked.flow.days[linked.flow.days.length - 1]?.date ?? null } : null,
    disclosures: linked?.disclosures ?? [],
    quant: q ? { sma50: q.sma50, sma200: q.sma200, price: q.price, ret: { w1: q.ret.w1, m1: q.ret.m1, m3: q.ret.m3 }, rsi14: q.rsi14, score: q.score?.total ?? null, support: q.support, resistance: q.resistance, volRatio: q.volRatio } : null,
    valuation: mid && price ? { mid, upside: mid / price - 1 } : null,
    forensics: det.forensics ? { bad: det.forensics.checks.filter((c) => c.level === "bad").length, warn: det.forensics.checks.filter((c) => c.level === "warn").length } : null,
    lab: null,
    peers,
  });
  return { dossier, peers, peersStatus };
}
