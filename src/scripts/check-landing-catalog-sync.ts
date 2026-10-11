/** check-landing-catalog-sync.ts — 랜딩 PRD ↔ catalog.ts 정합성 검증
 * 실행: cd sajujp-site && npx tsx src/scripts/check-landing-catalog-sync.ts
 */
import { readFileSync } from "fs";
import { PRODUCTS } from "../lib/catalog";

const land = readFileSync("public/landing.html", "utf8");
const m = land.match(/var PRICING=\[([\s\S]*?)\n\];/);
if (!m) { console.error("PRICING array not found in landing.html"); process.exit(1); }
// eslint-disable-next-line @typescript-eslint/no-implied-eval
const PRD = eval(`[${m[1]}]`) as Array<{ id: string; name: string; price: number; usd: string; discount: number; features: string[] }>;

let bad = 0;
for (const p of PRD) {
  const cat = PRODUCTS.find((x) => x.id === p.id);
  if (!cat) { console.log(`✗ ${p.id}: catalog.ts에 없음`); bad++; continue; }
  const diffs: string[] = [];
  if (p.price !== cat.price) diffs.push(`price ${p.price} → ${cat.price}`);
  if (p.usd !== cat.usd) diffs.push(`usd ${p.usd} → ${cat.usd}`);
  if (p.discount !== cat.discount) diffs.push(`discount ${p.discount} → ${cat.discount}`);
  if (p.name !== cat.name) diffs.push(`name`);
  for (const f of cat.features) if (!p.features.includes(f)) diffs.push(`누락 feature: ${f.slice(0, 20)}…`);
  if (diffs.length) { console.log(`✗ ${p.id}: ${diffs.join(" | ")}`); bad++; }
  else console.log(`✓ ${p.id} ${cat.name} ¥${cat.price} ${cat.usd} ${cat.discount}% (feature ${p.features.length}개 일치)`);
}
console.log(`\n${PRD.length - bad}/${PRD.length} 상품 일치`);
process.exit(bad ? 1 : 0);
