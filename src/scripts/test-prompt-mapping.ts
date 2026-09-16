/**
 * test-prompt-mapping.ts — 상품 카드 → 티어/플랜 → 챕터 프롬프트 매핑 무결성 검증
 * 실행: cd sajujp-site && npx tsx src/scripts/test-prompt-mapping.ts
 *
 * 검증 항목:
 *  1) catalog.ts 모든 판매 상품이 PRODUCT_PLAN(신 경로)과 PRODUCT_TIER(구 경로)에 1:1 매핑
 *  2) 모든 플랜의 챕터 ID·제목 중복 0건
 *  3) 모든 챕터가 4요소(instruction·requiredEvidence·outputFormat·forbidden)와 분량 지시를 갖춤
 *  4) 모든 챕터에 생활 장면 + 행동 제안 지시(書き方の要請) 포함 — 자연스러운 해석 보장
 *  5) 티어 간 챕터 제목 재사용 0건 — 상품별 차별화
 *  6) 특수 상품 데이터 장치: monthly→monthCalendar, yearly→yearCalendar, compatibility→needsCompat
 *  7) 모든 requiredEvidence가 일본어 키워드 (GPT 데이터 블록과 언어 일치)
 */
import { PRODUCTS, isSellableProduct } from "../lib/catalog";
import { PLANS, PRODUCT_PLAN, planIdFromProduct, getPlan } from "../lib/prompts/index";
import { PRODUCT_TIER, chaptersForTier, resolveTier } from "../lib/product-mapping";
import { CHAPTERS } from "../lib/chapters";
import type { PlanId } from "../lib/prompts/types";

let pass = 0, fail = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name} ${detail}`); }
}

console.log("\n── 1) 상품 → 플랜/티어 매핑 ──");
const sellable = PRODUCTS.filter((p) => isSellableProduct(p.id));
check(`판매 상품 ${sellable.length}개 전부 PRODUCT_PLAN 매핑`, sellable.every((p) => PRODUCT_PLAN[p.id] != null));
check(`판매 상품 ${sellable.length}개 전부 PRODUCT_TIER 매핑`, sellable.every((p) => PRODUCT_TIER[p.id] != null));
check("planIdFromProduct 안전 폴백", planIdFromProduct("unknown-product") === "light");
check("resolveTier 안전 폴백", resolveTier({ productId: "unknown" }) === "basic");

console.log("\n── 2) 챕터 ID·제목 중복 ──");
const planIds = Object.keys(PLANS) as PlanId[];
for (const pid of planIds) {
  const plan = getPlan(pid);
  const ids = plan.chapters.map((c) => c.id);
  const titles = plan.chapters.map((c) => c.title);
  check(`${plan.nameJa}: ${ids.length}장, ID 중복 ${ids.length - new Set(ids).size}, 제목 중복 ${titles.length - new Set(titles).size}`,
    new Set(ids).size === ids.length && new Set(titles).size === titles.length);
}

console.log("\n── 3) 챕터 4요소 + 분량 완비 ──");
let missing = 0;
for (const pid of planIds) {
  for (const c of getPlan(pid).chapters) {
    if (!c.instruction || c.requiredEvidence.length === 0 || c.outputFormat.length === 0 || c.forbidden.length === 0 || !/\d{3,4}〜\d{3,4}文字/.test(c.wordCount)) missing++;
  }
}
check(`전체 챕터(${planIds.reduce((a, p) => a + getPlan(p).chapters.length, 0)}개) 4요소+분량 완비: 누락 ${missing}`, missing === 0);

console.log("\n── 4) 생활 장면 + 행동 지시 (書き方の要請) ──");
let noGuide = 0;
for (const pid of planIds) {
  for (const c of getPlan(pid).chapters) {
    if (!/書き方の要請|行動|アドバイス|活か/.test(c.instruction + c.outputFormat.join(""))) noGuide++;
  }
}
check(`전체 챕터 중 행동 지시 누락: ${noGuide}`, noGuide === 0);

console.log("\n── 5) 티어 간 제목 재사용 ──");
const titleSets = planIds.map((pid) => new Set(getPlan(pid).chapters.map((c) => c.title.slice(0, 12))));
let overlaps = 0;
for (let i = 0; i < titleSets.length; i++) {
  for (let j = i + 1; j < titleSets.length; j++) {
    // full은 premium 챕터를 1.5배 확장해 상속하는 설계이므로 (premium, full) 쌍은 5b에서 내용 차별화를 검증
    if ((planIds[i] === "premium" && planIds[j] === "full") || (planIds[i] === "full" && planIds[j] === "premium")) continue;
    for (const t of titleSets[i]) if (titleSets[j].has(t)) overlaps++;
  }
}
check(`플랜 ${planIds.length}종 간 제목(앞 12자) 겹침: ${overlaps} (full→premium 상속 제외)`, overlaps === 0, "월간/연간 등 계열 상품이 완전히 다른 구성인지 확인");

console.log("\n── 5b) premium vs full 실질 차별화 ──");
// full은 premium 챕터를 1.5배 확장해 상속하므로, 제목 공유는 의도된 설계.
// 검증할 것은 (a) 분량 지시가 1.5배로 확장됐는지, (b) 상위 요청 문장이 들어갔는지, (c) instruction이 완전히 동일하지 않은지.
const fullDef = getPlan("full");
const premDef = getPlan("premium");
const scaled = fullDef.chapters.filter((c, i) => {
  const p = premDef.chapters[i];
  if (!p) return false;
  const [, a, b] = p.wordCount.match(/(\d{3,4})〜(\d{3,4})文字/) ?? [];
  const [, fa, fb] = c.wordCount.match(/(\d{3,4})〜(\d{3,4})文字/) ?? [];
  return a && fa && Math.round(Number(a) * 1.5) === Number(fa) && Math.round(Number(b) * 1.5) === Number(fb);
}).length;
check(`full ${premDef.chapters.length}장 분량이 premium의 1.5배로 확장: ${scaled}/${premDef.chapters.length}`, scaled === premDef.chapters.length);
check("full 전 챕터에 최상위 추가 분석 요청 포함", fullDef.chapters.every((c) => c.instruction.includes("フルパッケージ特有の上加筆要求")));
check("full과 premium의 instruction이 동일하지 않음", fullDef.chapters.every((c, i) => c.instruction !== premDef.chapters[i]?.instruction));
check("full max_tokens > premium max_tokens", fullDef.maxTokensPerChapter > premDef.maxTokensPerChapter);

console.log("\n── 6) 특수 데이터 장치 ──");
check("monthly → needsMonthCalendar", getPlan("monthly").needsMonthCalendar);
check("yearly → needsYearCalendar", getPlan("yearly").needsYearCalendar);
check("compatibility → needsCompat", getPlan("compatibility").needsCompat);
check("일반 플랜 3종은 특수 장치 불필요", ["light", "standard", "premium"].every((p) => !getPlan(p as PlanId).needsCompat && !getPlan(p as PlanId).needsMonthCalendar && !getPlan(p as PlanId).needsYearCalendar));

console.log("\n── 7) requiredEvidence 언어 일치 (한글 없음) ──");
let hangulEvidence = 0;
for (const pid of planIds) {
  for (const c of getPlan(pid).chapters) {
    if (c.requiredEvidence.some((e) => /[가-힣]/.test(e))) hangulEvidence++;
  }
}
check(`한글 requiredEvidence 챕터: ${hangulEvidence} (GPT 데이터 블록은 일본어이므로 인용 키워드도 일본어)`, hangulEvidence === 0);

console.log("\n── 8) 구 경로 chaptersForTier와 신 경로 플랜 병존 확인 ──");
const tiers = Object.values(PRODUCT_TIER);
check(`구 경로 티어 ${tiers.length}종 전부 chaptersForTier 결과 존재`, tiers.every((t) => chaptersForTier(t).length > 0));
check(`구 경로 CHAPTERS 레지스트리 ${Object.keys(CHAPTERS).length}개`, Object.keys(CHAPTERS).length > 0);

console.log(`\n${fail === 0 ? "✅" : "❌"} 프롬프트 매핑 테스트: ${pass} pass / ${fail} fail`);
process.exit(fail === 0 ? 0 : 1);
