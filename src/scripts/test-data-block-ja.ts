/**
 * test-data-block-ja.ts — GPT 데이터 블록 한글 유출 검사
 * toSajuDataBlock 출력(JSON)에 한글이 남아 있으면 GPT가 한글을 그대로 복사한다.
 * 실행: cd sajujp-site && npx tsx src/scripts/test-data-block-ja.ts
 */
import { calculateSaju } from "../engine/saju-engine";
import { selectYongSin, judgeDayMasterStrength } from "../engine/yong-sin-calculator";
import { toSajuDataBlock } from "../lib/prompts/shared";

const s = calculateSaju(2026, 2, 1, 5, "남");
const input = {
  yearPillar: s.yearPillar,
  monthPillar: s.monthPillar,
  dayPillar: s.dayPillar,
  hourPillar: s.hourPillar,
  gender: "남" as const,
};
const d = toSajuDataBlock(
  s,
  selectYongSin(input),
  judgeDayMasterStrength(input),
  { year: 2026, month: 2, day: 1, hour: 5, gender: "남" }
);

const json = JSON.stringify(d, null, 1);
const lines = json.split("\n").filter((l) => /[\uac00-\ud7a3]/.test(l));
console.log("=== toSajuDataBlock 한글 포함 라인:", lines.length, "===");
for (const l of lines.slice(0, 30)) console.log(l.trim().slice(0, 140));
if (lines.length === 0) console.log("✅ 한글 유출 0건 — GPT 데이터 블록 정상");
