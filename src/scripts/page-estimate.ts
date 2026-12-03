/**
 * page-estimate.ts — 발행 전에 "몇 페이지·얼마"인지 계산한다 (GPT 호출 0회)
 *
 * 실행: cd sajujp-site && npx tsx src/scripts/page-estimate.ts
 *
 * 계산 근거
 *  - 1페이지 글자 수: 2026-11-30 재조립 실측값(본문 13.5pt·행간 1.95배·자간 0.2pt)
 *    light 37,178자/75p, standard 27,590자/60p, premium 129,245자/246p …
 *    앞부분(표지·명식·목차) 약 6페이지를 빼면 505~540자/페이지 → 520자로 잡는다.
 *  - 챕터 분량: 각 챕터 지시문의 「600〜800文字」을 중간값으로 환산한다.
 *  - 2분할 생성(premium): 분석 + 실践(約1,400字) + 深掘りQ&A(約1,200字)가 붙는다.
 *  - 토큰·비용 비율: e2e-out/<product>.json 의 실제 사용량(재시도 포함)에서 뽑은
 *    「글자당 입력/출력 토큰」을 그대로 쓴다. 새 상품은 기본값(입력 6.0·출력 0.9)을 쓴다.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PLANS, PRODUCT_PLAN } from "../lib/prompts";
import { estimateAiCost, modelForProduct } from "../lib/ai-costs";

const CHARS_PER_PAGE = 520;
const FRONT_MATTER_PAGES = 6;
const TWO_PART_EXTRA_CHARS = 2600; // 実践1,400 + Q&A1,200
/** 자동 프롬프트 캐시가 적용되는 고정 prefix(시스템+명식 데이터) 추정 토큰 */
const STATIC_PREFIX_TOKENS = 9000;

/** 랜딩 상품 카드에 적힌 페이지 표기 (public/landing.html) */
const LANDING_CLAIM: Record<string, string> = {
  "saju-light": "約70ページ",
  "saju-standard": "約75ページ",
  "saju-premium": "約250ページ",
  "saju-full": "約275ページ",
  "saju-compat": "約60ページ",
  "saju-wealth": "約60ページ",
  "saju-monthly": "約60ページ",
  "saju-yearly": "約40ページ",
};

type Measured = { inputTokens: number; outputTokens: number; totalChars: number };

function measuredFor(productId: string): Measured | null {
  const p = join(process.cwd(), "e2e-out", `${productId}.json`);
  if (!existsSync(p)) return null;
  try {
    const j = JSON.parse(readFileSync(p, "utf8")) as Partial<Measured>;
    if (!j.inputTokens || !j.outputTokens || !j.totalChars) return null;
    return { inputTokens: j.inputTokens, outputTokens: j.outputTokens, totalChars: j.totalChars };
  } catch {
    return null;
  }
}

/** 「600〜800文字」→ 700 / 「1,200文字」→ 1,200 */
function wordCountMid(text: string): number {
  const nums = text.replace(/,/g, "").match(/\d+/g)?.map(Number) ?? [];
  if (!nums.length) return 1000;
  return nums.length >= 2 ? Math.round((nums[0] + nums[1]) / 2) : nums[0];
}

function estimateChars(planId: keyof typeof PLANS): number {
  const plan = PLANS[planId];
  const base = plan.chapters.reduce((sum, c) => sum + wordCountMid(c.wordCount), 0);
  return base + (plan.twoPartChapters ? plan.chapters.length * TWO_PART_EXTRA_CHARS : 0);
}

function pagesFor(chars: number): number {
  return Math.round(chars / CHARS_PER_PAGE) + FRONT_MATTER_PAGES;
}

function main() {
  console.log(`기준: ${CHARS_PER_PAGE}자/페이지 · 앞부분 ${FRONT_MATTER_PAGES}p · GPT 호출 0회\n`);
  const head =
    "상품".padEnd(16) + "챕터".padStart(5) + "예상분량".padStart(10) +
    "예상페이지".padStart(9) + "랜딩표기".padStart(18) + "해석비용".padStart(9) + "캐시절감".padStart(10);
  console.log(head);
  console.log("─".repeat(80));

  const rows: string[] = [];
  for (const [productId, planId] of Object.entries(PRODUCT_PLAN)) {
    const plan = PLANS[planId];
    const m = measuredFor(productId);
    const ratios = m
      ? { inPerChar: m.inputTokens / m.totalChars, outPerChar: m.outputTokens / m.totalChars }
      : { inPerChar: 6, outPerChar: 0.9 };
    const chars = estimateChars(planId);
    const pages = pagesFor(chars);
    const outTok = Math.round(chars * ratios.outPerChar);
    const inTok = Math.round(chars * ratios.inPerChar);
    const model = modelForProduct(productId);
    const cost = estimateAiCost(inTok, outTok, model);
    const calls = Math.round(plan.chapters.length * (plan.twoPartChapters ? 2.6 : 1.15));
    // 캐시 가격은 일반 입력가의 50% → 고정 prefix가 캐시되면 그 절반을 아낀다.
    const cachedSavings = estimateAiCost(calls * STATIC_PREFIX_TOKENS * 0.5, 0, model);
    const line =
      productId.padEnd(16) + String(plan.chapters.length).padStart(5) +
      `${chars.toLocaleString()}자`.padStart(10) + `${pages}p`.padStart(9) +
      (LANDING_CLAIM[productId] ?? "-").padStart(18) +
      `$${cost.aiCostUsd.toFixed(2)}`.padStart(9) +
      `$${cachedSavings.aiCostUsd.toFixed(2)}`.padStart(10) +
      (m ? "" : "  (추정)");
    rows.push(line);
    console.log(line);
  }

  console.log("\n※ 예상페이지는 챕터 지시문의 분량 지시를 그대로 지켰을 때의 값입니다.");
  console.log("※ AI비용은 재시도 포함 실측 토큰 비율 기준(모델 단가: gpt-4o $2.5/$10, mini $0.15/$0.6 per 1M).");
  console.log("※ 캐시절감은 시스템+명식 데이터(고정 prefix)를 매 호출 앞에 두었을 때의 절감 상한입니다.");
}

main();
