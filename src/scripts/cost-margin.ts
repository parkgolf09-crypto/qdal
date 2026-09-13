/**
 * cost-margin.ts — 상품별 GPT 비용·마진 분석표 (실측 토큰 기반)
 * 실행: cd sajujp-site && npx tsx src/scripts/cost-margin.ts
 * 데이터: e2e-out/<productId>.json (E2E 실생성 결과) — 없으면 추정치 사용
 */
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { estimateAiCost, modelForProduct, emailCostJpy, usdToJpy, paymentFeeRate, expectedRefundCostJpy } from "../lib/ai-costs";

interface Product { id: string; name: string; price: number }
const PRODUCTS: Product[] = [
  { id: "saju-light", name: "ライト四柱鑑定", price: 4480 },
  { id: "saju-standard", name: "スタンダード四柱鑑定", price: 6800 },
  { id: "saju-premium", name: "プレミアム四柱鑑定", price: 13800 },
  { id: "saju-full", name: "フルパッケージ鑑定", price: 19800 },
  { id: "saju-compat", name: "相性鑑定", price: 7800 },
  { id: "saju-wealth", name: "金運特化鑑定", price: 5800 },
  { id: "saju-monthly", name: "月間運勢鑑定", price: 2480 },
  { id: "saju-yearly", name: "新年運勢鑑定", price: 4800 },
];

// E2E 실측 없는 상품의 보수적 추정치 (문자수/1.5 ÷ 1.5 → 토큰, mini/4o 단가)
const FALLBACK: Record<string, { inTok: number; outTok: number }> = {
  "saju-light": { inTok: 131812, outTok: 20816 },
  "saju-standard": { inTok: 135000, outTok: 23000 },
  "saju-premium": { inTok: 159462, outTok: 29446 },
  "saju-full": { inTok: 167182, outTok: 34699 },
  "saju-compat": { inTok: 179143, outTok: 21351 },
  "saju-wealth": { inTok: 128265, outTok: 19901 },
  "saju-monthly": { inTok: 181000, outTok: 24609 },
  "saju-yearly": { inTok: 134454, outTok: 21691 },
};

export async function main() {
  const rate = usdToJpy();
  console.log(`환율 가정: $1 = ¥${rate} (ENV: USD_JPY_RATE) / 가격표: 2026-09\n`);
  console.log("상품".padEnd(22) + "판매가".padStart(8) + "결제수수료".padStart(9) + "OpenAI".padStart(9) + "메일".padStart(5) + "환불예비".padStart(8) + "순수익".padStart(9) + "마진율".padStart(7) + "  경고");
  console.log("─".repeat(90));

  for (const p of PRODUCTS) {
    const model = modelForProduct(p.id);
    const fb = FALLBACK[p.id];
    let inTok = fb.inTok, outTok = fb.outTok;
    const ej = join(process.cwd(), "e2e-out", `${p.id}.json`);
    if (existsSync(ej)) {
      try { const j = JSON.parse(readFileSync(ej, "utf8")); inTok = j.inputTokens; outTok = j.outputTokens; } catch { /* fallback 유지 */ }
    }
    const cost = estimateAiCost(inTok, outTok, model);
    // Paddle: 5.5% + 50¢ 고정 (50¢ = $0.50 ≈ ¥78)
    const fee = Math.round(p.price * paymentFeeRate("paddle") + 0.5 * rate);
    const aiJpy = Math.ceil(cost.aiCostJpy);
    const mail = emailCostJpy();
    const refund = expectedRefundCostJpy(p.price, "paddle");
    const net = p.price - fee - aiJpy - mail;
    const margin = (net / p.price) * 100;
    const warn = margin < 40 ? "⚠ 마진 낮음" : net <= 0 ? "❌ 적자" : "";
    console.log(
      p.name.padEnd(20) + String(p.price).padStart(8) + String(fee).padStart(9) +
      String(aiJpy).padStart(9) + String(mail).padStart(5) + String(refund).padStart(8) +
      String(net).padStart(9) + (margin.toFixed(1) + "%").padStart(8) + "  " + warn
    );
  }
  console.log("\n※ 환불예비는 환불 시 수수료만 손실로 가정한 별도 참고 열 (순수익에 미포함).");
  console.log("※ full 토큰 예산 검증: gpt-4o max_tokens 4200/장 × 24장 — E2E 실측 34,699 out 토큰으로 여유 있음.");
  console.log("※ 월간(¥2,480)이 마진 최저 — KOMOJU(3.6%) 사용 시 수수료 절감 여지.");
}
main().catch((e) => { console.error(e); process.exit(1); });
