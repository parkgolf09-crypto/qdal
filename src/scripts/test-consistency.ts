/**
 * test-consistency.ts — API = 화면(만세력 상세) = GPT 데이터블록 = PDF 상세 일관성 검증
 *
 * 검증 내용 (2026-02-01 05:00 남성 기준 기대값):
 *   年柱 乙巳 / 月柱 己丑 / 日柱 丙午 / 時柱 辛卯 / 格局 傷官格
 *   1) API 계산값 == 화면 만세력 상세 텍스트에 포함 == GPT 데이터블록의 값
 *   2) 자미두수: 시각 있으면 available + 주요 별 배치, 없으면 unavailable
 *   3) 모든 표면에서 한글 0건
 *
 * 실행: cd sajujp-site && npx tsx src/scripts/test-consistency.ts
 */
import { calculateSaju } from "../engine/saju-engine";
import { calculateZiwei } from "../engine/ziwei-engine";
import { formatSajuJa } from "../lib/manseryeok-ja";
import { selectYongSin, judgeDayMasterStrength } from "../engine/yong-sin-calculator";
import { toSajuDataBlock } from "../lib/prompts/shared";

const Y = 2026, M = 2, D = 1, H = 5, G = "남" as const;
const EXPECT_PILLARS = ["乙巳", "己丑", "丙午", "辛卯"];
const EXPECT_GYEOKGUK = "傷官格";

let failures = 0;
const check = (label: string, cond: boolean, detail = "") => {
  if (!cond) { failures++; console.log(`  ✗ ${label}${detail ? ` — ${detail}` : ""}`); }
  else console.log(`  ✓ ${label}`);
};

// ── 1) 엔진 기대값 ──
const saju = calculateSaju(Y, M, D, H, G);
const actual = [
  `${saju.yearPillar.stem.han}${saju.yearPillar.branch.han}`,
  `${saju.monthPillar.stem.han}${saju.monthPillar.branch.han}`,
  `${saju.dayPillar.stem.han}${saju.dayPillar.branch.han}`,
  saju.hourPillar ? `${saju.hourPillar.stem.han}${saju.hourPillar.branch.han}` : "",
];
console.log("1) 사주 엔진 기둥값");
for (let i = 0; i < 4; i++) check(`${["년주","월주","일주","시주"][i]} ${EXPECT_PILLARS[i]}`, actual[i] === EXPECT_PILLARS[i], `actual=${actual[i]}`);
const gyeokHan = saju.gyeokGuk?.han ?? "";
check(`격국 ${EXPECT_GYEOKGUK}`, gyeokHan === EXPECT_GYEOKGUK, `actual=${gyeokHan}`);

// ── 2) 화면(만세력 상세) 텍스트 ──
const ziwei = calculateZiwei(Y, M, D, H, G);
const detail = formatSajuJa(saju, { gender: G, ziwei });
console.log("2) 만세력 상세 (화면·PDF 공용)");
// 기둥은 「乙（きのと）巳（み）」처럼 간지+훈독 형태로 표기되므로 간지 조합으로 검사
const pillarPairOk = [
  detail.includes("乙（きのと）巳（み）"),
  detail.includes("己（つちのと）丑（うし）"),
  detail.includes("丙（ひのえ）午（うま）"),
  detail.includes("辛（かのと）卯（う）"),
].every(Boolean);
check("기둥 4개 모두 간지+훈독 형태로 존재", pillarPairOk);
check(`격국 표기(${EXPECT_GYEOKGUK}) 포함`, detail.includes(EXPECT_GYEOKGUK));
check("3부 구성(命式データ/読み方/注意事項)", detail.includes("命式データ") && detail.includes("読み方") && detail.includes("注意事項"));
check("자미두수 섹션 포함(시각 있는 경우)", detail.includes("紫微斗数") && ziwei.available);
check("한글 0건", (detail.match(/[\uac00-\ud7a3]/g) ?? []).length === 0);

// ── 3) GPT 데이터블록 ──
const input = { yearPillar: saju.yearPillar, monthPillar: saju.monthPillar, dayPillar: saju.dayPillar, hourPillar: saju.hourPillar, gender: G };
const yongSin = selectYongSin(input);
const strength = judgeDayMasterStrength(input);
const block = toSajuDataBlock(saju, yongSin, strength, { year: Y, month: M, day: D, hour: H, gender: G }, { yearlyLuck: [] });
const blockStr = JSON.stringify(block);
console.log("3) GPT 데이터블록");
check("월주 己丑 포함(한자 표기)", blockStr.includes("己") && blockStr.includes("丑"));
check("오염값 丁丑 부재", !blockStr.includes("丁丑"));
check("한글 0건", (blockStr.match(/[\uac00-\ud7a3]/g) ?? []).length === 0);

// ── 4) 자미두수 독립 검증 ──
console.log("4) 자미두수");
check("available=true", ziwei.available);
check("음력 2025-12-13", ziwei.lunar.year === 2025 && ziwei.lunar.month === 12 && ziwei.lunar.day === 13);
check("14주요 별 모두 배치", Object.keys(ziwei.starPositions).length === 14);
check("四化 4개 부착", ziwei.palaces.flatMap((p) => p.stars).filter((s) => s.siHua).length === 4);
check("大運 12개", ziwei.majorLuck.length === 12);
const noHour = calculateZiwei(Y, M, D, null, G);
check("시각 미상 → unavailable", !noHour.available);

// ── 5) 화면 상세에 시각 미상 케이스 ──
const sajuNoHour = calculateSaju(Y, M, D, null, G);
const detailNoHour = formatSajuJa(sajuNoHour, { gender: G, ziwei: noHour });
console.log("5) 시각 미상 화면 상세");
check("時間不明 표기", detailNoHour.includes("時間不明"));
check("자미두수 안내 문구(시각 필수)", detailNoHour.includes("紫微斗数は出生時間が必須"));
check("한글 0건", (detailNoHour.match(/[\uac00-\ud7a3]/g) ?? []).length === 0);

console.log(failures === 0 ? "\n✅ 전체 일관성 테스트 통과" : `\n❌ ${failures}건 실패`);
process.exit(failures === 0 ? 0 : 1);
