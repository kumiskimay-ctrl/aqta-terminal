import { BellRing, Building2, FlaskConical, Gauge, Landmark, Radar, type LucideIcon } from "lucide-react";
import { PLANS } from "@/server/billing";
import { GoogleButton, TrustNote } from "./GoogleButton";
import { LocalAuth } from "./LocalAuth";

const rp = (n: number) => `Rp${n.toLocaleString("id-ID")}`;

const FEATURES: { icon: LucideIcon; tone: string; title: string; hook: string; body: string }[] = [
  { icon: Gauge, tone: "text-tick bg-tick/10 border-tick/30", title: "Sinyal & Trade Plan per gaya", hook: "Tahu kapan masuk, di mana keluar, dan berapa risikonya.", body: "Harian, swing, dan jangka panjang dibaca dengan jendela waktu berbeda, lengkap dengan zona masuk, stop, target, dan alasannya." },
  { icon: Radar, tone: "text-wallet bg-wallet/10 border-wallet/30", title: "Arus uang besar", hook: "Lihat jejak asing dan pemain besar sebelum ramai dibahas.", body: "Arus asing dan pelaku di saham BEI, serta whale, funding, dan likuidasi di kripto." },
  { icon: Building2, tone: "text-violet bg-violet/10 border-violet/30", title: "Siapa pemilik sebuah saham", hook: "Kenali siapa yang memegang, bukan hanya harganya.", body: "Struktur pemilik dari data KSEI, free float, dan jaringan pemegang, supaya risiko saham sempit terlihat dari awal." },
  { icon: Landmark, tone: "text-warn bg-warn/10 border-warn/30", title: "Fundamental yang mudah dibaca", hook: "Pendapatan, laba, utang, dan valuasi tanpa spreadsheet.", body: "Ringkasan kesehatan emiten yang disesuaikan dengan jenis usahanya, termasuk bank." },
  { icon: FlaskConical, tone: "text-up bg-up/10 border-up/30", title: "Quant Lab yang jujur", hook: "Strategi diuji ketat, dan kegagalannya ikut ditampilkan.", body: "Uji data di luar sampel, biaya transaksi, dan acak ribuan kali. Kalau belum terbukti, kami bilang belum terbukti." },
  { icon: BellRing, tone: "text-down bg-down/10 border-down/30", title: "Peringatan otomatis", hook: "Data terisi sendiri, tanpa impor dan tanpa begadang.", body: "Pantau pergerakan penting dan risiko yang muncul, tanpa membuka puluhan situs." },
];

export function Showcase() {
  return (
    <section aria-labelledby="unggulan">
      <div className="mx-auto max-w-2xl text-center">
        <p className="text-[12.5px] font-bold uppercase tracking-[0.14em] text-tick">Yang Anda dapat</p>
        <h2 id="unggulan" className="mt-2 text-[26px] font-extrabold leading-tight tracking-tight sm:text-[36px]">Berhenti menebak. Mulai membaca pasar dengan bukti.</h2>
        <p className="mt-3 text-[15px] leading-relaxed text-fg-dim">Enam hal yang biasanya tersebar di banyak situs, sekarang ada di satu akun.</p>
      </div>
      <ul className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f) => (
          <li key={f.title} className="group rounded-3xl border border-line/40 bg-surface/50 p-5 backdrop-blur transition hover:-translate-y-1 hover:border-tick/40">
            <span className={`inline-flex h-11 w-11 items-center justify-center rounded-2xl border ${f.tone}`}><f.icon className="h-5 w-5" aria-hidden /></span>
            <h3 className="mt-4 text-[16px] font-bold leading-snug">{f.title}</h3>
            <p className="mt-1 text-[14px] font-semibold leading-snug text-fg">{f.hook}</p>
            <p className="mt-2 text-[13px] leading-relaxed text-fg-dim">{f.body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Honesty() {
  return (
    <section aria-labelledby="jujur" className="relative overflow-hidden rounded-3xl border border-tick/25 bg-gradient-to-br from-tick/10 via-surface/50 to-transparent p-6 sm:p-9">
      <div className="grid gap-6 md:grid-cols-[1.1fr_1fr] md:items-center">
        <div>
          <p className="text-[12.5px] font-bold uppercase tracking-[0.14em] text-tick">Kenapa bisa dipercaya</p>
          <h2 id="jujur" className="mt-2 text-[24px] font-extrabold leading-tight tracking-tight sm:text-[32px]">Terminal yang berani bilang &quot;belum terbukti&quot;.</h2>
          <p className="mt-3 text-[14.5px] leading-relaxed text-fg-dim">Banyak alat menjual keyakinan. Kami menjual kejelasan: setiap sinyal membawa alasan, tingkat keyakinan, dan batas risikonya. Pada pengujian 10.000 aturan trading, tidak ada yang lolos standar kami. Hasil itu kami tampilkan apa adanya, karena lebih berguna tahu mana yang tidak bisa diandalkan.</p>
        </div>
        <ul className="grid gap-2.5 text-[13.5px]">
          {["Setiap sinyal disertai alasan dan peringatan", "Strategi diuji di data yang tidak dipakai untuk menyetelnya", "Biaya transaksi ikut dihitung", "Tanpa janji untung dan tanpa sinyal ajaib"].map((t) => (
            <li key={t} className="flex items-start gap-2.5 rounded-2xl border border-line/40 bg-canvas/50 px-4 py-3 text-fg"><span aria-hidden className="mt-0.5 text-tick">✓</span>{t}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function PricingTeaser() {
  const base = PLANS[0].price;
  return (
    <section aria-labelledby="harga-singkat" className="text-center">
      <p className="text-[12.5px] font-bold uppercase tracking-[0.14em] text-tick">Harga</p>
      <h2 id="harga-singkat" className="mt-2 text-[26px] font-extrabold tracking-tight sm:text-[34px]">Mulai dari {rp(base)} per bulan</h2>
      <p className="mx-auto mt-2 max-w-lg text-[14.5px] text-fg-dim">Paket berjangka, tanpa tagihan otomatis. Makin lama paketnya, makin hemat.</p>
      <ul className="mx-auto mt-7 grid max-w-3xl gap-3 sm:grid-cols-3">
        {PLANS.map((p, i) => {
          const months = Math.round(p.days / 30);
          const save = base * months - p.price;
          return (
            <li key={p.id} className={`rounded-3xl border p-5 ${i === 2 ? "border-tick/50 bg-tick/10 shadow-[0_20px_60px_-30px_rgba(0,230,138,0.6)]" : "border-line/40 bg-surface/50"}`}>
              {i === 2 && <p className="mb-1 text-[11px] font-bold uppercase tracking-wider text-tick">Paling hemat</p>}
              <p className="text-[14px] font-semibold text-fg-dim">{p.label}</p>
              <p className="mt-1 font-mono text-[26px] font-extrabold tracking-tight">{rp(p.price)}</p>
              <p className="mt-1 h-4 text-[12px] text-up">{save > 0 ? `Hemat ${rp(save)}` : "\u00A0"}</p>
            </li>
          );
        })}
      </ul>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <GoogleButton size="lg" label="Mulai dengan Google" />
        <a href="/harga" className="inline-flex h-13 items-center rounded-full border border-line-strong px-6 text-[14.5px] font-semibold text-fg transition hover:border-tick/50">Lihat rincian harga</a>
      </div>
      <TrustNote className="mx-auto mt-4 max-w-md text-left" />
    </section>
  );
}

export function FinalCta() {
  return (
    <section aria-labelledby="mulai" className="relative overflow-hidden rounded-[2rem] border border-tick/30 bg-gradient-to-br from-tick/15 via-surface/60 to-wallet/10 px-6 py-12 text-center sm:px-12">
      <h2 id="mulai" className="mx-auto max-w-2xl text-[28px] font-extrabold leading-tight tracking-tight sm:text-[40px]">Siap membaca pasar dengan lebih tenang?</h2>
      <p className="mx-auto mt-3 max-w-md text-[15px] text-fg-dim">Masuk dengan satu klik lewat Google, atau buat akun dengan ID dan kata sandi. Tanpa impor data.</p>
      <div className="mt-7"><GoogleButton size="lg" /></div>
      <TrustNote className="mx-auto mt-4 max-w-md text-left" />
      <div className="mx-auto mt-8 flex max-w-sm items-center gap-3 text-[12px] text-fg-faint"><span className="h-px flex-1 bg-line/60" />atau tanpa Google<span className="h-px flex-1 bg-line/60" /></div>
      <LocalAuth />
      <p className="mt-6 text-[12px] text-fg-faint">Bukan saran investasi. Keputusan tetap di tangan Anda.</p>
    </section>
  );
}
