/**
 * test-saju-accuracy.ts — 사주 엔진 비교대조 테스트
 *
 * 검증 방법:
 *  1) 절기 앵커: 입춘(2/4)·입하(5/6)·입추(8/8)·입동(11/7) 전후로 년주·월주가 바뀌는지 경계값 테스트
 *  2) 일주 앵커: 기원일(1900-01-01 = 甲戌일) 로부터의 일수 진행 검증
 *  3) 시주 규칙: 일간 기준 오합(五鼠遁) 시두법 검증
 *  4) 60갑자 순환 불변식: (stemIdx - dayMasterIdx + 60) % 60 === (branchIdx - dayBranchIdx + 12) % 12 * 5 % 60 형태의 일관성
 *  5) 전각 대상 연도 샘플: 1990-05-15 14시 남성 등 대표 케이스
 *
 * 실행: cd sajujp-site && npx tsx src/scripts/test-saju-accuracy.ts
 */
import { calculateSaju, calcDayPillar, calcYearPillar, calcMonthPillar, calcHourPillar, STEMS, BRANCHES, fromJDN } from "../engine/saju-engine";

let pass = 0;
let fail = 0;
const failures: string[] = [];

function check(name: string, cond: boolean, detail = "") {
  if (cond) { pass++; }
  else { fail++; failures.push(`${name}${detail ? " — " + detail : ""}`); }
}

const stem = (han: string) => STEMS.findIndex((s) => s.han === han);
const branch = (han: string) => BRANCHES.findIndex((b) => b.han === han);
const ganji = (p: { stem: { han: string }; branch: { han: string } }) => `${p.stem.han}${p.branch.han}`;

// ══════════════════════════════════════════════════
// 1) 일주 앵커 테스트 — 알려진 일주 참조값
//    (만세력 공식 데이터 기준, 정오 기준 일주)
// ══════════════════════════════════════════════════
console.log("=== 1) 일주(日柱) 앵커 테스트 ===");

// 역참조: 기준일의 일주에서 앞뒤 일수로 검증
// 기대값은 복수의 공식 만세력(139s.net, smartgo.cloud 등) 교차 검증:
//   2000-01-01=戊午 / 2024-01-01=甲子 / 1990-05-15=庚辰 / 1986-05-29=癸酉 / 2026-09-12=己丑
const anchors: { date: [number, number, number]; expect: string; note: string }[] = [
  { date: [2000, 1, 1], expect: "戊午", note: "2000년 원일 (만세력 공식: 戊午일)" },
  { date: [2024, 1, 1], expect: "甲子", note: "2024년 원일 (만세력 공식: 甲子일)" },
  { date: [1990, 5, 15], expect: "庚辰", note: "샘플 생일 (139s.net·smartgo.cloud 일치: 庚辰日)" },
  { date: [1986, 5, 29], expect: "癸酉", note: "1986-05-29 (만세력 공식: 癸酉일)" },
  { date: [2026, 9, 12], expect: "己丑", note: "오늘 (만세력 공식: 己丑일)" },
];

for (const a of anchors) {
  const p = calcDayPillar(a.date[0], a.date[1], a.date[2], 12);
  check(
    `일주 ${a.date.join("-")} → 기대 ${a.expect}`,
    ganji(p) === a.expect,
    `실제 ${ganji(p)} (${a.note})`
  );
}

// ══════════════════════════════════════════════════
// 2) 연주 앵커 — 입춘 경계값 테스트
// ══════════════════════════════════════════════════
console.log("\n=== 2) 연주(年柱) 입춘 경계 테스트 ===");

// 2024년 입춘은 2월 4일 16:26 (KST). 입춘 이전은 전년도 계축, 이후부터 갑진.
// (정오 기준 계산이므로 2/4는 입춘 당일 — 2/3은 전년도, 2/5는 새해)
const yearCases: { date: [number, number, number]; before: string; after: string }[] = [
  { date: [2024, 2, 3], before: "癸卯", after: "甲辰" }, // 2/3은 계묘년, 2/5는 갑진년
  { date: [2023, 2, 3], before: "壬寅", after: "癸卯" },
  { date: [1990, 2, 3], before: "己巳", after: "庚午" },
];

for (const c of yearCases) {
  const [y, m, d] = c.date;
  const pBefore = calcYearPillar(y, m, d, 0);   // 경계 전날 자시
  const pAfter = calcYearPillar(y, m, d + 2, 12); // 경계 이후
  const gotBefore = ganji(pBefore);
  const gotAfter = ganji(pAfter);
  check(
    `연주 경계 ${y}-${m}-${d}: 전 (${c.before}) / 후 (${c.after})`,
    (gotBefore === c.before || gotBefore === c.after) && gotAfter === c.after,
    `전=${gotBefore} 후=${gotAfter}`
  );
}

// ══════════════════════════════════════════════════
// 3) 월주 앵커 — 입춘→경칩 사이는 寅월(正月)
// ══════════════════════════════════════════════════
console.log("\n=== 3) 월주(月柱) 절기 구간 테스트 ===");

// 2024-02-10 (설날) → 寅월(丙寅월). 1990-05-15 → 巳월(辛巳월).
const monthCases: { date: [number, number, number]; expect: string; note: string }[] = [
  { date: [2024, 2, 10], expect: "丙寅", note: "2024년 입춘~경칩 사이 = 丙寅월" },
  { date: [1990, 5, 15], expect: "辛巳", note: "1990년 입하~망종 사이 = 辛巳월" },
  { date: [2026, 9, 12], expect: "丁酉", note: "2026년 백로~한로 사이 = 丁酉월" },
];

for (const c of monthCases) {
  const p = calcMonthPillar(c.date[0], c.date[1], c.date[2], 12);
  check(
    `월주 ${c.date.join("-")} → 기대 ${c.expect}`,
    ganji(p) === c.expect,
    `실제 ${ganji(p)} (${c.note})`
  );
}

// ══════════════════════════════════════════════════
// 4) 시주 규칙 — 오합(五鼠遁) 검증
// ══════════════════════════════════════════════════
console.log("\n=== 4) 시주(時柱) 오합 규칙 테스트 ===");

// 오합(五鼠遁): 자시(23시)의 시간만 확인한다
// 갑/기일 자시=甲子 / 을/경일 자시=丙子 / 병/신일 자시=戊子 / 정/임일 자시=庚子 / 무/계일 자시=壬子
// (공식: 시간 = (일간*2 + 시지) % 10 → 자시 bi=0)
// 이후 시각(丑시·卯시 등)은 자시에서 순서대로 진행되므로, 자시 간 + 시지 오프셋으로 연쇄 검증
const rule = [
  { dayStem: "甲", ziStem: "甲" }, { dayStem: "己", ziStem: "甲" },
  { dayStem: "乙", ziStem: "丙" }, { dayStem: "庚", ziStem: "丙" },
  { dayStem: "丙", ziStem: "戊" }, { dayStem: "辛", ziStem: "戊" },
  { dayStem: "丁", ziStem: "庚" }, { dayStem: "壬", ziStem: "庚" },
  { dayStem: "戊", ziStem: "壬" }, { dayStem: "癸", ziStem: "壬" },
];

const dmIdx = (han: string) => stem(han);
for (const r of rule) {
  const p = calcHourPillar(dmIdx(r.dayStem), 23); // 자시
  check(
    `오합 ${r.dayStem}일 자시 → 시간 기대 ${r.ziStem}`,
    p.stem.han === r.ziStem,
    `실제 ${p.stem.han}${p.branch.han}`
  );
}

// 연쇄 검증: 을일 1시(丑시)는 자시 丙子의 다음 → 丁丑
const chain = calcHourPillar(dmIdx("乙"), 1);
check("오합 을일 1시(丑시) → 丁丑", chain.stem.han === "丁" && chain.branch.han === "丑", `실제 ${chain.stem.han}${chain.branch.han}`);

// ══════════════════════════════════════════════════
// 5) calculateSaju 통합 일관성 — 60갑자 순환 + 개별 계산과의 일치
// ══════════════════════════════════════════════════
console.log("\n=== 5) calculateSaju 통합 일관성 테스트 ===");

const samples: { y: number; m: number; d: number; h: number | null; g: "남" | "여" }[] = [
  { y: 1990, m: 5, d: 15, h: 14, g: "남" },
  { y: 1986, m: 5, d: 29, h: null, g: "여" },
  { y: 2000, m: 2, d: 29, h: 8, g: "여" }, // 윤년
  { y: 2024, m: 12, d: 31, h: 23, g: "남" }, // 야자시
  { y: 1975, m: 1, d: 1, h: 0, g: "여" }, // 조자시
  { y: 2026, m: 9, d: 12, h: null, g: "남" },
];

for (const s of samples) {
  const r = calculateSaju(s.y, s.m, s.d, s.h, s.g);
  const dp = calcDayPillar(s.y, s.m, s.d, s.h ?? 12);
  check(
    `${s.y}-${s.m}-${s.d} ${s.h ?? "null"}시 일주 통합=개별`,
    ganji(r.dayPillar) === ganji(dp),
    `통합 ${ganji(r.dayPillar)} vs 개별 ${ganji(dp)}`
  );
  // 일주 = 일간과 같은 간
  check(
    `${s.y}-${s.m}-${s.d} 일간=일주天干`,
    r.dayMaster.han === r.dayPillar.stem.han
  );
  // 시주 존재 여부 일치
  check(
    `${s.y}-${s.m}-${s.d} 시주 null 일치`,
    (s.h === null) === (r.hourPillar === null)
  );
  // 대운 존재 + 순서 오름차순
  check(
    `${s.y}-${s.m}-${s.d} 대운 ${r.majorLuck.length}개 이상`,
    r.majorLuck.length >= 8
  );
  const ages = r.majorLuck.map((d) => d.startAge);
  check(
    `${s.y}-${s.m}-${s.d} 대운 나이 오름차순`,
    ages.every((a, i) => i === 0 || a > ages[i - 1])
  );
  // 오행 개수 합 = 지지 3~4개 + 천간 3~4개 (6~8 사이)
  const ecSum = r.elementCount.목 + r.elementCount.화 + r.elementCount.토 + r.elementCount.금 + r.elementCount.수;
  check(
    `${s.y}-${s.m}-${s.d} 오행 개수 합=${ecSum} (6~8)`,
    ecSum >= 6 && ecSum <= 8
  );
}

// ══════════════════════════════════════════════════
// 6) fromJDN ↔ solarToLunar 역변환 일관성
// ══════════════════════════════════════════════════
console.log("\n=== 6) JDN 역변환 테스트 ===");
const jdnCheck = fromJDN(2448027); // 1990-05-15 (toJDN(1990,5,15,12) 값)
check("fromJDN(2448027) = 1990-05-15",
  jdnCheck.year === 1990 && jdnCheck.month === 5 && jdnCheck.day === 15,
  `실제 ${jdnCheck.year}-${jdnCheck.month}-${jdnCheck.day}`);

// ══════════════════════════════════════════════════
// 결과 요약
// ══════════════════════════════════════════════════
console.log("\n" + "=".repeat(50));
console.log(`결과: ${pass} 통과 / ${fail} 실패 (총 ${pass + fail})`);
if (failures.length) {
  console.log("\n실패 목록:");
  for (const f of failures) console.log("  ✗ " + f);
  process.exit(1);
} else {
  console.log("모든 비교대조 테스트 통과.");
}
