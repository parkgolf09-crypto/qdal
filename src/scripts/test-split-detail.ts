/**
 * test-split-detail.ts — splitDetailForDisplay 구조 분해 검증
 * 모든 카드가 kind·title·lines를 가지고, guide 카드는 意味/判定根拠/注意 라인을 포함해야 한다.
 * 실행: cd sajujp-site && npx tsx src/scripts/test-split-detail.ts
 */
import { calculateSaju } from "../engine/saju-engine";
import { calculateZiwei } from "../engine/ziwei-engine";
import { formatSajuJa, splitDetailForDisplay } from "../lib/manseryeok-ja";

let fail = 0;
const check = (label: string, cond: boolean, detail = "") => {
  if (!cond) { fail++; console.log(`✗ ${label}${detail ? ` — ${detail}` : ""}`); }
  else console.log(`✓ ${label}`);
};

for (const hour of [5, null]) {
  const s = calculateSaju(2026, 2, 1, hour, "남");
  const z = calculateZiwei(2026, 2, 1, hour, "남");
  const text = formatSajuJa(s, { gender: "남", ziwei: z });
  const blocks = splitDetailForDisplay(text);
  const guides = blocks.filter((b) => b.kind === "guide");
  const ziweiBlock = blocks.find((b) => b.kind === "ziwei");

  console.log(`── hour=${hour} ── blocks=${blocks.length} guide=${guides.length} ziwei=${!!ziweiBlock}`);
  check("모든 카드에 제목 또는 라인 있음", blocks.every((b) => b.title || b.lines.length > 0));
  check("guide 카드 존재", guides.length >= 5, `got ${guides.length}`);
  check("guide 카드에 意味 포함", guides.every((b) => b.lines.some((l) => l.startsWith("意味："))), guides.filter((b) => !b.lines.some((l) => l.startsWith("意味："))).map((b) => b.title).join(","));
  check("guide 카드에 判定根拠 포함", guides.every((b) => b.lines.some((l) => l.startsWith("判定根拠："))), guides.filter((b) => !b.lines.some((l) => l.startsWith("判定根拠："))).map((b) => b.title).join(","));
  check("guide 카드에 注意 포함", guides.every((b) => b.lines.some((l) => l.startsWith("注意："))));
  check("data 카드 존재", blocks.some((b) => b.kind === "data"));
  check("note 카드 존재", blocks.some((b) => b.kind === "note"));
  if (hour === 5) check("ziwei 카드 존재", !!ziweiBlock);
  else check("ziwei 카드 존재(시각 미상도 안내문으로 존재)", !!ziweiBlock);
  check("카드 라인 한글 0건", (JSON.stringify(blocks).match(/[\uac00-\ud7a3]/g) ?? []).length === 0);
}

console.log(fail === 0 ? "ALL PASS" : `FAILED: ${fail}`);
process.exit(fail === 0 ? 0 : 1);
