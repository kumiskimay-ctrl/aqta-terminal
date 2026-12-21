import { ArrowRight, Bitcoin, Landmark } from "lucide-react";
import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { LogoMark } from "@/components/Logo";
import { ECO_COOKIE, ECO_META, isEcosystem, type Ecosystem } from "@/lib/ecosystem";

export const metadata: Metadata = { title: "Pilih ekosistem · AQUANT LABS" };

const CARDS: { eco: Ecosystem; icon: typeof Bitcoin; points: string[]; status: string }[] = [
  {
    eco: "crypto",
    icon: Bitcoin,
    points: ["Pasar, heatmap, sektor, dan screener 300 koin", "Derivatif, on-chain, whale, dan DeFi", "AI Analyst, Quant, dan alat trading"],
    status: "Lengkap",
  },
  {
    eco: "stocks",
    icon: Landmark,
    points: ["Screener semua saham BEI dan heatmap", "Data tertunda dari sumber publik tidak resmi", "Sektor, valuasi, forensik, dan opportunity finder (tanpa LLM)"],
    status: "Beta",
  },
];

export default async function EcosystemPage() {
  const raw = (await headers()).get("x-aqta-user");
  const email = raw ? decodeURIComponent(raw) : null;
  const last = (await cookies()).get(ECO_COOKIE)?.value;

  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden px-5 py-10">
      <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 h-96 w-[40rem] -translate-x-1/2 rounded-full bg-tick/10 blur-3xl" />
      <div className="relative w-full max-w-3xl">
        <div className="flex items-center gap-3">
          <LogoMark size={40} />
          <div>
            <h1 className="text-[18px] font-semibold tracking-tight">Pilih ekosistem</h1>
            <p className="text-fg-dim">{email ? `Masuk sebagai ${email}. ` : ""}Satu akun, dua ruang kerja. Pilihan terakhir diingat.</p>
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {CARDS.map(({ eco, icon: Icon, points, status }) => (
            <form key={eco} action="/api/eco" method="post" className="panel flex flex-col p-5">
              <input type="hidden" name="to" value={eco} />
              <div className="flex items-center justify-between">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-raised text-tick">
                  <Icon size={20} aria-hidden />
                </span>
                <span className="chip text-fg-dim">{last === eco ? "Terakhir dipakai" : status}</span>
              </div>
              <h2 className="mt-4 text-[16px] font-semibold tracking-tight">{ECO_META[eco].label}</h2>
              <p className="text-fg-dim">{ECO_META[eco].tagline}</p>
              <ul className="mt-3 flex-1 space-y-1.5 text-[13px] text-fg-dim">
                {points.map((p) => (
                  <li key={p} className="flex gap-2">
                    <span aria-hidden className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-fg-faint" />
                    {p}
                  </li>
                ))}
              </ul>
              <button type="submit" disabled={!isEcosystem(eco)} className="mt-5 flex h-11 items-center justify-center gap-2 rounded-xl bg-tick font-semibold text-canvas outline-none transition hover:brightness-110 focus-visible:ring-2 focus-visible:ring-fg">
                Buka {ECO_META[eco].label.replace("AQUANT ", "")}
                <ArrowRight size={16} aria-hidden />
              </button>
            </form>
          ))}
        </div>
        <p className="mt-4 text-center text-[12px] text-fg-faint">Data dari sumber publik gratis. Bukan saran investasi.</p>
      </div>
    </main>
  );
}
