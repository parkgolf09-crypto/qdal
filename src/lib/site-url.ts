/**
 * site-url.ts — SEO 메타데이터용 공개 URL 결정.
 *
 * 2026-10-12: NEXT_PUBLIC_BASE_URL이 localhost인 채로 배포되면
 * sitemap.xml·robots.txt·canonical이 전부 localhost가 되어 검색/AI 엔진에
 * 아무것도 노출되지 않는다. 그래서 순서대로 판단한다:
 *   1) NEXT_PUBLIC_BASE_URL (localhost가 아닐 때)
 *   2) Vercel이 주입하는 배포 도메인 (VERCEL_PROJECT_PRODUCTION_URL → VERCEL_URL)
 *   3) NEXT_PUBLIC_BASE_URL (localhost 그대로 — 로컬 개발)
 *   4) example.com (최후 폴백)
 */
export function siteUrl(): string {
  const raw = (process.env.NEXT_PUBLIC_BASE_URL ?? "").trim();
  const cleaned = raw.replace(/\/+$/, "");
  const isLocal = !cleaned || /localhost|127\.0\.0\.1|0\.0\.0\.0/.test(cleaned);
  if (!isLocal) return cleaned;

  const vercelProd = (process.env.VERCEL_PROJECT_PRODUCTION_URL ?? "").trim();
  if (vercelProd) return `https://${vercelProd.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
  const vercel = (process.env.VERCEL_URL ?? "").trim();
  if (vercel) return `https://${vercel.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;

  return cleaned || "https://example.com";
}
