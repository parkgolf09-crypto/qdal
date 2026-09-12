/**
 * product-mapping.ts
 * 상품 ID ↔ 챕터 티어 ↔ 챕터 목록 ↔ 상품 컨텍스트(프롬프트) 매핑.
 *
 * 【2026-09】신규 통합 프롬프트 시스템(lib/prompts/ + gpt-service.ts)이 도입되었다.
 *  - 새 코드는 lib/prompts의 planIdFromProduct()를 사용한다 (20~24챕터 고품질 구성).
 *  - 이 파일은 레거시 report / report-pdf 라우트 호환용으로 유지된다.
 * - 상품이 추가되면 PRODUCT_TIER와 lib/prompts/index.ts의 PRODUCT_PLAN 둘 다에 한 줄씩 추가한다.
 */
import {
  CHAPTERS,
  PRODUCT_CHAPTERS,
  PRODUCT_CONTEXT,
  type ChapterDef,
  type ProductTier,
} from "./chapters";

/** 상품 ID → 챕터 티어 (catalog.ts의 PRODUCTS id와 정확히 1:1) */
export const PRODUCT_TIER: Record<string, ProductTier> = {
  "saju-light": "basic",
  "saju-standard": "standard",
  "saju-premium": "premium",
  "saju-full": "full",
  "saju-compat": "compat",
  "saju-wealth": "wealth",
  "saju-monthly": "monthly",
  "saju-yearly": "yearly",
};

/** 유효한 ProductTier 값만 통과 (report API의 body.tier 검증용) */
export function isProductTier(v: string): v is ProductTier {
  return Object.prototype.hasOwnProperty.call(PRODUCT_CHAPTERS, v);
}

/** 상품 ID → 티어 (모르는 ID는 basic으로 안전 폴백) */
export function productTier(productId: string): ProductTier {
  return PRODUCT_TIER[productId] ?? "basic";
}

/** 티어 → 상품 ID (기존 report API의 tier→product 역매핑 대체) */
export function productIdForTier(tier: ProductTier): string {
  for (const [pid, t] of Object.entries(PRODUCT_TIER)) {
    if (t === tier) return pid;
  }
  return "saju-light";
}

/** 상품 ID → 그 상품이 받을 챕터 목록 (순서 보장, 누락 챕터는 자동 제거) */
export function chaptersForProduct(productId: string): ChapterDef[] {
  const ids = PRODUCT_CHAPTERS[productTier(productId)] ?? [];
  return ids.map((id) => CHAPTERS[id]).filter(Boolean);
}

/** 티어 → 챕터 목록 */
export function chaptersForTier(tier: ProductTier): ChapterDef[] {
  const ids = PRODUCT_CHAPTERS[tier] ?? [];
  return ids.map((id) => CHAPTERS[id]).filter(Boolean);
}

/** 상품 ID → 상품별 프롬프트 컨텍스트(시스템 프롬프트에 붙는 상품 성격 문구) */
export function productContextFor(productId: string): string {
  return PRODUCT_CONTEXT[productTier(productId)];
}

/**
 * productId / tier 두 형태의 요청을 모두 받아 정규화.
 * - productId가 있으면 그것이 우선 (오타 tier보다 정확한 매핑)
 * - 둘 다 없으면 basic
 */
export function resolveTier(opts: { productId?: unknown; tier?: unknown }): ProductTier {
  if (typeof opts.productId === "string" && PRODUCT_TIER[opts.productId]) {
    return PRODUCT_TIER[opts.productId];
  }
  if (typeof opts.tier === "string" && isProductTier(opts.tier)) {
    return opts.tier;
  }
  return "basic";
}
