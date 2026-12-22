"use client";

import type { ReactNode } from "react";
import { Notice, Panel, useApi } from "@/components/ui";
import type { EventResult, EventStudyData } from "@/server/quant/events";
import type { OnchainStudy } from "@/server/quant/onchain";
import { Lines, big, day, f2, fin, pcPlain, tone } from "./fmt";

const MIN_EVENTS = 10;

type Group = { proven: EventResult[]; unproven: EventResult[]; thin: EventResult[] };
const group = (list: EventResult[]): Group => {
  const g: Group = { proven: [], unproven: [], thin: [] };
  for (const r of list) {
    if (r.events < MIN_EVENTS) g.thin.push(r);
    else if (r.stats.some((s) => s.significant)) g.proven.push(r);
    else g.unproven.push(r);
  }
  return g;
};

function EventCard({ r, compact = false }: { r: EventResult; compact?: boolean }) {
  const sig = r.stats.filter((s) => s.significant);
  return (
    <div className={`rounded-xl border p-3.5 ${sig.length ? "border-up/40 bg-up/5" : "border-line/70 bg-canvas/30"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[14px] font-semibold">{r.name}</p>
          <p className="text-[11.5px] leading-snug text-fg-dim">{r.definition}</p>
        </div>
        <span className="chip shrink-0 text-fg-dim">{r.events} kejadian</span>
      </div>
      <div className={`mt-3 grid grid-cols-2 gap-2 ${compact ? "sm:grid-cols-4" : "sm:grid-cols-4"}`}>
        {r.stats.map((s) => {
          const ok = fin(s.meanCarPct) && s.n >= 5;
          return (
            <div key={s.h} className="rounded-lg bg-raised/40 px-2.5 py-2" title={`t=${f2(s.t)} · p (setelah koreksi)=${f2(s.pAdj, 3)} · selang kepercayaan ${pcPlain(s.ciLowPct)} s/d ${pcPlain(s.ciHighPct)}`}>
              <p className="text-[11px] text-fg-dim">{s.h} hari kemudian</p>
              <p className={`font-mono text-[15px] font-semibold ${ok ? tone(s.meanCarPct) : "text-fg-faint"}`}>{ok ? pcPlain(s.meanCarPct) : "–"}</p>
              <p className={`text-[11px] ${s.significant ? "font-semibold text-up" : "text-fg-faint"}`}>{s.significant ? "terbukti" : ok ? `bisa kebetulan (p ${f2(s.pAdj, 2)})` : "data kurang"}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Fold({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <details className="panel px-4 py-3">
      <summary className="cursor-pointer text-[13px] font-semibold">
        {title}
        {hint && <span className="ml-2 text-[12px] font-normal text-fg-dim">{hint}</span>}
      </summary>
      <div className="mt-3">{children}</div>
    </details>
  );
}

/** Tampilan hasil studi peristiwa: yang terbukti di atas, yang belum terbukti dilipat, yang datanya sedikit hanya disebut. */
function Events({ title, list, coin, unit }: { title: string; list: EventResult[]; coin: string; unit: string }) {
  const g = group(list);
  const tested = g.proven.length + g.unproven.length;
  return (
    <>
      <Panel title={title} meta={`${list.length} jenis kejadian diuji`}>
        <div className="space-y-3 p-4">
          {g.proven.length > 0 ? (
            <p className="text-[14px] leading-relaxed">
              <b className="text-up">{g.proven.length} dari {tested} pola</b> pada {coin} diikuti pergerakan harga yang terbukti secara statistik, bukan kebetulan. Lihat di bawah.
            </p>
          ) : (
            <p className="text-[14px] leading-relaxed">
              <b className="text-tick">Belum ada pola yang terbukti</b> pada {coin}. Dari {tested} jenis kejadian yang cukup datanya, tidak satu pun diikuti pergerakan yang bisa dibedakan dari kebetulan. Ini temuan yang valid: jangan memperdagangkan pola-pola ini.
            </p>
          )}
          <p className="text-[12.5px] leading-relaxed text-fg-dim">
            Cara membaca: setiap kejadian (misalnya lonjakan volume) dicocokkan dengan seberapa jauh harga {coin} bergerak {unit} setelahnya, dibandingkan pergerakan normalnya. Angka positif berarti naik lebih dari biasanya. Label “terbukti” hanya muncul bila hasilnya lolos uji kebetulan yang ketat.
          </p>
        </div>
      </Panel>
      {g.proven.length > 0 && (
        <Panel title="Pola yang terbukti">
          <div className="grid gap-3 p-4 xl:grid-cols-2">{g.proven.map((r) => <EventCard key={r.id} r={r} />)}</div>
        </Panel>
      )}
      {g.unproven.length > 0 && (
        <Fold title={`Belum terbukti (${g.unproven.length})`} hint="angkanya ada, tetapi masih bisa kebetulan">
          <div className="grid gap-3 xl:grid-cols-2">{g.unproven.map((r) => <EventCard key={r.id} r={r} compact />)}</div>
        </Fold>
      )}
      {g.thin.length > 0 && (
        <Fold title={`Data terlalu sedikit (${g.thin.length})`} hint={`kurang dari ${MIN_EVENTS} kejadian, tidak dihitung`}>
          <ul className="space-y-1.5 text-[12.5px]">
            {g.thin.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 rounded-lg bg-raised/40 px-3 py-1.5">
                <span>{r.name}</span>
                <span className="font-mono text-fg-dim">{r.events} kejadian</span>
              </li>
            ))}
          </ul>
        </Fold>
      )}
    </>
  );
}

/** Studi Peristiwa & Faktor. */
export function EventsTab({ coin }: { coin: string }) {
  const { data, error } = useApi<EventStudyData>(`/api/quant/events?coin=${encodeURIComponent(coin)}`, 30 * 60_000);
  const { data: oc, error: ocErr } = useApi<OnchainStudy>(`/api/quant/onchain?asset=${coin}`, 3 * 3_600_000);
  if (error) return <Notice error>{error}</Notice>;
  if (!data) return <Notice>Menjalankan studi peristiwa {coin}… (bisa sampai setengah menit)</Notice>;

  const useful = data.correlations.filter((c) => fin(c.t) && Math.abs(c.t) >= 2 && c.n >= 100);
  const STATUS: Record<string, string> = { "real-time": "text-up", delayed: "text-tick", terbatas: "text-tick", unavailable: "text-down" };
  const STATUS_ID: Record<string, string> = { "real-time": "langsung", delayed: "tertunda", terbatas: "terbatas", unavailable: "tidak tersedia" };

  return (
    <div className="flex flex-col gap-3">
      <Events title={`Apa yang terjadi setelah kejadian ekstrem: ${data.coin}`} list={data.results} coin={data.coin} unit="dalam 1 sampai 10 hari" />

      <Panel title="Faktor yang benar-benar memprediksi harga" meta="korelasi prediktif (IC)">
        <div className="space-y-3 p-4">
          {useful.length ? (
            <ul className="space-y-2">
              {useful.map((c) => (
                <li key={c.name + c.h} className="flex items-center justify-between gap-3 rounded-lg bg-raised/40 px-3 py-2 text-[13px]">
                  <span>{c.name} <span className="text-fg-dim">→ return {c.h} hari ke depan</span></span>
                  <span className={`font-mono font-semibold ${tone(c.ic)}`}>{fin(c.ic) ? (c.ic > 0 ? "searah" : "berlawanan") : "–"} · IC {fin(c.ic) ? c.ic.toFixed(3) : "–"}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13.5px] leading-relaxed"><b className="text-tick">Tidak ada faktor yang konsisten</b> memprediksi return {data.coin}. Semua faktor yang diuji hasilnya mendekati nol atau tidak stabil.</p>
          )}
          <p className="text-[12px] leading-relaxed text-fg-dim">IC mengukur seberapa searah sebuah faktor dengan return setelahnya. Mendekati 0 berarti tidak berguna. Di atas ±0,05 yang stabil sudah termasuk bagus.</p>
        </div>
      </Panel>

      {oc && <Events title={`Kejadian on-chain ${oc.asset}`} list={oc.results} coin={oc.asset} unit="dalam 1 sampai 10 hari" />}
      {ocErr && <Notice error>On-chain: {ocErr}</Notice>}
      {!oc && !ocErr && <Notice>Memuat riwayat on-chain…</Notice>}

      <Fold title="Faktor lengkap dan grafik kestabilan" hint="untuk yang ingin melihat detail">
        <div className="space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full text-[12.5px]">
              <thead className="text-left text-[11.5px] text-fg-dim"><tr><th className="py-1.5 pr-3 font-medium">Faktor</th><th className="px-2 text-right font-medium">Hari</th><th className="px-2 text-right font-medium">IC</th><th className="px-2 text-right font-medium">t</th><th className="pl-2 text-right font-medium">Kesimpulan</th></tr></thead>
              <tbody>
                {data.correlations.map((c) => (
                  <tr key={c.name + c.h} className="border-t border-line/60">
                    <td className="py-1.5 pr-3">{c.name}</td>
                    <td className="px-2 text-right font-mono">{c.h}</td>
                    <td className={`px-2 text-right font-mono ${tone(c.ic)}`}>{fin(c.ic) ? c.ic.toFixed(3) : "–"}</td>
                    <td className="px-2 text-right font-mono">{fin(c.t) ? c.t.toFixed(1) : "–"}</td>
                    <td className="pl-2 text-right text-[11.5px] text-fg-dim">{c.verdict}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.rollingIc.map((s) => (
            <div key={s.name}>
              <p className="mb-1 text-[12px] text-fg-dim">{s.name}: bila garis stabil di atas atau di bawah nol, faktor ini lebih bisa dipercaya.</p>
              <Lines series={[{ name: "IC", values: s.ic.map((x) => x ?? NaN), color: "tick" }]} height={60} labels={[day(s.t[0]), day(s.t[s.t.length - 1])]} />
            </div>
          ))}
        </div>
      </Fold>

      <Fold title="Data apa saja yang tersedia" hint="whale, smart money, on-chain">
        <ul className="divide-y divide-line/60">
          {data.onchain.map((o) => (
            <li key={o.item} className="flex items-start justify-between gap-3 py-2 text-[12.5px]">
              <span>{o.item}<span className="block text-[11.5px] text-fg-dim">{o.note}</span></span>
              <span className={`shrink-0 font-semibold ${STATUS[o.status]}`}>{STATUS_ID[o.status] ?? o.status}</span>
            </li>
          ))}
        </ul>
        {data.whaleLive && (
          <p className="mt-3 rounded-lg bg-raised/40 px-3 py-2 text-[12px] leading-relaxed text-fg-dim">
            Feed whale langsung: {data.whaleLive.eventsInBuffer} transaksi dalam {data.whaleLive.bufferSpanHours.toFixed(1)} jam terakhir{data.whaleLive.byCoin.length ? `, terbesar ${data.whaleLive.byCoin.slice(0, 3).map((c) => `${c.coin} ${c.netUsd >= 0 ? "+" : "−"}$${big(Math.abs(c.netUsd))}`).join(", ")}` : ""}. Rentang ini terlalu pendek untuk menguji apakah whale bisa memprediksi harga.
          </p>
        )}
        {oc && (
          <ul className="mt-3 space-y-1 text-[12px] text-fg-dim">
            {oc.datasets.map((d) => (
              <li key={d.name} className="flex justify-between gap-3"><span>{d.name}{d.firstDay ? ` · sejak ${day(d.firstDay)}` : ""}</span><span className={d.status === "tersedia" ? "text-up" : "text-down"}>{d.status === "tersedia" ? "tersedia" : "tidak tersedia"}</span></li>
            ))}
          </ul>
        )}
      </Fold>

      <Fold title="Catatan metode dan peringatan">
        <ul className="space-y-1 text-[12px] leading-relaxed text-fg-dim">
          {data.warnings.map((w) => <li key={w}>• {w}</li>)}
          {data.method.map((w) => <li key={w}>• {w}</li>)}
          <li>• Data: {data.days} hari, dibandingkan dengan {data.benchmark}.</li>
        </ul>
      </Fold>
    </div>
  );
}
