/**
 * cost-margin.ts — 상품별 마진 분석표 (운영자 전용)
 * 실행: cd sajujp-site && npx tsx src/scripts/cost-margin.ts
 *
 * ※ 이 스크립트와 산출물은 운영자만 확인하는 내부 자료입니다.
 *   고객 화면·API 응답에는 어떤 비용·토큰 정보도 노출되지 않습니다 (report-pdf 응답 필드에서 제거됨).
 * ※ OpenAI 토큰 단가 비교 열은 요청에 따라 제거 — 실제 해석 비용은 Supabase orders.estimated_ai_cost로만 집계합니다.
 * ※ 표의 OpenAI 열 = Supabase에 기록된 estimated_ai_cost 합산 예상치 (단가 비교 아님).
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

// Supabase orders 기록이 없는 상품의 보수적 운영 비용 추정치 (엔화 환산 후 합산)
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
  console.log(`환율 가정: $1 = ¥${rate} (ENV: USD_JPY_RATE)\n`);
  console.log("상품".padEnd(22) + "판매가".padStart(8) + "결제수수료".padStart(9) + "AI비용".padStart(7) + "메일".padStart(5) + "환불예비".padStart(8) + "순수익".padStart(9) + "마진율".padStart(7) + "  경고");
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
      String(aiJpy).padStart(7) + String(mail).padStart(5) + String(refund).padStart(8) +
      String(net).padStart(9) + (margin.toFixed(1) + "%").padStart(8) + "  " + warn
    );
  }
  console.log("\n※ 환불예비는 환불 시 수수료만 손실로 가정한 별도 참고 열 (순수익에 미포함).");
  console.log("※ AI비용 열은 운영 집계용 합산 예상치이며, 고객에게는 어떤 형태로도 표시되지 않습니다.");
}
main().catch((e) => { console.error(e); process.exit(1); });
