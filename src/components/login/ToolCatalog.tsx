import { ShieldCheck } from "lucide-react";
import { CATALOG, FEATURES_TOTAL, TOOLS_TOTAL, type CatGroup } from "@/lib/loginCatalog";

/** Katalog alat halaman login. Diturunkan dari menu aplikasi (lib/loginCatalog), jadi selalu sama dengan alat yang ada. */
export const TOOL_COUNT = TOOLS_TOTAL;
export const FEATURE_COUNT = FEATURES_TOTAL;
export const ECO_COUNTS = CATALOG.map((e) => ({ id: e.id, name: e.name, n: e.tools }));

export const PRINCIPLES: [string, string][] = [
  ["Data publik dan resmi", "Seluruh angka pasar berasal dari sumber nyata yang dapat ditelusuri."],
  ["Teruji secara ketat", "Strategi diuji pada data yang belum pernah dilihat, dengan biaya transaksi dihitung."],
  ["AI yang berpijak pada data", "AI menjelaskan angka yang sudah dihitung dan diverifikasi sistem."],
  ["Siap pakai", "Data terisi otomatis, jadi Anda langsung membaca hasilnya."],
];

export function Principles() {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {PRINCIPLES.map(([t, d]) => (
        <li key={t} className="group relative overflow-hidden rounded-2xl border border-line/40 bg-surface/50 p-4 backdrop-blur transition duration-300 hover:-translate-y-0.5 hover:border-tick/50">
          <ShieldCheck aria-hidden className="mb-2 h-5 w-5 text-tick" />
          <p className="text-[14px] font-semibold">{t}</p>
          <p className="mt-1 text-[12.5px] leading-snug text-fg-dim">{d}</p>
        </li>
      ))}
    </ul>
  );
}

function Group({ g }: { g: CatGroup }) {
  const Icon = g.icon;
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-3xl border border-line/40 bg-surface/50 p-5 backdrop-blur transition duration-300 hover:-translate-y-1 hover:border-tick/50">
      <div aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-tick/10 blur-2xl transition duration-500 group-hover:bg-tick/25" />
      <div className="relative flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-tick/15 text-tick ring-1 ring-tick/30"><Icon className="h-5 w-5" aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <h4 className="text-[16px] font-bold leading-tight">{g.label}</h4>
            <span className="shrink-0 font-mono text-[12px] text-tick">{g.tools}</span>
          </div>
          {g.desc && <p className="mt-0.5 text-[12.5px] leading-snug text-fg-dim">{g.desc}</p>}
        </div>
      </div>
      <div className="relative mt-4 flex flex-col gap-3">
        {g.entries.map((e, i) =>
          e.parent ? (
            <div key={e.parent + i} className="rounded-2xl border border-line/40 bg-canvas/40 p-3">
              <p className="text-[12.5px] font-semibold">{e.parent}{e.parentDesc && <span className="font-normal text-fg-dim">: {e.parentDesc}</span>}</p>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {e.items.map((it) => <li key={it.id} className="rounded-full border border-line/50 bg-raised/60 px-2.5 py-0.5 text-[12px] text-fg-dim">{it.label}</li>)}
              </ul>
            </div>
          ) : (
            <ul key={"loose" + i} className="flex flex-col gap-2.5">
              {e.items.map((it) => {
                const I = it.icon;
                return (
                  <li key={it.id} className="flex gap-2.5">
                    <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md bg-raised/70 text-fg-dim">{I ? <I className="h-3.5 w-3.5" aria-hidden /> : <span className="h-1.5 w-1.5 rounded-full bg-tick" />}</span>
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-semibold leading-tight">{it.label}</p>
                      {it.desc && <p className="text-[12.5px] leading-snug text-fg-dim">{it.desc}</p>}
                    </div>
                  </li>
                );
              })}
            </ul>
          ),
        )}
      </div>
    </article>
  );
}

export function ToolCatalog() {
  return (
    <div className="flex flex-col gap-14">
      {CATALOG.map((eco) => (
        <section key={eco.id} id={`alat-${eco.id}`} aria-labelledby={`eco-${eco.id}`} className="scroll-mt-20">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="rounded bg-tick px-2.5 py-1.5 text-[12px] font-extrabold uppercase tracking-[0.18em] text-canvas">{eco.id === "crypto" ? "Crypto" : "Stocks"}</span>
              <div>
                <h3 id={`eco-${eco.id}`} className="text-[22px] font-extrabold leading-tight tracking-tight">{eco.name}</h3>
                <p className="text-[13px] text-fg-dim">{eco.tagline}</p>
              </div>
            </div>
            <p className="text-[13px] font-semibold text-tick">{eco.tools} alat{eco.features > 0 ? `, ${eco.features} fitur di dalamnya,` : ""} dalam {eco.groups.length} kelompok</p>
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{eco.groups.map((g) => <Group key={g.id} g={g} />)}</div>
        </section>
      ))}
    </div>
  );
}
