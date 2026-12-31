"use client";

import { useEffect, useState } from "react";
import { publicSource } from "@/lib/sourceLabel";
import { useRouter, useSearchParams } from "next/navigation";
import { Notice, Panel, Pills } from "@/components/ui";
import type { Dossier, EdgeKind, GEdge, NodeType } from "@/lib/stocks/signalGraph";
import { AiButton } from "./AiResult";
import { CodePicker } from "./useDetail";

const QUICK = ["BBCA", "BBRI", "TLKM", "ASII", "UNTR", "ADRO", "AMMN", "BREN"];
const KIND: Record<EdgeKind, { label: string; hint: string; cls: string; stroke: string; dash?: string }> = {
  verified: { label: "Terverifikasi", hint: "dari dokumen atau data resmi", cls: "text-up border-up/40 bg-up/10", stroke: "#2fe08a" },
  statistical: { label: "Statistik", hint: "dihitung dari harga, bukan sebab-akibat", cls: "text-tick border-tick/40 bg-tick/10", stroke: "#4cc9f0", dash: "5 4" },
  hypothesis: { label: "Hipotesis", hint: "dugaan yang belum terbukti", cls: "text-warn border-warn/40 bg-warn/10", stroke: "#f5c451", dash: "2 4" },
};
const NODE: Record<NodeType, { label: string; col: string }> = {
  company: { label: "Emiten", col: "#ffffff" },
  investor: { label: "Pemegang saham", col: "#c792ea" },
  sector: { label: "Sektor", col: "#9aa7a1" },
  disclosure: { label: "Keterbukaan informasi", col: "#f5c451" },
  flow: { label: "Arus dana", col: "#2fe08a" },
  peer: { label: "Saham sejenis (peer)", col: "#4cc9f0" },
  group: { label: "Induk dan anak usaha", col: "#ff9f43" },
};
const QUALITY: Record<string, string> = { tinggi: "text-up", sedang: "text-tick", rendah: "text-fg-dim" };
const CONV: Record<string, { cls: string; text: string }> = {
  "searah positif": { cls: "text-up", text: "Mayoritas sinyal mendukung sisi positif." },
  "searah negatif": { cls: "text-down", text: "Mayoritas sinyal mengarah negatif." },
  campuran: { cls: "text-warn", text: "Sinyal saling berlawanan, belum ada arah yang jelas." },
  "data kurang": { cls: "text-fg-dim", text: "Data belum cukup untuk menyimpulkan." },
};
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const other = (e: GEdge, code: string) => (e.from === code ? e.to : e.from);

interface Resp { dossier: Dossier; peersStatus: string; error?: string }
type Filter = "all" | EdgeKind;

export function DossierView() {
  const params = useSearchParams();
  const router = useRouter();
  const code = (params.get("kode") ?? "BBCA").toUpperCase();
  const set = (c: string) => router.replace(`/stocks?tab=dossier&kode=${c || "BBCA"}`, { scroll: false });
  const [d, setD] = useState<Resp | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  useEffect(() => {
    let alive = true;
    setD(null); setErr(null); setSel(null);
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
  const nodeOf = new Map((x?.nodes ?? []).map((n) => [n.id, n]));
  const edges = (x?.edges ?? []).filter((e) => (filter === "all" || e.kind === filter) && (!sel || other(e, code) === sel));
  const groups = (Object.keys(NODE) as NodeType[]).filter((t) => t !== "company").map((t) => ({ t, list: edges.filter((e) => nodeOf.get(other(e, code))?.type === t) })).filter((g) => g.list.length);
  const total = x ? Math.max(1, x.signals.length) : 1;

  return (
    <div className="flex flex-col gap-3">
      <Panel title="Research Dossier" meta="semua sumber untuk satu emiten, lengkap dengan bukti">
        <div className="space-y-2 p-4">
          <div className="flex flex-wrap gap-1.5">{QUICK.map((q) => <button key={q} onClick={() => set(q)} className={`chip cursor-pointer ${q === code ? "!border-tick !text-tick" : ""}`}>{q}</button>)}</div>
          <CodePicker value={code} onChange={set} />
          <p className="text-[12px] leading-relaxed text-fg-dim">Dossier mengumpulkan data harga, arus asing, pemilik, valuasi, forensik, dan pengumuman satu emiten, lalu memeriksa apakah semuanya searah. Setiap hubungan diberi label sumber dan tingkat kepastiannya.</p>
        </div>
      </Panel>
      {err && <Notice error>{err}</Notice>}
      {!x && !err && <Notice>Menyusun dossier {code} dari semua sumber…</Notice>}
      {x && (
        <>
          <Panel title={`${x.code} · ${x.name}`} meta={`${x.sector ?? "sektor tidak diketahui"} · data per ${day(x.asOf)}`}>
            <div className="space-y-4 p-4">
              <div className="rounded-xl border border-line/70 bg-canvas/30 p-4">
                <p className="text-[11.5px] tracking-wide text-fg-dim uppercase">Apakah sinyalnya searah?</p>
                <p className={`text-[22px] font-semibold ${CONV[x.convergence.label].cls}`}>{x.convergence.label}</p>
                <p className="mt-0.5 text-[13px] text-fg-dim">{CONV[x.convergence.label].text}</p>
                <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-raised" role="img" aria-label={`${x.convergence.pos} positif, ${x.convergence.neg} negatif, ${x.convergence.neutral} netral`}>
                  <span className="bg-up" style={{ width: `${(x.convergence.pos / total) * 100}%` }} />
                  <span className="bg-fg-faint/50" style={{ width: `${(x.convergence.neutral / total) * 100}%` }} />
                  <span className="bg-down" style={{ width: `${(x.convergence.neg / total) * 100}%` }} />
                </div>
                <div className="mt-1.5 flex justify-between text-[12px]"><span className="text-up">{x.convergence.pos} positif</span><span className="text-fg-dim">{x.convergence.neutral} netral</span><span className="text-down">{x.convergence.neg} negatif</span></div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {x.signals.map((sg) => (
                  <div key={sg.id} className={`rounded-xl border p-3 ${sg.dir > 0 ? "border-up/30 bg-up/5" : sg.dir < 0 ? "border-down/30 bg-down/5" : "border-line/70 bg-canvas/30"}`}>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[13px] font-semibold">{sg.name}</p>
                      <span className={`chip ${sg.dir > 0 ? "text-up" : sg.dir < 0 ? "text-down" : "text-fg-dim"}`}>{sg.dir > 0 ? "Positif" : sg.dir < 0 ? "Negatif" : "Netral"}</span>
                    </div>
                    <p className="mt-1 text-[12.5px] leading-snug text-fg-dim">{sg.evidence}</p>
                    <p className="mt-1.5 text-[11px] text-fg-faint">Sumber: {publicSource(sg.source)}</p>
                  </div>
                ))}
              </div>
            </div>
          </Panel>

          <Panel title="Peta koneksi" meta={`${x.edges.length} koneksi · klik titik untuk menyaring`}>
            <div className="grid gap-4 p-4 xl:grid-cols-[minmax(0,560px)_1fr]">
              <Graph d={x} sel={sel} onSel={(id) => setSel((c) => (c === id ? null : id))} />
              <div className="space-y-3 text-[12.5px]">
                <div>
                  <p className="mb-1.5 font-semibold">Warna titik</p>
                  <ul className="grid gap-1 sm:grid-cols-2">
                    {(Object.keys(NODE) as NodeType[]).map((t) => {
                      const n = x.nodes.filter((nd) => nd.type === t).length;
                      return <li key={t} className={`flex items-center gap-2 ${n ? "" : "opacity-40"}`}><span className="size-2.5 rounded-full" style={{ background: NODE[t].col }} />{NODE[t].label}<span className="ml-auto font-mono text-fg-dim">{n}</span></li>;
                    })}
                  </ul>
                </div>
                <div>
                  <p className="mb-1.5 font-semibold">Jenis garis</p>
                  <ul className="space-y-1">
                    {(Object.keys(KIND) as EdgeKind[]).map((k) => (
                      <li key={k} className="flex items-center gap-2"><svg width="30" height="6"><line x1="0" y1="3" x2="30" y2="3" stroke={KIND[k].stroke} strokeWidth="2" strokeDasharray={KIND[k].dash} /></svg><b className="font-medium">{KIND[k].label}</b><span className="text-fg-dim">{KIND[k].hint}</span></li>
                    ))}
                  </ul>
                </div>
                <p className="text-[12px] leading-relaxed text-fg-dim">Garis tebal berarti bukti berkualitas tinggi. Korelasi dan lead-lag hanyalah hubungan statistik, bukan bukti bahwa satu saham menyebabkan pergerakan yang lain.</p>
              </div>
            </div>
          </Panel>

          <Panel title="Rincian koneksi dan buktinya" meta={sel ? `disaring: ${nodeOf.get(sel)?.label ?? sel}` : `${edges.length} ditampilkan`}>
            <div className="flex flex-wrap items-center gap-2 border-b border-line/60 px-4 py-2.5">
              <Pills<Filter> value={filter} onChange={setFilter} options={[["all", "Semua"], ["verified", "Terverifikasi"], ["statistical", "Statistik"], ["hypothesis", "Hipotesis"]]} />
              {sel && <button className="chip cursor-pointer" onClick={() => setSel(null)}>Hapus saringan ✕</button>}
            </div>
            <div className="space-y-4 p-4">
              {groups.length === 0 && <p className="text-[12.5px] text-fg-dim">Tidak ada koneksi untuk saringan ini.</p>}
              {groups.map((g) => (
                <div key={g.t}>
                  <p className="mb-2 flex items-center gap-2 text-[13px] font-semibold"><span className="size-2.5 rounded-full" style={{ background: NODE[g.t].col }} />{NODE[g.t].label}<span className="font-mono text-[12px] font-normal text-fg-dim">{g.list.length}</span></p>
                  <div className="grid gap-2 lg:grid-cols-2">
                    {g.list.map((e) => (
                      <div key={e.id} onClick={() => open(e)} title={`Metode: ${e.method}`} className={`rounded-xl border border-line/70 bg-canvas/30 p-3 ${e.href ? "cursor-pointer transition hover:border-line-strong hover:bg-raised/40" : ""}`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[13px] font-semibold">{nodeOf.get(other(e, code))?.label}<span className="ml-2 font-normal text-fg-dim">{e.label}</span></p>
                          <span className={`rounded border px-1.5 py-0.5 text-[11px] ${KIND[e.kind].cls}`}>{KIND[e.kind].label}</span>
                        </div>
                        <p className="mt-1.5 text-[12.5px] leading-snug text-fg-dim">{e.evidence}</p>
                        <p className="mt-2 flex flex-wrap gap-x-3 text-[11px] text-fg-faint"><span>Sumber: {publicSource(e.source)}</span><span>Per {e.asOf}</span><span>Kepastian: <b className={`font-medium ${QUALITY[e.quality]}`}>{e.quality}</b></span>{e.href && <span className="text-tick">Buka data asal ↗</span>}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <p className="border-t border-line/60 px-4 py-2 text-[11.5px] text-fg-faint">Peer: {d?.peersStatus === "ok" ? "dihitung dari riwayat harga 250 hari, ambang signifikan terkoreksi uji berganda." : `menunggu (${d?.peersStatus}).`}</p>
          </Panel>

          <div className="grid gap-3 lg:grid-cols-3">
            <Panel title="Apa yang berubah?"><ul className="space-y-1.5 p-4 text-[12.5px] leading-snug">{x.changes.length ? x.changes.map((c) => <li key={c} className="border-l-2 border-tick pl-2.5">{c}</li>) : <li className="text-fg-dim">Tidak ada perubahan yang terdeteksi dari sumber yang tersedia.</li>}</ul></Panel>
            <Panel title="Apa yang bertentangan?"><ul className="space-y-1.5 p-4 text-[12.5px] leading-snug">{x.contradictions.length ? x.contradictions.map((c) => <li key={c} className="border-l-2 border-warn pl-2.5 text-warn">{c}</li>) : <li className="text-fg-dim">Tidak ada pasangan sinyal yang bertentangan dari aturan yang diperiksa.</li>}</ul></Panel>
            <Panel title="Apa yang membatalkan hipotesis?"><ul className="space-y-1.5 p-4 text-[12.5px] leading-snug">{x.invalidation.map((c) => <li key={c} className="border-l-2 border-down pl-2.5">{c}</li>)}</ul></Panel>
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            <Panel title="Linimasa"><ul className="space-y-2 p-4 text-[12.5px]">{x.timeline.length ? x.timeline.map((t) => <li key={t.text + t.at} className="flex gap-3"><span className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: KIND[t.kind].stroke }} /><span><span className="font-mono text-[11.5px] text-fg-dim">{day(t.at)}</span><br />{t.text}</span></li>) : <li className="text-fg-dim">Belum ada peristiwa tercatat.</li>}</ul></Panel>
            <Panel title="Data yang belum tersedia"><ul className="space-y-1.5 p-4 text-[12.5px] leading-snug text-fg-dim">{x.gaps.length ? x.gaps.map((g) => <li key={g}>• {g}</li>) : <li>Semua sumber terhubung untuk emiten ini.</li>}<li>• Hubungan makro dan komoditas ke emiten belum diuji karena belum ada histori seri makro yang tersimpan.</li></ul></Panel>
          </div>
          <div className="flex flex-wrap gap-2"><button className="btn" onClick={() => router.push(`/stocks?tab=detail&kode=${x.code}`)}>Detail</button><button className="btn" onClick={() => router.push(`/stocks?tab=grafik&kode=${x.code}`)}>Grafik</button><button className="btn" onClick={() => router.push(`/stocks?tab=event&kode=${x.code}`)}>Analog historis</button><AiButton body={{ kind: "stock", kode: x.code }} label={`Analisis AI ${x.code}`} /></div>
        </>
      )}
    </div>
  );
}

function Graph({ d, sel, onSel }: { d: Dossier; sel: string | null; onSel: (id: string) => void }) {
  const others = (d.nodes ?? []).filter((n) => n.id !== d.code);
  const W = 560, H = 460, cx = W / 2, cy = H / 2, R = 178;
  const pos = new Map(others.map((n, i) => { const a = (i / Math.max(1, others.length)) * Math.PI * 2 - Math.PI / 2; return [n.id, { x: cx + R * Math.cos(a), y: cy + R * Math.sin(a), c: Math.cos(a) }]; }));
  const edgeOf = new Map(d.edges.map((e) => [other(e, d.code), e]));
  return (
    <div className="rounded-2xl border border-line bg-canvas/40 p-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Peta koneksi ${d.code}`}>
        {d.edges.map((e) => { const o = other(e, d.code); const p = pos.get(o); if (!p) return null; const k = KIND[e.kind]; const dim = sel && sel !== o; return <line key={e.id} x1={cx} y1={cy} x2={p.x} y2={p.y} stroke={k.stroke} strokeWidth={e.quality === "tinggi" ? 2.2 : 1.2} strokeDasharray={k.dash} opacity={dim ? 0.12 : 0.8} />; })}
        {others.map((n) => {
          const p = pos.get(n.id)!;
          const e = edgeOf.get(n.id);
          const dim = sel && sel !== n.id;
          const anchor = p.c > 0.3 ? "start" : p.c < -0.3 ? "end" : "middle";
          const dx = anchor === "start" ? 14 : anchor === "end" ? -14 : 0;
          const dy = anchor === "middle" ? (p.y < cy ? -16 : 24) : 3;
          return (
            <g key={n.id} onClick={() => onSel(n.id)} className="cursor-pointer" opacity={dim ? 0.3 : 1}>
              <circle cx={p.x} cy={p.y} r={sel === n.id ? 11 : 8.5} fill={NODE[n.type].col} stroke={sel === n.id ? "#fff" : "none"} strokeWidth={2} />
              <text x={p.x + dx} y={p.y + dy} textAnchor={anchor} fontSize="11.5" fontWeight="600" fill="currentColor" className="text-fg">{n.label.slice(0, 20)}</text>
              {e && <text x={p.x + dx} y={p.y + dy + 13} textAnchor={anchor} fontSize="10" fill="currentColor" className="text-fg-dim">{e.label.slice(0, 24)}</text>}
            </g>
          );
        })}
        <circle cx={cx} cy={cy} r={26} fill="#0f1a16" stroke="#2fe08a" strokeWidth={2.5} /><text x={cx} y={cy + 4} textAnchor="middle" fontSize="12" fontWeight="700" fill="#fff">{d.code}</text>
      </svg>
    </div>
  );
}
