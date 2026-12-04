import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BLOG_CATEGORY, getAllPosts, getPost } from "@/lib/blog";
import { COMPANY } from "@/lib/legal";
import { siteUrl } from "@/lib/site-url";

/**
 * /blog/[slug] — コラム記事ページ
 * SEO/AEO/GEO: Article + BreadcrumbList + FAQPage JSON-LD, canonical, OG article.
 * 전 페이지 빌드 타임 프리렌더 — Workers 런타임 CPU 0.
 */
const BASE = siteUrl();

export function generateStaticParams() {
  return getAllPosts().map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const post = getPost(params.slug);
  if (!post) return {};
  const url = `${BASE}/blog/${post.slug}`;
  return {
    title: `${post.title} | ${BLOG_CATEGORY}`,
    description: post.description,
    keywords: [post.category, ...post.tags, "四柱推命", "占い", "鑑定"],
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      locale: "ja_JP",
      url,
      title: post.title,
      description: post.description,
      publishedTime: post.date,
      modifiedTime: post.date,
      section: post.category,
      tags: post.tags,
      siteName: COMPANY.serviceName,
    },
    twitter: {
      card: "summary",
      title: post.title,
      description: post.description,
    },
    robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
    },
  };
}

const fmtDate = (iso: string) =>
  new Date(`${iso}T00:00:00+09:00`).toLocaleDateString("ja-JP", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

export default function BlogPostPage({ params }: { params: { slug: string } }) {
  const post = getPost(params.slug);
  if (!post) notFound();

  const url = `${BASE}/blog/${post.slug}`;
  const jsonLd: Record<string, unknown>[] = [
    {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: post.title,
      description: post.description,
      datePublished: post.date,
      dateModified: post.date,
      inLanguage: "ja",
      articleSection: post.category,
      keywords: post.tags.join(", "),
      mainEntityOfPage: { "@type": "WebPage", "@id": url },
      author: { "@type": "Organization", name: COMPANY.serviceName, url: BASE },
      publisher: {
        "@type": "Organization",
        name: COMPANY.serviceName,
        url: BASE,
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "ホーム", item: BASE },
        { "@type": "ListItem", position: 2, name: "ブログ", item: `${BASE}/blog` },
        { "@type": "ListItem", position: 3, name: post.title, item: url },
      ],
    },
  ];
  if (post.faqs.length > 0) {
    jsonLd.push({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: post.faqs.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    });
  }

  return (
    <main className="page legal blog">
      {jsonLd.map((ld, i) => (
        <script
          key={i}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }}
        />
      ))}

      <nav className="blog-breadcrumb" aria-label="パンくずリスト">
        <Link href="/">ホーム</Link>
        <span aria-hidden="true"> › </span>
        <Link href="/blog">ブログ</Link>
        <span aria-hidden="true"> › </span>
        <span>{post.title}</span>
      </nav>

      <div className="legal-head">
        <span className="seal" aria-hidden="true">命</span>
        <div>
          <p className="blog-cat">{post.category}</p>
          <h1 className="page-h blog-title">{post.title}</h1>
        </div>
      </div>

      <p className="blog-meta">
        <time dateTime={post.date}>{fmtDate(post.date)}</time>
        <span aria-hidden="true"> · </span>
        <span>{post.readingMinutes}分で読めます</span>
        {post.tags.length > 0 && (
          <>
            <span aria-hidden="true"> · </span>
            <span>{post.tags.join(" / ")}</span>
          </>
        )}
      </p>

      <article
        className="blog-body"
        dangerouslySetInnerHTML={{ __html: post.html }}
      />

      {post.faqs.length > 0 && (
        <section className="blog-faq">
          <h2>よくある質問</h2>
          {post.faqs.map((f, i) => (
            <details key={i}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </section>
      )}

      <aside className="blog-cta">
        <p>
          生年月日からあなたの命式を計算し、四柱原局・十星・大運を日本語レポートでお届けします。
        </p>
        <Link href="/pricing" className="btn">料金プランを見る</Link>
      </aside>

      <nav className="foot-links" aria-label="関連記事リンク">
        <Link href="/blog">コラム一覧へ</Link>
        <Link href="/pricing">料金プラン</Link>
        <Link href="/support">カスタマーセンター</Link>
      </nav>
    </main>
  );
}
