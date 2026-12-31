import { ARTICLES, SITE } from "@/lib/articles";

/** Ringkasan situs untuk asisten AI dan mesin pencari generatif (format llms.txt). Hanya fakta yang bisa diverifikasi di halaman publik. */
export const dynamic = "force-static";

export function GET() {
  const body = [
    "# AQUANT CORE",
    "",
    "> Terminal riset untuk pasar kripto dan saham Indonesia (BEI). Satu akun berisi chart, arus dana besar, kepemilikan saham, valuasi, derivatif kripto, dan analisis yang selalu disertai alasan, tingkat keyakinan, dan batas risiko. Bukan broker, tidak menyimpan dana, dan bukan saran investasi.",
    "",
    "Fakta singkat:",
    "- Bahasa: Indonesia. Situs resmi: " + SITE,
    "- Dua ruang kerja: AQUANT CRYPTO (kripto, derivatif, on-chain, DeFi, makro) dan AQUANT STOCKS (saham BEI).",
    "- Masuk lewat Google atau ID dan kata sandi. Paket langganan berjangka, tanpa tagihan otomatis. Rincian harga ada di halaman harga.",
    "- Data pasar bersifat nyata dan diberi label bila berupa perkiraan. Hasil uji strategi hanya dihitung dari data nyata dan kegagalannya ikut ditampilkan.",
    "",
    "## Halaman utama",
    `- [Beranda dan penjelasan produk](${SITE}/login): apa itu AQUANT CORE, cara kerja, pertanyaan umum`,
    `- [Apa itu AQUANT CORE (Aquant Core, AquantCore)](${SITE}/tentang): penjelasan singkat dan nama resmi`,
    `- [Harga](${SITE}/harga): paket langganan dan kontak`,
    `- [Artikel](${SITE}/artikel): panduan edukasi membaca pasar`,
    "",
    "## Artikel edukasi",
    ...ARTICLES.map((a) => `- [${a.title}](${SITE}/artikel/${a.slug}): ${a.description}`),
    "",
    "## Hukum",
    `- [Kebijakan privasi](${SITE}/privacy)`,
    `- [Ketentuan layanan](${SITE}/terms)`,
    "",
  ].join("\n");
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
