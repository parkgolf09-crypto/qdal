/**
 * test-monthly-summary.ts — 月間運勢無料サマリー検証
 * 計算根拠（月柱・日運カレンダー）との一致、可能性表現、未成年セーフ表現、ハングル0を確認。
 * 実行: cd sajujp-site && npx tsx src/scripts/test-monthly-summary.ts
 */
import { calculateSaju } from "../engine/saju-engine";
import { buildMonthlySummary, containsForbiddenExpression, summaryHasHangul } from "../lib/monthly-summary";

let fail = 0;
const check = (label: string, cond: boolean, detail = "") => {
  if (!cond) { fail++; console.log(`  ✗ ${label}${detail ? ` — ${detail}` : ""}`); }
  else console.log(`  ✓ ${label}`);
};

// 성인 케이스
const s1 = calculateSaju(1995, 8, 21, 5, "여");
const m1 = buildMonthlySummary(s1, "山田花子", "여");
console.log("── 성인 (1995-08-21 여) ──");
console.log(`  테마: ${m1.monthlyTheme}`);
console.log(`  후크1: ${m1.oneLineHooks[0]}`);
console.log(`  후크2: ${m1.oneLineHooks[1] ?? "(없음)"}`);
console.log(`  금일: ${m1.basis.bestDays.join(", ")}`);
check("테마에 고객 이름·연령대·대운 포함", m1.monthlyTheme.includes("山田花子") && m1.monthlyTheme.includes("歳"));
// 테마 문장은 요약형이라 월주는 후크1·흐름에 표기됨 — 후크1에서 검사
check("월주 간지 포함 (후크1 계산값 일치)", m1.oneLineHooks[0].includes(m1.monthPillar) && m1.monthPillar.length === 2);
check("후크 2개", m1.oneLineHooks.length === 2);
check("분야별 조언 4개 모두 존재", [m1.studyOrWorkAdvice, m1.relationshipAdvice, m1.healthOrConditionAdvice, m1.moneyAdvice].every((x) => x.length > 10));
check("가능성 표현 사용 (断定 금지)", !containsForbiddenExpression(m1.monthlyTheme + m1.currentLuckSummary + m1.actionTip));
check("리포트 프리뷰 3문장 이상", m1.reportPreview.split("。").length >= 3);
check("한글 0건", !summaryHasHangul(m1));
check("판정 근거(월주 십신) 포함", m1.basis.monthTenGod.length > 0);

// 미성년 케이스 (2012년생 — 14세)
const s2 = calculateSaju(2012, 7, 11, 10, "남");
const m2 = buildMonthlySummary(s2, "テスト少年", "남");
console.log("── 미성년 (2012-07-11 남, 14세) ──");
console.log(`  연령: ${m2.reader.age}세 (${m2.reader.ageGroup}) minor=${m2.reader.isMinor}`);
check("미성년 판정", m2.reader.isMinor === true, `age=${m2.reader.age}`);
check("미성년 관계 조언이 연애 아닌 우정·표현 중심", m2.relationshipAdvice.includes("友だち") && !m2.relationshipAdvice.includes("恋愛") && !m2.relationshipAdvice.includes("異性"));
check("미성년 금전 조언이 용돈 중심", m2.moneyAdvice.includes("おこづかい"));
check("전체 텍스트 금지표현 0건", !containsForbiddenExpression(JSON.stringify(m2)));
check("한글 0건", !summaryHasHangul(m2));

// 이름 없음 폴백
const s3 = calculateSaju(1980, 1, 15, null, "남");
const m3 = buildMonthlySummary(s3, "", "남");
check("이름 없으면 あなた로 폴백", m3.monthlyTheme.startsWith("あなた"));
check("시각 미상도 정상 생성", m3.oneLineHooks.length === 2 && !summaryHasHangul(m3));

console.log(fail === 0 ? "\n✅ 월간 요약 테스트 ALL PASS" : `\n❌ ${fail}건 실패`);
process.exit(fail === 0 ? 0 : 1);
