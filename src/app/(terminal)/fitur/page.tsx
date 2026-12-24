"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Pills } from "@/components/ui";
import { GOALS, countFeatures, featureGroups, matches } from "@/lib/featureMap";
import { STOCKS_NAV, NAV } from "@/lib/nav";

type Eco = "stocks" | "crypto";

function FiturInner() {
  const params = useSearchParams();
  const [eco, setEco] = useState<Eco>(params.get("eco") === "crypto" ? "crypto" : "stocks");
  const [q, setQ] = useState("");
  const groups = featureGroups(eco)
    .map((g) => ({ ...g, items: g.items.filter((l) => l.id !== "fitur" && l.id !== "s-fitur" && matches(l, q)) }))
    .filter((g) => g.items.length > 0);
  const goals = GOALS.filter((g) => g.eco === eco);
  const n = countFeatures(eco);
  const icons = Object.fromEntries((eco === "stocks" ? STOCKS_NAV : NAV).map((c) => [c.id, c.icon]));

  return (
    <div className="flex min-h-full flex-col gap-4 p-3 sm:p-4">
      <header className="rounded-2xl border border-line bg-surface/60 px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[18px] font-semibold">Peta Fitur</h1>
            <p className="mt-1 max-w-2xl text-[12.5px] leading-relaxed text-fg-dim">
              {n} alat, dikelompokkan menurut tujuan Anda. Mulai dari pertanyaan &quot;saya ingin&hellip;&quot; di bawah, atau telusuri tiap kelompok. Daftar ini sama persis dengan menu di sisi kiri.
            </p>
          </div>
          <Pills<Eco> options={[["stocks", "Saham (IDX)"], ["crypto", "Kripto"]]} value={eco} onChange={setEco} />
        </div>
      </header>

      <section aria-label="Saya ingin">
        <h2 className="mb-2 px-1 text-[12px] font-medium tracking-wide text-fg-faint uppercase">Saya ingin&hellip;</h2>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {goals.map((g) => (
            <Link key={g.href} href={g.href} className="panel rounded-xl px-4 py-3 text-[13px] font-medium transition hover:border-tick/50 hover:text-tick">
              {g.text}
              <span aria-hidden className="ml-1.5 text-fg-faint">&rarr;</span>
            </Link>
          ))}
        </div>
      </section>

      <div>
        <label className="sr-only" htmlFor="cari-fitur">Cari fitur</label>
        <input id="cari-fitur" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari fitur, mis. broker, valuasi, whale, funding…" className="input w-full max-w-md" />
      </div>

      {groups.length === 0 && <p className="rounded-xl bg-raised/40 px-4 py-3 text-[13px] text-fg-dim">Tidak ada fitur yang cocok dengan &quot;{q}&quot;.</p>}

      <div className="grid gap-4 lg:grid-cols-2">
        {groups.map((g) => {
          const Icon = icons[g.id];
          return (
            <section key={g.id} className="panel rounded-2xl p-4">
              <h2 className="flex items-center gap-2 text-[15px] font-semibold">
                {Icon && <Icon size={16} className="text-tick" aria-hidden />}
                {g.label}
                <span className="chip ml-auto text-fg-faint">{g.items.length}</span>
              </h2>
              {g.desc && <p className="mt-1 text-[12.5px] leading-relaxed text-fg-dim">{g.desc}</p>}
              <ul className="mt-3 divide-y divide-line/60">
                {g.items.map((l) => (
                  <li key={l.id}>
                    <Link href={l.href} className="group flex items-baseline gap-3 rounded-lg px-1 py-2 transition hover:bg-raised/50">
                      <span className="min-w-0 flex-1">
                        <span className="text-[13px] font-medium group-hover:text-tick">{l.label}</span>
                        {l.parent && <span className="ml-1.5 text-[11px] text-fg-faint">· {l.parent}</span>}
                        {l.desc && <span className="block text-[12px] leading-snug text-fg-dim">{l.desc}</span>}
                      </span>
                      <span aria-hidden className="text-fg-faint group-hover:text-tick">&rarr;</span>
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
