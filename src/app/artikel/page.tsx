import type { Metadata } from "next";
import Link from "next/link";
import { ArticleShell } from "@/components/legal/ArticleShell";
import { ARTICLES, SITE, fmtDate } from "@/lib/articles";

export const metadata: Metadata = {
  title: "Artikel: belajar membaca pasar kripto dan saham Indonesia · AQUANT CORE",
  description: "Panduan singkat dan jujur untuk membaca funding rate, likuidasi, arus asing, valuasi saham, manajemen risiko, dan backtest. Bahasa sederhana, tanpa janji untung.",
  alternates: { canonical: "/artikel" },
  openGraph: { type: "website", url: `${SITE}/artikel`, title: "Artikel AQUANT CORE", description: "Panduan membaca pasar kripto dan saham Indonesia dengan bahasa sederhana." },
};

const JSONLD = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "CollectionPage", "@id": `${SITE}/artikel#page`, url: `${SITE}/artikel`, name: "Artikel AQUANT CORE", inLanguage: "id-ID", isPartOf: { "@id": `${SITE}/#web` } },
    { "@type": "ItemList", itemListElement: ARTICLES.map((a, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE}/artikel/${a.slug}`, name: a.title })) },
    { "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "AQUANT CORE", item: SITE }, { "@type": "ListItem", position: 2, name: "Artikel", item: `${SITE}/artikel` }] },
  ],
};

export default function ArtikelIndex() {
  const list = [...ARTICLES].sort((a, b) => b.published.localeCompare(a.published));
  return (
    <ArticleShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSONLD) }} />
      <div className="mx-auto max-w-5xl px-5 pt-12">
        <h1 className="text-[32px] font-extrabold leading-tight tracking-tight sm:text-[42px]">Belajar membaca pasar</h1>
        <p className="mt-3 max-w-2xl text-[16px] leading-relaxed text-fg-dim">Panduan singkat untuk memahami data yang sering dipakai di kripto dan saham Indonesia: apa artinya, cara membacanya, dan di mana batasnya. Tanpa janji untung.</p>
        <ul className="mt-10 grid gap-4 sm:grid-cols-2">
          {list.map((a) => (
            <li key={a.slug}>
              <Link href={`/artikel/${a.slug}`} className="group flex h-full flex-col rounded-3xl border border-line/40 bg-surface/50 p-5 transition hover:border-tick/40">
                <span className="text-[12px] font-semibold text-tick">{a.category}</span>
                <h2 className="mt-2 text-[18px] font-bold leading-snug group-hover:text-tick">{a.title}</h2>
                <p className="mt-2 flex-1 text-[14px] leading-relaxed text-fg-dim">{a.description}</p>
                <p className="mt-4 text-[12px] text-fg-faint">{fmtDate(a.published)} · {a.minutes} menit baca</p>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </ArticleShell>
  );
}
