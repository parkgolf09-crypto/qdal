/**
 * ai-costs.ts — GPT 비용·마진 계산 (설정값 기반, 코드 하드코딩 금지)
 *
 * 가격표 버전: PRICE_TABLE_VERSION으로 관리. OpenAI 가격 인상 시 새 버전 추가.
 * 단위: USD per 1M tokens. gpt-4o = $2.50 input / $10.00 output (2026-09 기준).
 * 실제 환율·수수료는 ENV로 주입 (Vercel 환경변수에서 관리).
 */

export const PRICE_TABLE_VERSION = "2026-09";

export const MODEL_PRICES: Record<string, { input: number; output: number }> = {
  "gpt-4o": { input: 2.5, output: 10.0 },
  "gpt-4o-mini": { input: 0.15, output: 0.6 },
};

/** 상품별 모델 결정 — prompts/index.ts의 plan과 동일 기준 */
export function modelForProduct(productId: string): string {
  const premiumLike = ["saju-premium", "saju-full", "saju-compat", "saju-yearly"];
  return premiumLike.includes(productId) ? "gpt-4o" : "gpt-4o-mini";
}

/** USD→JPY 환율 (ENV 주입, 기본값은 참고용) */
export function usdToJpy(): number {
  const v = Number(process.env.USD_JPY_RATE);
  return Number.isFinite(v) && v > 0 ? v : 155;
}

/** 결제 수수료율 (ENV 주입): Paddle 5.5%+50¢, KOMOJU ~3.6% */
export function paymentFeeRate(provider: "paddle" | "komoju"): number {
  const v = Number(process.env[provider === "paddle" ? "PADDLE_FEE_RATE" : "KOMOJU_FEE_RATE"]);
  return Number.isFinite(v) && v > 0 ? v : provider === "paddle" ? 0.055 : 0.036;
}

export interface CostBreakdown {
  inputTokens: number;
  outputTokens: number;
  model: string;
  aiCostUsd: number;
  aiCostJpy: number;
}

export function estimateAiCost(inputTokens: number, outputTokens: number, model: string): CostBreakdown {
  const p = MODEL_PRICES[model] ?? MODEL_PRICES["gpt-4o-mini"];
  const aiCostUsd = (inputTokens / 1_000_000) * p.input + (outputTokens / 1_000_000) * p.output;
  return {
    inputTokens,
    outputTokens,
    model,
    aiCostUsd,
    aiCostJpy: Math.round(aiCostUsd * usdToJpy() * 100) / 100,
  };
}

/** Resend 월 3,000통 무료, 초과 $0.40/통 → 통당 실질 비용 상한으로 환산 */
export function emailCostJpy(): number {
  const v = Number(process.env.RESEND_COST_JPY);
  return Number.isFinite(v) && v >= 0 ? v : 62; // $0.40 ≈ ¥62 (상한 가정)
}

/** 예상 환불 비용: Paddle 환불 시 수수료 반환 안 됨 → 수수료만 손실로 가정 */
export function expectedRefundCostJpy(priceJpy: number, provider: "paddle" | "komoju"): number {
  return Math.round(priceJpy * paymentFeeRate(provider));
}
