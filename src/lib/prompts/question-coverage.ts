import type { PlanId } from "./types";
import questionCoverageJson from "./customer-question-coverage.json";
import productQuestionCoverageJson from "./product-question-coverage.json";

/** JSON을 모든 상품 프롬프트가 공유하는 단일 질문 계약으로 사용한다. */
export const CUSTOMER_QUESTIONS_BY_PLAN = questionCoverageJson as Record<PlanId, string[]>;
export const CUSTOMER_QUESTIONS_BY_PRODUCT = productQuestionCoverageJson as Record<string, string[]>;

export function customerQuestionPromptForProduct(productId: string): string {
  const questions = CUSTOMER_QUESTIONS_BY_PRODUCT[productId] ?? [];
  return `\n## 이 상품 카드에서 고객이 특히 궁금해하는 질문(상품별 JSON)\n${questions.map((q, i) => `${i + 1}. ${q}`).join("\n")}\n이 상품의 제목과 판매 약속에 맞는 질문만 답하고, 다른 상품의 기능을 섞지 마세요.`;
}

export function customerQuestionPrompt(planId: PlanId): string {
  const questions = CUSTOMER_QUESTIONS_BY_PLAN[planId];
  return `\n## 구매자가 실제로 궁금해하는 질문(누락 금지)\n${questions.map((q, i) => `${i + 1}. ${q}`).join("\n")}\n각 질문은 해당 주제의 챕터에서 계산 근거와 생활 장면을 연결해 답하세요. 질문을 목록만 나열하지 말고, 고객에게 직접 설명하는 자연스러운 일본어 문장으로 답하세요.`;
}
