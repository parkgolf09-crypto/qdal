/**
 * test-personal-summary.ts — 개인화 요약 생성기 검증
 * 실행: cd sajujp-site && npx tsx src/scripts/test-personal-summary.ts
 */
import { calculateSaju } from "../engine/saju-engine";
import { selectYongSin, judgeDayMasterStrength } from "../engine/yong-sin-calculator";
import { buildPersonalSummary } from "../lib/personal-summary";

let pass = 0, fail = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name} ${detail}`); }
}

const cases = [
  { label: "성인 남 (1990-02-01 05:00)", y: 1990, m: 2, d: 1, h: 5, g: "남" as const, name: "山田太郎" },
  { label: "성인 여 (1995-08-21 22:00)", y: 1995, m: 8, d: 21, h: 22, g: "여" as const, name: "佐藤花子" },
  { label: "미성년 (2012-05-10 14:00)", y: 2012, m: 5, d: 10, h: 14, g: "남" as const, name: "高橋少年" },
  { label: "시각미상 (1985-11-30)", y: 1985, m: 11, d: 30, h: null, g: "여" as const, name: "" },
];

for (const c of cases) {
  console.log(`\n── ${c.label} ──`);
  const saju = calculateSaju(c.y, c.m, c.d, c.h, c.g);
  const yongSin = selectYongSin({ yearPillar: saju.yearPillar, monthPillar: saju.monthPillar, dayPillar: saju.dayPillar, hourPillar: saju.hourPillar, gender: c.g });
  const strength = judgeDayMasterStrength({ yearPillar: saju.yearPillar, monthPillar: saju.monthPillar, dayPillar: saju.dayPillar, hourPillar: saju.hourPillar, gender: c.g });
  const p = buildPersonalSummary({ saju, yongSin, strength, userName: c.name, gender: c.g });

  check("후킹 2~3문장", p.hooks.length >= 2 && p.hooks.length <= 3, `got ${p.hooks.length}`);
  check("후킹에 이름/연령 반영", p.hooks[0].includes(c.name || "あなた"));
  check("가능성 표현 사용", p.hooks.some(h => /しやすい|かもしれません|意識するとよいでしょう|読めます/.test(h)));
  const all = JSON.stringify(p);
  check("한글 0건", !/[가-힣]/.test(all));
  check("빈 괄호 없음", !/（\s*）|\(\s*\)/.test(all));
  check("단정 금지 표현 없음", !/(必ず〜する|絶対に|確実に)/.test(all));
  check("6개 개인화 문단 존재", !!(p.coreNature && p.hiddenStrength && p.recurringWorry && p.careerWealth && p.relationshipNote && p.actionNow));
  check("오행 분포 5개 + 강위 분리", p.element.distribution.length === 5 && p.element.strengths.length === 5);
  check("오행 노트에 用神·喜神 안내", p.element.note.includes("用神") && p.element.note.includes("喜神"));
  check("용어 해설 4단 구조", p.termGuides.every(t => t.meaning && t.appear && t.use && t.caution));

  const age = p.reader.ageGroup;
  if (p.reader.isMinor) {
    check("미성년: 연애·이성 단어 0건", !/恋愛|異性/.test(all));
  }
  if (saju.gyeokGuk) {
    check("격국 4단 해설 존재", !!(p.gyeokGukGuide?.tendency && p.gyeokGukGuide.strength && p.gyeokGukGuide.caution && p.gyeokGukGuide.action));
  }
  if (c.h !== null && p.currentDaeyun) {
    check("대운 하이라이트(간지·십성·조언)", !!p.currentDaeyun.pillarHan && !!p.currentDaeyun.tenGodJa && !!p.currentDaeyun.advice);
  }
  if (saju.sinsal.length > 0) {
    check("신살 가이드(강점+주의+행동)", p.sinsalGuides.every(g => g.strength && g.caution && g.action));
  }
  // 샘플 출력 (첫 케이스만)
  if (c === cases[0]) {
    console.log("  후킹:");
    p.hooks.forEach(h => console.log(`    · ${h}`));
    console.log(`  강점: ${p.hiddenStrength.slice(0, 60)}...`);
    console.log(`  대운: ${p.currentDaeyun?.ageRange} ${p.currentDaeyun?.pillarHan} ${p.currentDaeyun?.tenGodJa}`);
  }
}

console.log(`\n${fail === 0 ? "✅" : "❌"} personal-summary 테스트: ${pass} pass / ${fail} fail`);
process.exit(fail === 0 ? 0 : 1);
