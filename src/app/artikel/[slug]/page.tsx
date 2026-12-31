import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArticleShell } from "@/components/legal/ArticleShell";
import { ARTICLES, ARTICLE_BY_SLUG, SITE, articleUrl, fmtDate } from "@/lib/articles";

export const dynamicParams = false;
export function generateStaticParams() {
  return ARTICLES.map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const a = ARTICLE_BY_SLUG.get(slug);
  if (!a) return {};
  return {
    title: `${a.title} · AQUANT CORE`,
    description: a.description,
    alternates: { canonical: `/artikel/${a.slug}` },
    openGraph: { type: "article", url: articleUrl(a.slug), title: a.title, description: a.description, publishedTime: `${a.published}T00:00:00+07:00`, modifiedTime: `${a.updated}T00:00:00+07:00`, siteName: "AQUANT CORE", locale: "id_ID" },
    twitter: { card: "summary", title: a.title, description: a.description },
  };
}

export default async function ArtikelPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const a = ARTICLE_BY_SLUG.get(slug);
  if (!a) notFound();
  const related = a.related.map((s) => ARTICLE_BY_SLUG.get(s)).filter((x): x is NonNullable<typeof x> => !!x);

  const jsonld = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        "@id": `${articleUrl(a.slug)}#article`,
        headline: a.title,
        description: a.description,
        inLanguage: "id-ID",
        datePublished: `${a.published}T00:00:00+07:00`,
        dateModified: `${a.updated}T00:00:00+07:00`,
        mainEntityOfPage: articleUrl(a.slug),
        articleSection: a.category,
        author: { "@id": `${SITE}/#org` },
        publisher: { "@id": `${SITE}/#org` },
        isPartOf: { "@id": `${SITE}/#web` },
      },
      { "@type": "FAQPage", mainEntity: a.faq.map(([q, ans]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: ans } })) },
      { "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "AQUANT CORE", item: SITE }, { "@type": "ListItem", position: 2, name: "Artikel", item: `${SITE}/artikel` }, { "@type": "ListItem", position: 3, name: a.title, item: articleUrl(a.slug) }] },
    ],
  };

  return (
    <ArticleShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonld) }} />
      <article className="mx-auto max-w-2xl px-5 pt-10">
        <nav aria-label="Jejak halaman" className="text-[12.5px] text-fg-faint"><Link href="/artikel" className="hover:text-fg">Artikel</Link> / {a.category}</nav>
        <h1 className="mt-3 text-[30px] font-extrabold leading-tight tracking-tight sm:text-[38px]">{a.title}</h1>
        <p className="mt-3 text-[12.5px] text-fg-faint">
          Ditulis tim AQUANT CORE · Diterbitkan <time dateTime={a.published}>{fmtDate(a.published)}</time>
          {a.updated !== a.published && <> · Diperbarui <time dateTime={a.updated}>{fmtDate(a.updated)}</time></>} · {a.minutes} menit baca
        </p>

        <p className="mt-6 rounded-2xl border border-tick/30 bg-tick/10 p-4 text-[15px] leading-relaxed text-fg"><span className="font-bold text-tick">Singkatnya: </span>{a.answer}</p>

        <div className="mt-8 space-y-8 text-[15.5px] leading-[1.75] text-fg/90">
          {a.blocks.map((b) => (
            <section key={b.h}>
              <h2 className="text-[22px] font-bold leading-snug tracking-tight text-fg">{b.h}</h2>
              {b.p.map((t, i) => <p key={i} className="mt-3">{t}</p>)}
              {b.list && <ul className="mt-3 list-disc space-y-2 pl-5 marker:text-tick">{b.list.map((t) => <li key={t}>{t}</li>)}</ul>}
            </section>
          ))}
        </div>

        <section aria-labelledby="tanya" className="mt-12">
          <h2 id="tanya" className="text-[22px] font-bold tracking-tight">Pertanyaan yang sering muncul</h2>
          <dl className="mt-4 space-y-4">
            {a.faq.map(([q, ans]) => (
              <div key={q} className="rounded-2xl border border-line/40 bg-surface/50 p-4">
                <dt className="text-[15px] font-semibold">{q}</dt>
                <dd className="mt-1.5 text-[14px] leading-relaxed text-fg-dim">{ans}</dd>
              </div>
            ))}
          </dl>
        </section>

        <aside className="mt-12 rounded-3xl border border-line/40 bg-surface/50 p-6 text-center">
          <h2 className="text-[18px] font-bold">Praktikkan dengan data yang terisi otomatis</h2>
          <p className="mx-auto mt-2 max-w-md text-[14px] leading-relaxed text-fg-dim">AQUANT CORE menggabungkan chart, arus dana, kepemilikan, dan analisis dalam satu akun, dengan alasan dan batas risiko di setiap hasil.</p>
          <Link href="/login" className="mt-4 inline-flex h-11 items-center rounded-full bg-tick px-6 text-[14px] font-bold text-[#04130c] transition hover:brightness-110">Lihat AQUANT CORE</Link>
        </aside>

        {related.length > 0 && (
          <section aria-labelledby="terkait" className="mt-12">
            <h2 id="terkait" className="text-[18px] font-bold">Baca juga</h2>
            <ul className="mt-3 space-y-2">
              {related.map((r) => <li key={r.slug}><Link href={`/artikel/${r.slug}`} className="text-[15px] font-semibold text-tick hover:underline">{r.title}</Link></li>)}
            </ul>
          </section>
        )}
      </article>
    </ArticleShell>
  );
}
