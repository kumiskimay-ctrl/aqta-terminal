"use client";

import { useRouter } from "next/navigation";
import { Notice, Panel, useApi } from "@/components/ui";
import { niceName } from "@/lib/stocks/names";
import type { Linked } from "@/server/stockLinks";

const compact = new Intl.NumberFormat("id-ID", { notation: "compact", maximumFractionDigits: 1 });
const tone = (n: number) => (n > 0 ? "text-up" : n < 0 ? "text-down" : "text-fg-dim");
const sgn = (n: number) => `${n > 0 ? "+" : n < 0 ? "-" : ""}${compact.format(Math.abs(n))}`;
const CHIP = "rounded-full border border-line-strong bg-panel px-3 py-1 text-[12.5px] text-fg-dim outline-none transition hover:border-tick hover:text-fg focus-visible:ring-2 focus-visible:ring-fg";

/** Menyambungkan pemilik (KSEI), grup usaha, arus asing, dan keterbukaan informasi untuk satu emiten. */
export function LinkedCard({ code }: { code: string }) {
  const router = useRouter();
  const { data, error } = useApi<Linked>(`/api/stocks/linked?code=${code}`, 30 * 60_000);
  const go = (c: string) => router.push(`/stocks?tab=detail&kode=${c}`);
  if (error) return <Panel title="Terhubung ke sumber lain"><Notice error>{error}</Notice></Panel>;
  if (!data) return <Panel title="Terhubung ke sumber lain"><Notice>Mengumpulkan pemilik, grup, arus asing, dan keterbukaan informasi...</Notice></Panel>;
  const { owners, group, flow, disclosures } = data;
  const nothing = !owners && !group && !flow && !disclosures.length;

  return (
    <Panel title={`${code} di sumber lain`} meta="pemilik · grup · arus asing · keterbukaan informasi">
      {nothing ? <Notice>Belum ada data tersambung untuk {code}. Data ini terisi otomatis dari idx.co.id.</Notice> : (
        <div className="grid gap-4 p-4 lg:grid-cols-2">
          <section aria-label="Pemilik">
            <h3 className="mb-1 font-medium">Pemilik di atas 5%{owners && <span className="ml-2 text-[12px] font-normal text-fg-faint">KSEI, {owners.date}</span>}</h3>
            {owners ? (
              <>
                <p className="mb-2 text-[12px] text-fg-dim">Total {owners.totalPct.toFixed(1)}% dipegang investor besar, {owners.foreignPct.toFixed(1)}% di antaranya asing.</p>
                <ul className="space-y-2.5 text-[13px]">
                  {owners.holders.slice(0, 6).map((h) => {
                    const top = Math.max(...owners.holders.slice(0, 6).map((x) => x.pct ?? 0), 1);
                    return (
                      <li key={h.i}>
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="min-w-0 truncate font-medium text-fg" title={h.i}>{niceName(h.i)} <span className={`ml-1 font-normal ${h.s === "A" ? "text-warn" : "text-fg-faint"}`}>{h.s === "A" ? "asing" : "lokal"}</span></span>
                          <span className="shrink-0 font-semibold tabular-nums">{h.pct?.toFixed(2)}%{h.delta ? <span className={`ml-2 font-normal ${tone(h.delta)}`}>{sgn(h.delta)}</span> : null}</span>
                        </div>
                        <div className="mt-1 h-[3px] overflow-hidden rounded-full bg-raised"><div className={`h-full rounded-full ${h.s === "A" ? "bg-warn" : "bg-tick"}`} style={{ width: `${Math.max(2, ((h.pct ?? 0) / top) * 100)}%` }} /></div>
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : <p className="text-[13px] text-fg-dim">Tidak ada investor tunggal di atas 5% pada berkas terbaru, atau datanya belum masuk.</p>}
            <button type="button" className={`${CHIP} mt-2`} onClick={() => router.push("/stocks?tab=pemilik")}>Buka Pemilik saham</button>
          </section>

          <section aria-label="Grup usaha">
            <h3 className="mb-1 font-medium">Grup usaha</h3>
            {group ? (
              <>
                <p className="mb-2 text-[12px] text-fg-dim">{group.anak} anak usaha, {group.majority} dimiliki lebih dari 50%.</p>
                {group.parents.length > 0 && <p className="mb-1 text-[13px]">Induk emiten: {group.parents.map((l) => <button key={l.code} type="button" className={`${CHIP} mr-1`} onClick={() => go(l.code)}>{l.code}{l.pct != null ? ` ${l.pct}%` : ""}</button>)}</p>}
                {group.listedChildren.length > 0 && <p className="mb-1 text-[13px]">Anak yang juga emiten: {group.listedChildren.map((l) => <button key={l.code} type="button" className={`${CHIP} mr-1`} onClick={() => go(l.code)}>{l.code}{l.pct != null ? ` ${l.pct}%` : ""}</button>)}</p>}
                <ul className="space-y-1 text-[13px] text-fg-dim">{group.top.slice(0, 3).map((a) => <li key={a.n} className="truncate">{a.n} <span className="font-semibold tabular-nums text-fg">{a.p ?? "–"}%</span> · {a.b}</li>)}</ul>
              </>
            ) : <p className="text-[13px] text-fg-dim">Data grup belum masuk.</p>}
            <button type="button" className={`${CHIP} mt-2`} onClick={() => router.push(`/stocks?tab=grup&kode=${code}`)}>Buka Peta grup</button>
          </section>

          <section aria-label="Arus asing">
            <h3 className="mb-1 font-medium">Arus asing</h3>
            {flow ? (
              <>
                <p className="text-[13px]">Neto 5 hari <span className={`font-mono ${tone(flow.net5)}`}>{sgn(flow.net5)}</span> lembar · neto {flow.days.length} hari <span className={`font-mono ${tone(flow.net10)}`}>{sgn(flow.net10)}</span></p>
                <div className="mt-2 flex items-end gap-1" role="img" aria-label="Neto asing harian">
                  {flow.days.map((d) => { const m = Math.max(...flow.days.map((x) => Math.abs(x.net)), 1); return <span key={d.date} title={`${d.date}: ${sgn(d.net)} lembar`} className={`w-4 rounded-sm ${d.net >= 0 ? "bg-up" : "bg-down"}`} style={{ height: `${Math.max(3, (Math.abs(d.net) / m) * 36)}px` }} />; })}
                </div>
              </>
            ) : <p className="text-[13px] text-fg-dim">Data arus asing belum masuk.</p>}
            <button type="button" className={`${CHIP} mt-2`} onClick={() => router.push("/stocks?tab=arus")}>Buka Arus asing</button>
            <button type="button" className={`${CHIP} mt-2 ml-1`} onClick={() => router.push(`/stocks?tab=broker&v=inventory&kode=${code}`)}>Inventory asing</button>
            <button type="button" className={`${CHIP} mt-2 ml-1`} onClick={() => router.push(`/stocks?tab=dossier&kode=${code}`)}>Research Dossier</button>
          </section>

          <section aria-label="Keterbukaan informasi">
            <h3 className="mb-1 font-medium">Keterbukaan informasi terbaru</h3>
            {disclosures.length ? <ul className="space-y-1 text-[13px]">{disclosures.map((d) => <li key={d.link} className="truncate"><a className="hover:underline" href={d.link} target="_blank" rel="noopener noreferrer">{d.title}</a></li>)}</ul> : <p className="text-[13px] text-fg-dim">Tidak ada pengumuman IDX terbaru untuk {code} di data berita.</p>}
            <button type="button" className={`${CHIP} mt-2`} onClick={() => router.push("/stocks?tab=ai")}>Rangkuman AI</button>
          </section>
        </div>
      )}
    </Panel>
  );
}
