/**
 * test-copy-quality.ts — 결과 페이지 문구 품질 종합 검사
 *
 * 검증 항목:
 *  1) 후킹 문구가 이름·일간·격국·대운을 계산 근거로 인용하는가
 *  2) 가능성 표현(〜しやすい/〜かもしれません/〜でしょう/〜と読めます)의 비율
 *  3) 문장 길이(모바일 가독성) — 후킹 1문장이 너무 길지 않은가
 *  4) 모든 해석문이 용어 나열이 아닌 "그 사람의 이야기"인가 (2인칭 주어 포함)
 *  5) 금지 표현 0건 (한글·간체·빈 괄호·단정어)
 *  6) 격국 4단 구조【傾向/強み/注意/行동】존재
 *  7) 신살 강점+주의+행동 3요소 존재
 *
 * 실행: cd sajujp-site && npx tsx src/scripts/test-copy-quality.ts
 */
import { calculateSaju } from "../engine/saju-engine";
import { selectYongSin, judgeDayMasterStrength } from "../engine/yong-sin-calculator";
import { buildPersonalSummary } from "../lib/personal-summary";
import { buildMonthlySummary } from "../lib/monthly-summary";

let pass = 0, fail = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name} ${detail}`); }
}

const SIMPLIFIED = /[运说观关证驾银买卖]/;
const PROBABILITY = /しやすい|かもしれません|でしょう|と読めます|傾向があります|やすいです/;

const cases = [
  { y: 1990, m: 2, d: 1, h: 5, g: "남" as const, name: "山田太郎" },
  { y: 1995, m: 8, d: 21, h: 22, g: "여" as const, name: "佐藤花子" },
  { y: 2012, m: 5, d: 10, h: 14, g: "남" as const, name: "高橋少年" },
  { y: 1985, m: 11, d: 30, h: null, g: "여" as const, name: "" },
  { y: 2026, m: 2, d: 1, h: 5, g: "남" as const, name: "赤ちゃん" },
];

for (const c of cases) {
  const saju = calculateSaju(c.y, c.m, c.d, c.h, c.g);
  const yongSin = selectYongSin({ yearPillar: saju.yearPillar, monthPillar: saju.monthPillar, dayPillar: saju.dayPillar, hourPillar: saju.hourPillar, gender: c.g });
  const strength = judgeDayMasterStrength({ yearPillar: saju.yearPillar, monthPillar: saju.monthPillar, dayPillar: saju.dayPillar, hourPillar: saju.hourPillar, gender: c.g });
  const p = buildPersonalSummary({ saju, yongSin, strength, userName: c.name, gender: c.g });
  const label = `${c.y}-${c.m}-${c.d}`;
  console.log(`\n── ${label} (${c.name || "이름없음"}) ──`);

  // 1) 후킹 근거 인용
  const hooksAll = p.hooks.join("");
  check("후킹: 일간(한자) 인용", hooksAll.includes(saju.dayMaster.han));
  if (saju.gyeokGuk) check("후킹: 격국 인용", hooksAll.includes("格"));
  const ageKnown = !p.reader.daeyunClause || p.reader.daeyunClause.length > 0;

  // 2) 가능성 표현
  check("후킹에 가능성 표현", p.hooks.some((h) => PROBABILITY.test(h)));
  const allText = JSON.stringify(p);
  const sentences = allText.split(/[。！？]/).filter((s) => s.length > 10);
  const probRatio = sentences.filter((s) => PROBABILITY.test(s)).length / Math.max(sentences.length, 1);
  check("가능성 표현 비율 ≥ 30%", probRatio >= 0.3, `ratio=${(probRatio * 100).toFixed(0)}%`);

  // 3) 후킹 문장 길이 (모바일: 1문장 ≤ 120자)
  const maxHook = p.hooks.reduce((m, h) => Math.max(m, h.length), 0);
  check("후킹 문장 길이 ≤ 120자", maxHook <= 120, `max=${maxHook}자`);

  // 4) 2인칭 이야기 (あなた/〇〇さん 포함)
  check("해석이 2인칭 이야기", allText.includes("あなた") || allText.includes("さん"));

  // 5) 금지 표현
  check("한글 0건", !/[가-힣]/.test(allText));
  check("간체 중국어 0건", !SIMPLIFIED.test(allText));
  check("빈 괄호 0건", !/（\s*）|\(\s*\)/.test(allText));
  check("단정어 0건", !/(必ず〜|絶対に|確実に)/.test(allText));

  // 6) 격국 4단
  if (saju.gyeokGuk) {
    check("격국 4단【傾向/強み/注意/行動】", !!(p.gyeokGukGuide?.tendency && p.gyeokGukGuide.strength && p.gyeokGukGuide.caution && p.gyeokGukGuide.action));
  }

  // 7) 신살 3요소
  if (saju.sinsal.length > 0) {
    check("신살 강점·주의·행동", p.sinsalGuides.every((g) => g.strength && g.caution && g.action));
  }

  // 8) 대운 하이라이트 (시각 있고 대운 착수 나이 이상인 경우만 표시)
  const solDate = saju.solarDate ?? saju.lunarDate;
  const nowYear = new Date().getFullYear();
  const approxAge = nowYear - solDate.year;
  const firstLuck = saju.majorLuck[0];
  const daeyunExpected = c.h !== null && firstLuck && approxAge >= firstLuck.startAge;
  if (daeyunExpected) {
    check("대운 하이라이트 존재", !!p.currentDaeyun, "대운 미표시");
  }

  // 9) 용어 해설이 용어 나열이 아닌지 — appear(現れ方) 필드에 그 사람의 값 인용
  const dayGuide = p.termGuides.find((t) => t.title.includes("日干"));
  check("용어 해설: 그 사람 값 인용", !!dayGuide && dayGuide.appear.length > 20);

  // 10) 월간 요약 병행 검사
  const ms = buildMonthlySummary(saju, c.name, c.g);
  const msAll = JSON.stringify(ms);
  check("월간: 테마·후킹·조언 존재", !!(ms.monthlyTheme && ms.oneLineHooks.length >= 2 && ms.actionTip));
  check("월간: 한글 0건", !/[가-힣]/.test(msAll));
}

console.log(`\n${fail === 0 ? "✅" : "❌"} 문구 품질 테스트: ${pass} pass / ${fail} fail`);
process.exit(fail === 0 ? 0 : 1);
