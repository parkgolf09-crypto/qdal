/**
 * check-landing-card-mapping.ts — 랜딩 "콘텐츠 카드" → 상품 연결 전수 검사
 * 실행: cd sajujp-site && npx tsx src/scripts/check-landing-card-mapping.ts
 *
 * 검사 항목:
 *  1) D 배열 모든 카드에 명시적 상품 id(p)가 있는가 (미디어 키워드 추측·조용한 폴백 금지)
 *  2) p가 catalog.ts 실재 판매 상품인가
 *  3) 카드 제목(t)이 상품 계약(플랜)과 주제상 맞는가 — 플랜 계열 분포 출력
 */
import { readFileSync } from "fs";
import { PRODUCTS, isSellableProduct } from "../lib/catalog";
import { PRODUCT_PLAN } from "../lib/prompts/index";

const html = readFileSync("public/landing.html", "utf8");
const dMatch = html.match(/var D=\{([\s\S]*?)\n\};/);
if (!dMatch) { console.error("D array not found"); process.exit(1); }
// eslint-disable-next-line @typescript-eslint/no-implied-eval
const D = eval(`({${dMatch[1]}})`);

const byProduct = new Map<string, number>();
const byPlan = new Map<string, number>();
let missing = 0, invalid = 0, total = 0;

// 'fr'은 무료 바로가기(goFreeItem → 라이트 진입)로 goProductCard를 쓰지 않으므로 제외한다.
for (const cat in D) {
  if (cat === "fr") continue;
  for (const card of D[cat]) {
    total++;
    if (!card.p) { console.log(`✗ [${cat}] ${card.t} → p 없음 (data-p 누락)`); missing++; continue; }
    const prod = PRODUCTS.find((x) => x.id === card.p);
    if (!prod || !isSellableProduct(card.p)) { console.log(`✗ [${cat}] ${card.t} → 알 수 없는 상품 ${card.p}`); invalid++; continue; }
    const plan = PRODUCT_PLAN[card.p] ?? "?";
    byProduct.set(card.p, (byProduct.get(card.p) ?? 0) + 1);
    byPlan.set(plan, (byPlan.get(plan) ?? 0) + 1);
    console.log(`✓ [${cat}] ${card.t}\n        → ${card.p} (${prod.name}/${plan})`);
  }
}

console.log(`\n총 ${total}장 · p 누락 ${missing} · 잘못된 상품 ${invalid}`);
console.log("상품별 배분: " + [...byProduct].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k}×${n}`).join(", "));
console.log("플랜별 배분: " + [...byPlan].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k}×${n}`).join(", "));
process.exit(missing || invalid ? 1 : 0);
