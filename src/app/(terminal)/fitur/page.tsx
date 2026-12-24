"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Bitcoin, Landmark, Search } from "lucide-react";
import { Suspense, useState } from "react";
import { GOALS, countFeatures, featureGroups, matches } from "@/lib/featureMap";
import { STOCKS_NAV, NAV } from "@/lib/nav";

type Eco = "stocks" | "crypto";

const ECO: Record<Eco, { no: string; name: string; sub: string; Icon: typeof Landmark; verb: string }> = {
  crypto: { no: "01", name: "Kripto", sub: "Bitcoin, altcoin, whale, derivatif", Icon: Bitcoin, verb: "kripto" },
  stocks: { no: "02", name: "Saham", sub: "Bursa Efek Indonesia (IDX)", Icon: Landmark, verb: "saham" },
};

function FiturInner() {
  const params = useSearchParams();
  const router = useRouter();
  const [eco, setEcoState] = useState<Eco>(params.get("eco") === "crypto" ? "crypto" : "stocks");
  const [q, setQ] = useState("");
  const setEco = (e: Eco) => { setEcoState(e); router.replace(`/fitur?eco=${e}`, { scroll: false }); };
  const groups = featureGroups(eco)
    .map((g) => ({ ...g, items: g.items.filter((l) => l.id !== "fitur" && l.id !== "s-fitur" && matches(l, q)) }))
    .filter((g) => g.items.length > 0);
  const goals = GOALS.filter((g) => g.eco === eco);
  const icons = Object.fromEntries((eco === "stocks" ? STOCKS_NAV : NAV).map((c) => [c.id, c.icon]));
  const cur = ECO[eco];
  const shown = groups.reduce((n, g) => n + g.items.length, 0);

  return (
    <div className="flex min-h-full flex-col gap-7 p-3 sm:p-5">
      <header className="flex flex-col gap-1">
        <h1 className="text-[22px] font-semibold tracking-tight">Peta Fitur</h1>
        <p className="max-w-2xl text-[13px] leading-relaxed text-fg-dim">Dua produk dalam satu akun. Pilih produk, lalu mulai dari tujuan atau telusuri alatnya. Isinya sama persis dengan menu di kiri.</p>
      </header>

      <div role="tablist" aria-label="Pilih produk" className="grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2">
        {(["crypto", "stocks"] as Eco[]).map((k) => {
          const e = ECO[k], on = k === eco, Icon = e.Icon;
          return (
            <button key={k} type="button" role="tab" aria-selected={on} onClick={() => setEco(k)}
              className={`group relative flex items-center gap-4 px-5 py-4 text-left transition-colors duration-200 ${on ? "bg-panel" : "bg-canvas hover:bg-panel/70"}`}>
              <span className="font-mono text-[11px] text-fg-faint">{e.no}</span>
              <Icon size={22} strokeWidth={1.6} className={`shrink-0 transition-colors ${on ? "text-fg" : "text-fg-faint group-hover:text-fg-dim"}`} />
              <span className="min-w-0 flex-1">
                <span className={`block text-[17px] font-semibold tracking-tight transition-colors ${on ? "text-fg" : "text-fg-dim"}`}>{e.name}</span>
                <span className="block truncate text-[12px] text-fg-faint">{e.sub}</span>
              </span>
              <span className="text-right"><span className={`block font-mono text-[22px] leading-none transition-colors ${on ? "text-fg" : "text-fg-faint"}`}>{countFeatures(k)}</span><span className="text-[10.5px] text-fg-faint">alat</span></span>
              <span aria-hidden className={`absolute inset-x-0 bottom-0 h-[2px] origin-left bg-tick transition-transform duration-300 ${on ? "scale-x-100" : "scale-x-0"}`} />
            </button>
          );
        })}
      </div>

      <section key={`g-${eco}`} aria-label="Saya ingin" className="fitur-rise">
        <h2 className="mb-2.5 text-[11.5px] font-medium tracking-[0.14em] text-fg-faint uppercase">Saya ingin&hellip;</h2>
        <ol className="grid gap-x-6 sm:grid-cols-2 xl:grid-cols-3">
          {goals.map((g, i) => (
            <li key={g.href} className="border-b border-line/70">
              <Link href={g.href} className="group flex items-center gap-3 py-3 text-[13.5px] transition-colors hover:text-tick">
                <span className="w-6 font-mono text-[11px] text-fg-faint transition-colors group-hover:text-tick">{String(i + 1).padStart(2, "0")}</span>
                <span className="flex-1">{g.text}</span>
                <ArrowRight size={15} className="shrink-0 -translate-x-1 text-fg-faint opacity-0 transition duration-200 group-hover:translate-x-0 group-hover:text-tick group-hover:opacity-100" />
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="sr-only" htmlFor="cari-fitur">Cari fitur</label>
        <div className="relative w-full max-w-md">
          <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-faint" />
          <input id="cari-fitur" value={q} onChange={(e) => setQ(e.target.value)} placeholder={eco === "stocks" ? "Cari di Saham: broker, valuasi, kepemilikan…" : "Cari di Kripto: whale, funding, likuidasi…"} className="input w-full pl-9" />
        </div>
        <span className="text-[12px] text-fg-faint">{cur.name}: <span className="font-mono">{shown}</span> dari {countFeatures(eco)} alat</span>
      </div>

      {groups.length === 0 && <p className="rounded-xl bg-raised/40 px-4 py-3 text-[13px] text-fg-dim">Tidak ada alat {cur.verb} yang cocok dengan &quot;{q}&quot;. Coba pindah ke {eco === "stocks" ? "Kripto" : "Saham"}.</p>}

      <div key={`l-${eco}`} className="grid gap-4 lg:grid-cols-2">
        {groups.map((g, gi) => {
          const Icon = icons[g.id];
          return (
            <section key={g.id} className="fitur-rise rounded-2xl border border-line bg-panel p-5 transition-colors duration-200 hover:border-fg-faint/40" style={{ animationDelay: `${gi * 45}ms` }}>
              <h2 className="flex items-center gap-3 text-[15px] font-semibold tracking-tight">
                {Icon && <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-raised text-fg-dim"><Icon size={16} strokeWidth={1.7} aria-hidden /></span>}
                {g.label}
                <span className="ml-auto font-mono text-[12px] font-normal text-fg-faint">{String(g.items.length).padStart(2, "0")}</span>
              </h2>
              {g.desc && <p className="mt-2 text-[12.5px] leading-relaxed text-fg-dim">{g.desc}</p>}
              <ul className="mt-3 divide-y divide-line/60">
                {g.items.map((l) => (
                  <li key={l.id}>
                    <Link href={l.href} className="group flex items-center gap-3 py-2.5 transition-colors">
                      <span className="min-w-0 flex-1">
                        <span className="text-[13px] font-medium transition-colors group-hover:text-tick">{l.label}</span>
                        {l.parent && <span className="ml-1.5 text-[11px] text-fg-faint">· {l.parent}</span>}
                        {l.desc && <span className="block text-[12px] leading-snug text-fg-dim">{l.desc}</span>}
                      </span>
                      <ArrowRight size={14} aria-hidden className="shrink-0 -translate-x-1 text-fg-faint opacity-0 transition duration-200 group-hover:translate-x-0 group-hover:text-tick group-hover:opacity-100" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

export default function FiturPage() {
  return (
    <Suspense>
      <FiturInner />
    </Suspense>
  );
}
