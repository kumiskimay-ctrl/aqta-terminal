import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal/LegalPage";
import { SITE } from "@/lib/articles";
import { CATALOG, TOOLS_TOTAL } from "@/lib/loginCatalog";

// Hitungan alat diturunkan dari menu (sama dengan halaman login), jangan ditulis manual.
const nCrypto = CATALOG.find((e) => e.id === "crypto")?.tools ?? 0;
const nStocks = CATALOG.find((e) => e.id === "stocks")?.tools ?? 0;

const DESC = `Apa itu AQUANT CORE (Aquant Core, AquantCore): terminal riset kripto dan saham Indonesia dengan ${TOOLS_TOTAL} alat dalam satu akun. Situs resmi aquantcore.com.`;
export const metadata: Metadata = {
  title: "Apa itu AQUANT CORE (Aquant Core)? Terminal riset kripto dan saham Indonesia",
  description: DESC,
  alternates: { canonical: "/tentang" },
  keywords: ["AQUANT CORE", "Aquant Core", "AquantCore", "aquantcore.com", "aquant core adalah", "aquant core terminal"],
};

const JSONLD = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "AboutPage", "@id": `${SITE}/tentang#page`, url: `${SITE}/tentang`, name: "Apa itu AQUANT CORE", inLanguage: "id-ID", about: { "@id": `${SITE}/#org` } },
    { "@type": "Organization", "@id": `${SITE}/#org`, name: "AQUANT CORE", alternateName: ["Aquant Core", "AquantCore", "AQUANTCORE", "aquantcore.com"], url: SITE, logo: `${SITE}/icon.png`, sameAs: ["https://www.instagram.com/aquantcore/"] },
  ],
};

export default function TentangPage() {
  return (
    <LegalPage title="Apa itu AQUANT CORE?" updated="31 Desember 2026">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSONLD) }} />
      <p>
        <b>AQUANT CORE</b> (juga ditulis <b>Aquant Core</b> atau <b>AquantCore</b>, bukan &ldquo;QuantCore&rdquo;) adalah terminal riset untuk pasar kripto dan saham Indonesia (BEI). Situs resminya
        {" "}<a href={SITE} className="underline">aquantcore.com</a>.
      </p>
      <h2>Isi singkat</h2>
      <ul>
        <li>{TOOLS_TOTAL} alat dalam satu akun: {nCrypto} untuk kripto dan {nStocks} untuk saham BEI.</li>
        <li>Dua ruang kerja: AQUANT CRYPTO dan AQUANT STOCKS.</li>
        <li>Harga, arus dana besar, kepemilikan saham, valuasi, dan derivatif kripto, dijelaskan dengan bahasa sederhana.</li>
        <li>Setiap analisis disertai alasan, tingkat keyakinan, dan batas risikonya.</li>
        <li>Langganan berjangka mulai Rp50.000, tanpa tagihan otomatis.</li>
      </ul>
      <h2>Yang bukan AQUANT CORE</h2>
      <p>AQUANT CORE bukan broker, tidak menyimpan dana, dan bukan saran investasi. Nama ini tidak berkaitan dengan perusahaan atau produk lain bernama &ldquo;QuantCore&rdquo;.</p>
      <h2>Tautan resmi</h2>
      <ul>
        <li><Link href="/login" className="underline">Beranda dan masuk</Link></li>
        <li><Link href="/harga" className="underline">Harga langganan dan kontak</Link></li>
        <li><Link href="/artikel" className="underline">Artikel belajar membaca pasar</Link></li>
        <li><a href="https://www.instagram.com/aquantcore/" className="underline" rel="noopener">Instagram @aquantcore</a></li>
      </ul>
    </LegalPage>
  );
}
