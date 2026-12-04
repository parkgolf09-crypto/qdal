import { BLOG_CATEGORY, getAllPosts } from "@/lib/blog";
import { COMPANY } from "@/lib/legal";
import { siteUrl } from "@/lib/site-url";

/**
 * /blog/feed.xml — RSS 2.0 피드
 * 블로그 발행 자동화(검색엔진·SNS·뉴스레터)에 활용.
 * 빌드 타임 프리렌더 — 콘텐츠는 배포 시점 기준.
 */
export const dynamic = "force-static";

const BASE = siteUrl();

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function GET() {
  const posts = getAllPosts();
  const items = posts
    .map(
      (p) => `    <item>
      <title>${esc(p.title)}</title>
      <link>${BASE}/blog/${p.slug}</link>
      <guid isPermaLink="true">${BASE}/blog/${p.slug}</guid>
      <pubDate>${new Date(`${p.date}T00:00:00+09:00`).toUTCString()}</pubDate>
      <category>${esc(p.category)}</category>
      <description>${esc(p.description)}</description>
    </item>`
    )
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${esc(COMPANY.serviceName)} ${esc(BLOG_CATEGORY)}</title>
    <link>${BASE}/blog</link>
    <atom:link href="${BASE}/blog/feed.xml" rel="self" type="application/rss+xml" />
    <description>${esc(BLOG_CATEGORY)} — 四柱推命の読み方を日本語で解説するコラム</description>
    <language>ja</language>
${items}
  </channel>
</rss>`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
