"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { IDX_STOCKS } from "@/data/idx";
import { Notice, Panel, useApi } from "@/components/ui";
import type { Edges, Group, Link } from "@/server/idxGroups";

type Res = { group: Group | null; listedChildren: Link[]; parents: Link[]; edgesReady: boolean };
const NAME = new Map(IDX_STOCKS);
const CHIP = "rounded-full border border-line-strong bg-panel px-3 py-1.5 text-[12.5px] text-fg-dim outline-none transition hover:border-tick hover:text-fg focus-visible:ring-2 focus-visible:ring-fg aria-pressed:border-tick aria-pressed:bg-raised aria-pressed:text-fg";
const START = ["ASII", "TLKM", "BBRI", "BMRI", "BREN", "GOTO", "UNVR", "ADRO", "AMMN", "MDKA"];
export type { Edges };

/** Conglomerate Mapping: anak usaha emiten dari data resmi IDX, dan hubungan induk-anak antar emiten IDX. */
export function GroupView() {
  const router = useRouter();
  const fromUrl = (useSearchParams().get("kode") ?? "").toUpperCase();
  const [code, setCode] = useState(NAME.has(fromUrl) ? fromUrl : "ASII");
  // dibuka dari kartu "Grup usaha" di Detail saham: langsung tampilkan emiten itu, tanpa mencari lagi
  useEffect(() => { if (NAME.has(fromUrl)) { setCode(fromUrl); setText(""); } }, [fromUrl]);
  const [text, setText] = useState("");
  const { data, error } = useApi<Res>(`/api/stocks/group?code=${code}`, 6 * 3600_000);
  const options = useMemo(() => IDX_STOCKS.map(([c, n]) => `${c} · ${n}`), []);
  const jump = (c: string) => { setCode(c); setText(""); };
  const g = data?.group;

  const linkRow = (l: Link) => (
    <button key={l.code} type="button" className={CHIP} onClick={() => jump(l.code)}>
      <span className="font-semibold text-fg">{l.code}</span> <span className="text-fg-dim">{NAME.get(l.code)}</span>{l.pct != null && <span className="ml-1 font-semibold tabular-nums text-tick">{l.pct}%</span>}
    </button>
  );

  return (
    <div className="flex flex-col gap-3">
      <Panel title="Peta grup usaha (Conglomerate Mapping)" meta="sumber: profil emiten IDX">
        <div className="space-y-3 p-4">
          <p className="text-[12px] text-fg-dim">Pilih emiten untuk melihat anak usahanya. Anak usaha yang juga emiten IDX bisa diklik untuk menelusuri grupnya.</p>
          <div className="flex flex-wrap gap-2">
            {START.map((c) => <button key={c} type="button" aria-pressed={code === c} className={CHIP} onClick={() => jump(c)}>{c}</button>)}
          </div>
          <label className="block">
            <span className="sr-only">Cari emiten</span>
            <input list="aqta-group" value={text} placeholder="Cari emiten lain: ketik kode atau nama, lalu pilih" className="input w-full max-w-sm" onChange={(e) => {
              const v = e.target.value; setText(v);
              const c = v.trim().toUpperCase().slice(0, 4);
              if (NAME.has(c) && (v.length === 4 || v.includes(" "))) jump(c);
            }} />
            <datalist id="aqta-group">{options.map((o) => <option key={o} value={o} />)}</datalist>
          </label>
        </div>
      </Panel>

      {error && <Notice error>{error}</Notice>}
      {data && !g && <Notice>Data grup {code} belum masuk. Data ini dikirim otomatis dari idx.co.id oleh admin dan diperbarui berkala.</Notice>}

      {g && (
        <>
          <div className="flex flex-wrap gap-2"><button type="button" className={CHIP} onClick={() => router.push(`/stocks?tab=detail&kode=${g.code}`)}>Buka detail saham {g.code}</button><button type="button" className={CHIP} onClick={() => router.push("/stocks?tab=pemilik")}>Lihat pemilik saham</button></div>
          <Panel title={`${g.code} · ${g.name || NAME.get(g.code) || ""}`} meta={[g.industri, g.sub].filter(Boolean).join(" · ")}>
            <div className="grid gap-4 p-4 sm:grid-cols-3">
              <div><p className="text-fg-faint text-[12px]">Anak usaha</p><p className="text-lg font-semibold">{g.anak.length}</p></div>
              <div><p className="text-fg-faint text-[12px]">Di antaranya emiten IDX</p><p className="text-lg font-semibold">{data?.listedChildren.length ?? 0}</p></div>
              <div><p className="text-fg-faint text-[12px]">Dimiliki lebih dari 50%</p><p className="text-lg font-semibold">{g.anak.filter((a) => (a.p ?? 0) > 50).length}</p></div>
            </div>
          </Panel>
          {(data?.parents.length ?? 0) > 0 && (
            <Panel title="Induk (emiten IDX yang memiliki anak usaha ini)">
              <div className="flex flex-wrap gap-2 p-4">{data!.parents.map(linkRow)}</div>
            </Panel>
          )}
          {(data?.listedChildren.length ?? 0) > 0 && (
            <Panel title="Anak usaha yang juga emiten IDX">
              <div className="flex flex-wrap gap-2 p-4">{data!.listedChildren.map(linkRow)}</div>
            </Panel>
          )}
          <Panel title="Daftar anak usaha" meta={`${g.anak.length} entitas`}>
            {g.anak.length === 0 ? <p className="px-4 py-4 text-fg-dim">Emiten ini tidak melaporkan anak usaha di profil IDX.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-[13px]">
                  <thead className="text-fg-faint"><tr>{["Anak usaha", "Kepemilikan", "Bidang usaha", "Lokasi"].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
                  <tbody className="divide-y divide-line/70">
                    {[...g.anak].sort((a, b) => (b.p ?? 0) - (a.p ?? 0)).map((a, i) => (
                      <tr key={a.n + i}><td className="px-3 py-2">{a.n}</td><td className="px-3 py-2 font-mono">{a.p != null ? `${a.p}%` : "-"}</td><td className="px-3 py-2 text-fg-dim">{a.b || "-"}</td><td className="px-3 py-2 text-fg-dim">{a.l || "-"}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
          <p className="text-[12px] text-fg-faint">Batasan: ini peta anak usaha dari profil resmi emiten di IDX. Pemegang saham pengendali dan afiliasi non-konsolidasi tidak termasuk. Kecocokan induk-anak antar emiten memakai kesamaan nama badan usaha.</p>
        </>
      )}
    </div>
  );
}
