import type { MetadataRoute } from "next";
import { getAllPosts } from "@/lib/blog";
import { PRODUCTS, isSellableProduct } from "@/lib/catalog";
import { siteUrl } from "@/lib/site-url";
import deals from "@/../affiliate-data/dealstore-data.json";

const BASE = siteUrl();

/** sitemap.xml — 랜딩·상품·정책 페이지를 검색엔진에 노출한다. */
export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const statics: MetadataRoute.Sitemap = [
    { url: `${BASE}/`, lastModified: now, changeFrequency: "daily", priority: 1.0 },
    { url: `${BASE}/pricing`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${BASE}/terms`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    { url: `${BASE}/privacy`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    { url: `${BASE}/refunds`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    { url: `${BASE}/tokushoho`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    { url: `${BASE}/support`, lastModified: now, changeFrequency: "monthly", priority: 0.4 },
    { url: `${BASE}/blog`, lastModified: now, changeFrequency: "weekly", priority: 0.6 },
    { url: `${BASE}/dealstore`, lastModified: now, changeFrequency: "weekly", priority: 0.7 },
  ];
  const nichePlatforms = new Set<string>();
  Object.values(deals.stores as Record<string, { deals: { platform: string }[] }>).forEach((s) =>
    s.deals.forEach((d) => nichePlatforms.add(d.platform))
  );
  const slugify = (n: string) => n.toLowerCase().replace(/[^a-z0-9가-힣]+/g, "-").replace(/^-|-$/g, "");
  const niche: MetadataRoute.Sitemap = [...nichePlatforms].map((p) => ({
    url: `${BASE}/dealstore/${slugify(p)}`,
    lastModified: now,
    changeFrequency: "weekly" as const,
    priority: 0.6,
  }));
  const products: MetadataRoute.Sitemap = PRODUCTS.filter((p) => isSellableProduct(p.id)).map((p) => ({
    url: `${BASE}/product/${p.id}`,
    lastModified: now,
    changeFrequency: "weekly" as const,
    priority: 0.8,
  }));
  const posts: MetadataRoute.Sitemap = getAllPosts().map((p) => ({
    url: `${BASE}/blog/${p.slug}`,
    lastModified: new Date(`${p.date}T00:00:00+09:00`),
    changeFrequency: "yearly" as const,
    priority: 0.7,
  }));
  return [...statics, ...products, ...posts, ...niche];
}
