import { OrderArt } from "./Art";
import { Eye, Gauge, Languages, Layers3, ShieldAlert, Hexagon, X, Check, type LucideIcon } from "lucide-react";

/** Bagian "kenapa platform ini": manfaat bagi pengguna, tanpa angka pasar dan tanpa klaim hasil. */

const BEFORE = [
  "Belasan tab: chart di satu situs, laporan di situs lain, kepemilikan di aplikasi lain",
  "Sinyal yang saling bertentangan, tanpa tahu mana yang harus dipercaya",
  "Angka mentah tanpa penjelasan, atau klaim “pasti untung” tanpa bukti",
  "Harus mengetik, mengimpor, dan menyalin data sendiri",
];
const AFTER = [
  "Satu terminal untuk kripto dan saham Indonesia, semua saling tersambung",
  "Satu keputusan yang menggabungkan tiga sudut pandang, lengkap dengan alasannya",
  "Setiap hasil menyebut batasnya, tingkat keyakinannya, dan kapan ia gugur",
  "Data terisi otomatis dan diperbarui sepanjang hari",
];

const CARDS: { icon: LucideIcon; t: string; d: string }[] = [
  { icon: Gauge, t: "Hemat waktu riset", d: "Ribuan saham dan ratusan koin disaring ke segelintir kandidat, jadi Anda mulai dari hasil, bukan dari nol." },
  { icon: ShieldAlert, t: "Risiko dihitung sebelum masuk", d: "Batas rugi, ukuran posisi, dan skenario terburuk muncul bersama sinyalnya, bukan belakangan." },
  { icon: Languages, t: "Bahasa manusia", d: "Setiap istilah dijelaskan di tempatnya. Pemula bisa membaca, ahli tetap menemukan detailnya." },
  { icon: Eye, t: "Bisa diperiksa", d: "Waktu data, metode, dan batas ditampilkan di tiap halaman. Anda tidak diminta percaya begitu saja." },
];

export function Why({ toolCount, eco }: { toolCount: number; eco: { id: string; name: string; n: number }[] }) {
  return (
    <section aria-labelledby="kenapa">
      <div className="flex flex-wrap items-center justify-between gap-6">
      <div className="max-w-2xl">
        <h2 id="kenapa" className="text-[26px] font-extrabold leading-tight tracking-tight sm:text-[34px]">Kenapa memakai AQUANT CORE?</h2>
        <p className="mt-3 text-[15px] leading-relaxed text-fg-dim">Karena keputusan yang baik butuh gambaran utuh, bukan potongan-potongan. Dan gambaran utuh seharusnya tidak memakan waktu berjam-jam setiap hari.</p>
      </div>
      <div className="hidden w-[300px] shrink-0 md:block"><OrderArt /></div>
      </div>

      <div className="mt-8 grid gap-4 lg:grid-cols-6">
        <div className="relative overflow-hidden rounded-3xl border border-line/40 bg-surface/50 p-5 backdrop-blur sm:p-6 lg:col-span-4">
          <div aria-hidden className="pointer-events-none absolute -left-16 -bottom-20 h-56 w-56 rounded-full bg-tick/10 blur-3xl" />
          <div className="relative grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-line/40 bg-canvas/50 p-4">
              <p className="text-[13px] font-bold text-fg-dim">Cara biasa</p>
              <ul className="mt-3 flex flex-col gap-2.5">
                {BEFORE.map((t) => (
                  <li key={t} className="flex gap-2 text-[13px] leading-snug text-fg-dim"><X className="mt-0.5 h-4 w-4 shrink-0 text-down/80" aria-hidden />{t}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-tick/40 bg-gradient-to-br from-tick/15 via-tick/5 to-transparent p-4 shadow-[0_0_40px_-20px_var(--color-tick)]">
              <p className="flex items-center gap-1.5 text-[13px] font-bold text-tick"><Hexagon className="h-3.5 w-3.5" aria-hidden />Dengan AQUANT CORE</p>
              <ul className="mt-3 flex flex-col gap-2.5">
                {AFTER.map((t) => (
                  <li key={t} className="flex gap-2 text-[13px] leading-snug text-fg"><Check className="mt-0.5 h-4 w-4 shrink-0 text-tick" aria-hidden />{t}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-3xl border border-tick/30 bg-gradient-to-br from-tick/15 via-surface/50 to-surface/40 p-5 backdrop-blur sm:p-6 lg:col-span-2">
          <div aria-hidden className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-tick/15 blur-3xl" />
          <div className="relative flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-tick/15 text-tick ring-1 ring-tick/30"><Layers3 className="h-5 w-5" aria-hidden /></span>
            <p className="text-[14px] font-bold leading-tight">Satu akun,<br />dua ruang kerja</p>
          </div>
          <p className="relative mt-5 flex items-baseline gap-2">
            <span className="font-mono text-[56px] font-extrabold leading-none tracking-tight text-tick">{toolCount}</span>
            <span className="text-[14px] font-semibold text-fg-dim">alat</span>
          </p>
          <ul className="relative mt-4 flex flex-col gap-2.5">
            {eco.map((e) => (
              <li key={e.id}>
                <div className="flex items-baseline justify-between text-[12.5px]"><span className="font-semibold">{e.name.replace("AQUANT ", "")}</span><span className="font-mono text-fg-dim">{e.n}</span></div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-canvas/60"><div className="h-full rounded-full bg-gradient-to-r from-tick-2 to-tick" style={{ width: `${Math.round((e.n / toolCount) * 100)}%` }} /></div>
              </li>
            ))}
          </ul>
          <p className="relative mt-4 text-[12.5px] leading-snug text-fg-dim">Pindah antar pasar tanpa pindah aplikasi dan tanpa belasan langganan terpisah.</p>
        </div>

        {CARDS.map(({ icon: I, t, d }) => (
          <div key={t} className="rounded-3xl border border-line/40 bg-surface/50 p-5 backdrop-blur transition-colors duration-300 hover:border-tick/40 lg:col-span-3 xl:col-span-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-tick/25 to-tick/5 text-tick ring-1 ring-tick/30"><I className="h-5 w-5" aria-hidden /></span>
            <p className="mt-3 text-[15px] font-bold">{t}</p>
            <p className="mt-1 text-[13px] leading-snug text-fg-dim">{d}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
