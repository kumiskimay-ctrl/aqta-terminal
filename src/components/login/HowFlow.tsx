import { ChevronRight, ChevronDown, Check, TriangleAlert } from "lucide-react";

/** Alur penjelasan di bagian atas login: informasi berserakan, disaring tiga pemeriksa, jadi satu lampu lalu lintas. Contoh tampilan, bukan data pasar. */

const CRYPTO = ["Harga koin", "Gerak paus", "Funding", "Likuidasi", "On-chain"];
const STOCK = ["Laporan keuangan", "Pemilik saham", "Dana asing", "Valuasi", "Berita"];
const TILT = ["-rotate-3", "rotate-2", "-rotate-1", "rotate-3", "-rotate-2"];

const CHECKS: { name: string; hint: string; ok: boolean }[] = [
  { name: "Grafik harga", hint: "Arah dan titik masuk", ok: true },
  { name: "Statistik masa lalu", hint: "Pernah terbukti atau tidak", ok: true },
  { name: "Keadaan sekitar", hint: "Ekonomi, suasana pasar", ok: false },
];

function Light({ on, c, label }: { on?: boolean; c: string; label: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className={`h-9 w-9 rounded-full ring-2 ${on ? `${c} shadow-[0_0_24px_2px_var(--color-up)] ring-white/30` : "bg-raised ring-line"}`} />
      <span className={`text-[13px] font-bold ${on ? "text-fg" : "text-fg-faint"}`}>{label}</span>
    </div>
  );
}

function Step({ n, title, children, foot }: { n: number; title: string; children: React.ReactNode; foot: string }) {
  return (
    <div className="flex h-full flex-col rounded-3xl border border-line/40 bg-surface/50 p-4 backdrop-blur sm:p-5">
      <p className="flex items-center gap-2 text-[14px] font-bold"><span className="grid h-6 w-6 place-items-center rounded-full bg-tick text-[12px] font-extrabold text-canvas">{n}</span>{title}</p>
      <div className="mt-4 flex-1">{children}</div>
      <p className="mt-4 border-t border-line/40 pt-3 text-[12.5px] leading-snug text-fg-dim">{foot}</p>
    </div>
  );
}

export function HowFlow() {
  return (
    <section aria-label="Cara kerja singkat" className="mx-auto max-w-5xl">
      <div className="grid items-stretch gap-3 md:grid-cols-[1fr_auto_1fr_auto_1fr]">
        <Step n={1} title="Informasi ada di mana-mana" foot="Belasan situs, ratusan angka, sering saling bertentangan. Biasanya Anda yang harus merangkumnya.">
          <div className="flex flex-wrap gap-2">
            {CRYPTO.map((t, i) => <span key={t} className={`${TILT[i % 5]} rounded-full border border-wallet/50 bg-wallet/10 px-3 py-1 text-[12.5px] font-semibold text-wallet`}>{t}</span>)}
            {STOCK.map((t, i) => <span key={t} className={`${TILT[(i + 2) % 5]} rounded-full border border-tick/50 bg-tick/10 px-3 py-1 text-[12.5px] font-semibold text-tick`}>{t}</span>)}
          </div>
          <p className="mt-3 flex gap-3 text-[11.5px] text-fg-faint"><span className="text-wallet">● Kripto</span><span className="text-tick">● Saham</span></p>
        </Step>

        <div aria-hidden className="grid place-items-center text-tick"><ChevronRight className="hidden h-7 w-7 md:block" /><ChevronDown className="h-7 w-7 md:hidden" /></div>

        <Step n={2} title="Tiga pemeriksa menilai" foot="Arah baru diberikan kalau mereka sepakat. Kalau ada yang berlawanan, keyakinan turun dan alasannya ditulis.">
          <ul className="flex flex-col gap-2">
            {CHECKS.map((c) => (
              <li key={c.name} className={`flex items-center gap-3 rounded-2xl border px-3 py-2.5 ${c.ok ? "border-up/30 bg-up/5" : "border-warn/40 bg-warn/5"}`}>
                <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${c.ok ? "bg-up/20 text-up" : "bg-warn/20 text-warn"}`}>{c.ok ? <Check className="h-4 w-4" aria-hidden /> : <TriangleAlert className="h-4 w-4" aria-hidden />}</span>
                <span className="min-w-0"><span className="block text-[13.5px] font-bold leading-tight">{c.name}</span><span className="block text-[12px] text-fg-dim">{c.hint}</span></span>
              </li>
            ))}
          </ul>
        </Step>

        <div aria-hidden className="grid place-items-center text-tick"><ChevronRight className="hidden h-7 w-7 md:block" /><ChevronDown className="h-7 w-7 md:hidden" /></div>

        <Step n={3} title="Satu jawaban yang jelas" foot="Lengkap dengan tingkat keyakinan, alasan, batas rugi, dan tanda kapan penilaian gugur. Gambar ini hanya contoh tampilan.">
          <div className="flex items-center gap-5">
            <div className="flex flex-col gap-2.5 rounded-3xl border border-line bg-canvas/70 p-3">
              <Light on c="bg-up shadow-up/60" label="NAIK" />
              <Light c="" label="TUNGGU" />
              <Light c="" label="TURUN" />
            </div>
            <ul className="flex flex-col gap-1.5 text-[12.5px] text-fg-dim">
              {["Keyakinan: sedang", "Alasan ditulis", "Batas rugi ditentukan", "Skenario lain disebut"].map((t) => <li key={t} className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 shrink-0 text-tick" aria-hidden />{t}</li>)}
            </ul>
          </div>
        </Step>
      </div>
    </section>
  );
}
