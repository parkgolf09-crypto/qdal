import type { Metadata } from "next";
import Link from "next/link";
import { BLOG_CATEGORY, getAllPosts } from "@/lib/blog";
import { siteUrl } from "@/lib/site-url";

/**
 * /blog — 四柱推命コラム一覧
 * SEO/AEO/GEO: 정적 프리렌더 + ItemList 구조화 데이터.
 */
export const dynamic = "force-static";

const BASE = siteUrl();

export const metadata: Metadata = {
  title: `${BLOG_CATEGORY} | 四柱推命◆ほしよみ堂の占い`,
  description:
    "四柱推命の基礎から十星・大運・神殺まで、日本語でわかりやすく解説するコラム。生年月日から読む東洋命理の読み方を、鑑定レポートの視点でお届けします。",
  alternates: { canonical: "/blog" },
  openGraph: {
    type: "website",
    locale: "ja_JP",
    url: `${BASE}/blog`,
    title: `${BLOG_CATEGORY} | 四柱推命◆ほしよみ堂の占い`,
    description:
      "四柱推命の基礎から十星・大運・神殺まで、日本語でわかりやすく解説するコラム。",
  },
};

const fmtDate = (iso: string) =>
  new Date(`${iso}T00:00:00+09:00`).toLocaleDateString("ja-JP", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

export default function BlogIndexPage() {
  const posts = getAllPosts();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: BLOG_CATEGORY,
    url: `${BASE}/blog`,
    description: metadata.description,
    mainEntity: {
      "@type": "ItemList",
      itemListElement: posts.map((p, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: `${BASE}/blog/${p.slug}`,
        name: p.title,
      })),
    },
  };

  return (
    <main className="page legal blog">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className="legal-head">
        <span className="seal" aria-hidden="true">命</span>
        <h1 className="page-h">{BLOG_CATEGORY}</h1>
      </div>
      <p className="page-lead">
        四柱推命の読み方を、鑑定レポートと同じ視点で日本語のコラムにまとめています。
        生年月日から命式を読む東洋命理の基礎知識を、無理なく続けて読める記事でお届けします。
      </p>

      {posts.length === 0 ? (
        <p style={{ marginTop: 24 }}>記事を準備中です。しばらくしてからご覧ください。</p>
      ) : (
        <ul className="blog-list">
          {posts.map((p) => (
            <li key={p.slug} className="blog-item">
              <Link href={`/blog/${p.slug}`} className="blog-item-link">
                <span className="blog-item-cat">{p.category}</span>
                <span className="blog-item-title">{p.title}</span>
                <span className="blog-item-desc">{p.description}</span>
                <span className="blog-item-meta">
                  <time dateTime={p.date}>{fmtDate(p.date)}</time>
                  <span aria-hidden="true"> · </span>
                  <span>{p.readingMinutes}分で読めます</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <nav className="foot-links" aria-label="ブログ関連リンク">
        <Link href="/">トップへ戻る</Link>
        <Link href="/pricing">料金プラン</Link>
        <Link href="/support">カスタマーセンター</Link>
      </nav>
    </main>
  );
}
