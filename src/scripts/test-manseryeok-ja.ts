/**
 * test-manseryeok-ja.ts — 만세력 상세(일본어) + 자미두수 통합 검증
 * 실행: cd sajujp-site && npx tsx src/scripts/test-manseryeok-ja.ts
 */
import { calculateSaju } from "../engine/saju-engine";
import { calculateZiwei } from "../engine/ziwei-engine";
import { formatSajuJa } from "../lib/manseryeok-ja";

const cases: { y: number; m: number; d: number; h: number | null; g: "남" | "여"; expect: string[] }[] = [
  { y: 2026, m: 2, d: 1, h: 5, g: "남", expect: ["乙", "己", "丙", "辛", "傷官格", "命式データ", "読み方", "注意事項", "紫微斗数"] },
  { y: 2026, m: 2, d: 1, h: null, g: "남", expect: ["乙", "己", "丙", "時間不明", "命式データ"] },
];

let fail = 0;
for (const c of cases) {
  const s = calculateSaju(c.y, c.m, c.d, c.h, c.g);
  const z = calculateZiwei(c.y, c.m, c.d, c.h, c.g);
  const txt = formatSajuJa(s, { gender: c.g, ziwei: z });
  const lines = txt.split("\n");
  // 빈 라인 검사: 「：」 뒤에 아무 값도 없는 라인 (목록 헤더 「主星の配置（12宮）：」는 제외)
  const emptyValue = lines.filter((l) => /：\s*$/.test(l) && !/配置（12宮）|大運（10年ごと/.test(l));
  const hangul = (txt.match(/[\uac00-\ud7a3]/g) ?? []).length;
  const missing = c.expect.filter((e) => !txt.includes(e));
  console.log(`── case ${c.y}-${c.m}-${c.d} h=${c.h} ${c.g} ──`);
  console.log(`  hangul=${hangul} emptyValueLines=${emptyValue.length} missing=${missing.length ? missing.join(",") : "none"}`);
  if (hangul > 0 || emptyValue.length > 0 || missing.length > 0) fail++;
  if (c.h === 5) {
    console.log(txt);
  }
}
console.log(fail === 0 ? "ALL PASS" : `FAILED: ${fail}`);
process.exit(fail === 0 ? 0 : 1);
