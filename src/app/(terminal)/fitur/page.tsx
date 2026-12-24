"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Bitcoin, Compass, Landmark, Search } from "lucide-react";
import { Suspense, useState } from "react";
import { GOALS, countFeatures, featureGroups, matches } from "@/lib/featureMap";
import { STOCKS_NAV, NAV } from "@/lib/nav";

type Eco = "stocks" | "crypto";

const ECO: Record<Eco, { name: string; sub: string; color: string; Icon: typeof Landmark; verb: string }> = {
  stocks: { name: "AQUANT STOCKS", sub: "Saham Bursa Efek Indonesia (IDX)", color: "#4c8dff", Icon: Landmark, verb: "saham" },
  crypto: { name: "AQUANT CRYPTO", sub: "Bitcoin, altcoin, whale, derivatif", color: "#f5a524", Icon: Bitcoin, verb: "kripto" },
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
  const accent = { "--eco": cur.color } as React.CSSProperties;

  return (
    <div className="flex min-h-full flex-col gap-5 p-3 sm:p-4" style={accent}>
      <header>
        <h1 className="text-[20px] font-semibold">Peta Fitur</h1>
        <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-fg-dim">
          Dua produk terpisah dalam satu akun. Pilih salah satu, lalu mulai dari tujuan Anda atau telusuri alatnya. Daftar ini sama persis dengan menu di sisi kiri.
        </p>
      </header>

      <div role="tablist" aria-label="Pilih produk" className="grid gap-3 sm:grid-cols-2">
        {(Object.keys(ECO) as Eco[]).map((k) => {
          const e = ECO[k], on = k === eco, Icon = e.Icon;
          return (
            <button key={k} type="button" role="tab" aria-selected={on} onClick={() => setEco(k)}
              className="flex items-center gap-4 rounded-2xl border p-4 text-left transition"
              style={{ borderColor: on ? e.color : "var(--color-line)", background: on ? `${e.color}14` : "var(--color-panel)" }}>
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl" style={{ background: on ? e.color : "var(--color-raised)", color: on ? "var(--color-canvas)" : e.color }}><Icon size={24} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold tracking-wide" style={{ color: on ? e.color : undefined }}>{e.name}</span>
                <span className="block text-[12.5px] text-fg-dim">{e.sub}</span>
              </span>
              <span className="text-right"><span className="block font-mono text-[22px] font-semibold leading-none">{countFeatures(k)}</span><span className="text-[11px] text-fg-faint">alat</span></span>
            </button>
          );
        })}
      </div>

      <section aria-label="Saya ingin">
        <h2 className="mb-2 flex items-center gap-2 px-1 text-[12px] font-medium tracking-wide text-fg-faint uppercase"><Compass size={14} style={{ color: cur.color }} />Mulai dari tujuan: saya ingin&hellip;</h2>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {goals.map((g) => (
            <Link key={g.href} href={g.href} className="group flex items-center gap-3 rounded-xl border border-line bg-panel px-4 py-3 text-[13px] font-medium transition hover:border-[color:var(--eco)]">
              <span className="h-8 w-1 shrink-0 rounded-full" style={{ background: cur.color }} />
              <span className="flex-1">{g.text}</span>
              <ArrowRight size={15} className="shrink-0 text-fg-faint transition group-hover:translate-x-0.5 group-hover:text-[color:var(--eco)]" />
            </Link>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <label className="sr-only" htmlFor="cari-fitur">Cari fitur</label>
        <div className="relative w-full max-w-md">
          <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-faint" />
          <input id="cari-fitur" value={q} onChange={(e) => setQ(e.target.value)} placeholder={eco === "stocks" ? "Cari di Saham: broker, valuasi, kepemilikan…" : "Cari di Kripto: whale, funding, likuidasi…"} className="input w-full pl-9" />
        </div>
        <span className="text-[12px] text-fg-faint">Menampilkan alat {cur.verb}: {groups.reduce((n, g) => n + g.items.length, 0)} dari {countFeatures(eco)}</span>
      </div>

      {groups.length === 0 && <p className="rounded-xl bg-raised/40 px-4 py-3 text-[13px] text-fg-dim">Tidak ada fitur {cur.verb} yang cocok dengan &quot;{q}&quot;. Coba pindah ke {eco === "stocks" ? "Kripto" : "Saham"}.</p>}

      <div className="grid gap-4 lg:grid-cols-2">
        {groups.map((g) => {
          const Icon = icons[g.id];
          return (
            <section key={g.id} className="overflow-hidden rounded-2xl border border-line bg-panel">
              <div className="h-1" style={{ background: cur.color }} />
              <div className="p-4">
                <h2 className="flex items-center gap-2.5 text-[15px] font-semibold">
                  {Icon && <span className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: `${cur.color}22`, color: cur.color }}><Icon size={16} aria-hidden /></span>}
                  {g.label}
                  <span className="ml-auto flex items-center gap-1.5">
                    <span className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold tracking-wide" style={{ background: `${cur.color}22`, color: cur.color }}>{eco === "stocks" ? "SAHAM" : "KRIPTO"}</span>
                    <span className="chip text-fg-faint">{g.items.length}</span>
                  </span>
                </h2>
                {g.desc && <p className="mt-1.5 text-[12.5px] leading-relaxed text-fg-dim">{g.desc}</p>}
                <ul className="mt-3 divide-y divide-line/60">
                  {g.items.map((l) => (
                    <li key={l.id}>
                      <Link href={l.href} className="group flex items-baseline gap-3 rounded-lg px-1 py-2 transition hover:bg-raised/50">
                        <span className="min-w-0 flex-1">
                          <span className="text-[13px] font-medium group-hover:text-[color:var(--eco)]">{l.label}</span>
                          {l.parent && <span className="ml-1.5 text-[11px] text-fg-faint">· {l.parent}</span>}
                          {l.desc && <span className="block text-[12px] leading-snug text-fg-dim">{l.desc}</span>}
                        </span>
                        <ArrowRight size={14} aria-hidden className="shrink-0 text-fg-faint group-hover:text-[color:var(--eco)]" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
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
