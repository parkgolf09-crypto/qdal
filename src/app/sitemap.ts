import type { MetadataRoute } from "next";
import { PRODUCTS, isSellableProduct } from "@/lib/catalog";
import { siteUrl } from "@/lib/site-url";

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
  ];
  const products: MetadataRoute.Sitemap = PRODUCTS.filter((p) => isSellableProduct(p.id)).map((p) => ({
    url: `${BASE}/product/${p.id}`,
    lastModified: now,
    changeFrequency: "weekly" as const,
    priority: 0.8,
  }));
  return [...statics, ...products];
}
