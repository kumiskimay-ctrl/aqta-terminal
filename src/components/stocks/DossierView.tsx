"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Notice, Panel } from "@/components/ui";
import type { Dossier, EdgeKind, GEdge, NodeType } from "@/lib/stocks/signalGraph";
import { AiButton } from "./AiResult";
import { CodePicker } from "./useDetail";

const QUICK = ["BBCA", "BBRI", "TLKM", "ASII", "UNTR", "ADRO", "AMMN", "BREN"];
const KIND: Record<EdgeKind, { label: string; cls: string; stroke: string; dash?: string }> = {
  verified: { label: "terverifikasi", cls: "text-up border-up/40", stroke: "#2fe08a" },
  statistical: { label: "statistik", cls: "text-tick border-tick/40", stroke: "#4cc9f0", dash: "5 4" },
  hypothesis: { label: "hipotesis", cls: "text-warn border-warn/40", stroke: "#f5c451", dash: "2 4" },
};
const NODE_COL: Record<NodeType, string> = { company: "#ffffff", investor: "#c792ea", sector: "#9aa7a1", disclosure: "#f5c451", flow: "#2fe08a", peer: "#4cc9f0", group: "#ff9f43" };
const CONV: Record<string, string> = { "searah positif": "text-up", "searah negatif": "text-down", campuran: "text-warn", "data kurang": "text-fg-dim" };
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

interface Resp { dossier: Dossier; peersStatus: string; error?: string }

export function DossierView() {
  const params = useSearchParams();
  const router = useRouter();
  const code = (params.get("kode") ?? "BBCA").toUpperCase();
  const set = (c: string) => router.replace(`/stocks?tab=dossier&kode=${c || "BBCA"}`, { scroll: false });
  const [d, setD] = useState<Resp | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    setD(null); setErr(null);
    fetch(`/api/stocks/dossier?code=${code}`).then(async (r) => {
      if (r.status === 401) { window.location.href = "/login"; return; }
      const b = await r.json();
      if (!alive) return;
      if (!r.ok || b.error) setErr(b.error ?? `Permintaan gagal (${r.status})`); else setD(b);
    }).catch(() => alive && setErr("Tidak bisa menghubungi server."));
    return () => { alive = false; };
  }, [code]);
  const open = (e: GEdge) => { if (!e.href) return; if (e.href.startsWith("http")) window.open(e.href, "_blank", "noopener"); else router.push(e.href); };
  const x = d?.dossier;
  return (
    <div className="flex flex-col gap-3">
      <Panel title="Research Dossier" meta="semua sumber untuk satu emiten, dengan bukti dan syarat pembatal">
        <div className="space-y-2 p-4">
          <div className="flex flex-wrap gap-1.5">{QUICK.map((q) => <button key={q} onClick={() => set(q)} className={`chip cursor-pointer ${q === code ? "!border-tick !text-tick" : ""}`}>{q}</button>)}</div>
          <CodePicker value={code} onChange={set} />
        </div>
      </Panel>
      {err && <Notice error>{err}</Notice>}
      {!x && !err && <Notice>Menyusun dossier {code} dari semua sumber...</Notice>}
      {x && (
        <>
          <Panel title={`${x.code} · ${x.name}`} meta={x.sector ?? ""}>
            <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,420px)_1fr]">
              <Graph d={x} />
              <div className="space-y-3">
                <div>
                  <div className="text-[12px] text-fg-dim">Konvergensi sinyal</div>
                  <div className={`text-[18px] font-semibold ${CONV[x.convergence.label]}`}>{x.convergence.label}</div>
                  <div className="text-[12px] text-fg-dim">{x.convergence.pos} positif · {x.convergence.neg} negatif · {x.convergence.neutral} netral dari {x.signals.length} sinyal</div>
                </div>
                <ul className="space-y-1">{x.signals.map((s) => (
                  <li key={s.id} className="flex items-start gap-2 text-[12.5px]" title={s.source}>
                    <span className={`mt-0.5 w-5 shrink-0 rounded text-center font-mono text-[11px] ${s.dir > 0 ? "bg-up/15 text-up" : s.dir < 0 ? "bg-down/15 text-down" : "bg-raised text-fg-dim"}`}>{s.dir > 0 ? "+" : s.dir < 0 ? "−" : "0"}</span>
                    <span><span className="font-medium">{s.name}</span> <span className="text-fg-dim">{s.evidence}</span></span>
                  </li>))}</ul>
              </div>
            </div>
          </Panel>
          <div className="grid gap-3 lg:grid-cols-3">
            <Panel title="Apa yang berubah?"><ul className="space-y-1 p-4 text-[12.5px]">{x.changes.length ? x.changes.map((c) => <li key={c}>• {c}</li>) : <li className="text-fg-dim">Tidak ada perubahan yang terdeteksi dari sumber yang tersedia.</li>}</ul></Panel>
            <Panel title="Apa yang bertentangan?"><ul className="space-y-1 p-4 text-[12.5px]">{x.contradictions.length ? x.contradictions.map((c) => <li key={c} className="text-warn">• {c}</li>) : <li className="text-fg-dim">Tidak ada pasangan sinyal yang bertentangan dari aturan yang diperiksa.</li>}</ul></Panel>
            <Panel title="Apa yang membatalkan hipotesis?"><ul className="space-y-1 p-4 text-[12.5px]">{x.invalidation.map((c) => <li key={c}>• {c}</li>)}</ul></Panel>
          </div>
          <Panel title="Koneksi dan buktinya" meta={`${x.edges.length} koneksi · klik untuk membuka data asal`}>
            <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-[12.5px]">
              <thead className="text-fg-dim"><tr className="text-left"><th className="px-4 py-1.5 font-normal">Jenis</th><th className="font-normal">Hubungan</th><th className="font-normal">Bukti</th><th className="font-normal">Sumber</th><th className="font-normal">Per</th><th className="pr-4 font-normal">Kualitas</th></tr></thead>
              <tbody>{x.edges.map((e) => (
                <tr key={e.id} onClick={() => open(e)} className={`border-t border-line/60 align-top ${e.href ? "cursor-pointer hover:bg-raised/40" : ""}`} title={`Metode: ${e.method}`}>
                  <td className="px-4 py-1.5"><span className={`rounded border px-1.5 py-0.5 text-[11px] ${KIND[e.kind].cls}`}>{KIND[e.kind].label}</span></td>
                  <td className="py-1.5">{e.label}</td><td className="py-1.5 pr-3 text-fg-dim">{e.evidence}</td><td className="py-1.5 pr-3 text-fg-faint">{e.source}</td><td className="py-1.5 pr-3 font-mono text-fg-dim">{e.asOf}</td><td className="pr-4 py-1.5">{e.quality}</td>
                </tr>))}</tbody>
            </table></div>
            <p className="border-t border-line/60 px-4 py-2 text-[11.5px] text-fg-faint">Korelasi dan lead-lag adalah hubungan statistik, bukan sebab-akibat. Peer: {d?.peersStatus === "ok" ? "dihitung dari riwayat harga 250 hari, ambang signifikan terkoreksi uji berganda." : `menunggu (${d?.peersStatus}).`}</p>
          </Panel>
          <div className="grid gap-3 lg:grid-cols-2">
            <Panel title="Linimasa"><ul className="space-y-1 p-4 text-[12.5px]">{x.timeline.length ? x.timeline.map((t) => <li key={t.text + t.at}><span className="font-mono text-fg-dim">{day(t.at)}</span> {t.text}</li>) : <li className="text-fg-dim">Belum ada peristiwa tercatat.</li>}</ul></Panel>
            <Panel title="Data yang belum tersedia"><ul className="space-y-1 p-4 text-[12.5px] text-fg-dim">{x.gaps.length ? x.gaps.map((g) => <li key={g}>• {g}</li>) : <li>Semua sumber terhubung untuk emiten ini.</li>}<li>• Hubungan makro dan komoditas ke emiten belum diuji karena belum ada histori seri makro yang tersimpan.</li></ul></Panel>
          </div>
          <div className="flex flex-wrap gap-2"><button className="btn" onClick={() => router.push(`/stocks?tab=detail&kode=${x.code}`)}>Detail</button><button className="btn" onClick={() => router.push(`/stocks?tab=grafik&kode=${x.code}`)}>Grafik</button><button className="btn" onClick={() => router.push(`/stocks?tab=event&kode=${x.code}`)}>Analog historis</button><AiButton body={{ kind: "stock", kode: x.code }} label={`Analisis AI ${x.code}`} /></div>
        </>
      )}
    </div>
  );
}

function Graph({ d }: { d: Dossier }) {
  const others = (d.nodes ?? []).filter((n) => n.id !== d.code);
  const W = 420, H = 380, cx = W / 2, cy = H / 2, R = 145;
  const pos = new Map(others.map((n, i) => { const a = (i / Math.max(1, others.length)) * Math.PI * 2 - Math.PI / 2; return [n.id, { x: cx + R * Math.cos(a), y: cy + R * Math.sin(a) }]; }));
  return (
    <div className="rounded-2xl border border-line bg-canvas/40 p-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Graf koneksi ${d.code}`}>
        {d.edges.map((e) => { const other = e.from === d.code ? e.to : e.from; const p = pos.get(other); if (!p) return null; const k = KIND[e.kind]; return <line key={e.id} x1={cx} y1={cy} x2={p.x} y2={p.y} stroke={k.stroke} strokeWidth={e.quality === "tinggi" ? 1.8 : 1.1} strokeDasharray={k.dash} opacity={0.75} />; })}
        {others.map((n) => { const p = pos.get(n.id)!; return (
          <g key={n.id}><circle cx={p.x} cy={p.y} r={7} fill={NODE_COL[n.type]} /><text x={p.x} y={p.y + (p.y < cy ? -12 : 20)} textAnchor="middle" fontSize="10" fill="currentColor" className="text-fg-dim">{n.label.slice(0, 18)}</text></g>); })}
        <circle cx={cx} cy={cy} r={20} fill="#0f1a16" stroke="#2fe08a" strokeWidth={2} /><text x={cx} y={cy + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff">{d.code}</text>
      </svg>
      <p className="flex flex-wrap gap-x-3 px-1 text-[11px] text-fg-faint"><span style={{ color: KIND.verified.stroke }}>━ terverifikasi</span><span style={{ color: KIND.statistical.stroke }}>╍ statistik</span><span>Warna titik = jenis entitas; garis tebal = kualitas tinggi</span></p>
    </div>
  );
}
