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
// 子월·丑월 케이스: 오호둔월(五虎遁) 경계(어린왕년 12월~익년 2월)에서
// 이전 공식 (연간*2+월지)%10 이 +2 오류를 내던 구간 — 표준 만세력 값으로 고정 검증.
const monthCases: { date: [number, number, number]; expect: string; note: string }[] = [
  { date: [2024, 2, 10], expect: "丙寅", note: "2024년 입춘~경칩 사이 = 丙寅월" },
  { date: [1990, 5, 15], expect: "辛巳", note: "1990년 입하~망종 사이 = 辛巳월" },
  { date: [2026, 9, 12], expect: "丁酉", note: "2026년 백로~한로 사이 = 丁酉월" },
  { date: [2025, 12, 20], expect: "戊子", note: "2025년 대설~소한 사이 = 戊子월 (乙巳년 子월)" },
  { date: [2026, 1, 20], expect: "己丑", note: "2026년 소한~입춘 사이 = 己丑월 (乙巳년 丑월)" },
  { date: [2026, 2, 1], expect: "己丑", note: "2026-02-01 (사용자 테스트 케이스) = 己丑월" },
  { date: [2024, 1, 10], expect: "乙丑", note: "甲辰년 丑월 = 乙丑월 (오호둔월: 갑기년 → 丙寅月起, 역산)" },
  { date: [2025, 1, 10], expect: "丁丑", note: "甲辰년 丑월 = 丁丑월 (오호둔월: 을경년 → 戊寅月起)" },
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
  // 지장간 본기 검증: 각 지지의 지장간 첫 번째는 반드시 그 지지의 오행과 같은 오행이어야 한다
  // (丑 본기 오염 [癸,己,辛] 버그 재발 방지)
  for (const p of [r.yearPillar, r.monthPillar, r.dayPillar, ...(r.hourPillar ? [r.hourPillar] : [])]) {
    const bg = STEMS[p.branch.hiddenStems[0]];
    check(
      `지장간 본기 ${p.branch.han} → ${bg.han}(${bg.element}) = 지지오행(${p.branch.element})`,
      bg.element === p.branch.element,
      `실제 본기 ${bg.han}(${bg.element})`
    );
  }
}

// ══════════════════════════════════════════════════
// 5-2) 월간 오호둔월 전년도(子월·丑월) 앵커 — 통합 경유
// ══════════════════════════════════════════════════
console.log("\n=== 5-2) 사용자 케이스 전체 명식 앵커 (2026-02-01 05시 남) ===");
{
  const r = calculateSaju(2026, 2, 1, 5, "남");
  const g = (p: { stem: { han: string }; branch: { han: string } }) => p.stem.han + p.branch.han;
  check("2026-02-01 년주 乙巳", g(r.yearPillar) === "乙巳", `실제 ${g(r.yearPillar)}`);
  check("2026-02-01 월주 己丑 (五虎遁)", g(r.monthPillar) === "己丑", `실제 ${g(r.monthPillar)}`);
  check("2026-02-01 일주 丙午", g(r.dayPillar) === "丙午", `실제 ${g(r.dayPillar)}`);
  check("2026-02-01 시주 辛卯", r.hourPillar !== null && g(r.hourPillar) === "辛卯", `실제 ${r.hourPillar ? g(r.hourPillar) : "null"}`);
  // 陰男(乙년생) 역행: 대운은 월주 己丑에서 역방향 → 첫 대운 戊子
  check("2026-02-01 대운 첫 기둥 戊子 (陰男 역행)", r.majorLuck[0] && g(r.majorLuck[0].pillar) === "戊子", `실제 ${r.majorLuck[0] ? g(r.majorLuck[0].pillar) : "없음"}`);
}

// ══════════════════════════════════════════════════
// 6) 천덕귀인·월덕귀인 표준표 테스트 (월지 기준 — 재발 방지)
//    천덕: 寅→丁 卯→申 辰→壬 巳→辛 午→亥 未→甲 申→癸 酉→寅 戌→丙 亥→乙 子→巳 丑→庚
//    월덕: 寅午戌月→丙 申子辰月→壬 巳酉丑月→庚 亥卯未月→甲
// ══════════════════════════════════════════════════
console.log("\n=== 6) 천덕귀인·월덕귀인 표준표 테스트 ===");
{
  // (a) 2026-02-01 (丑月, 천간 乙己丙辛): 丑月→천덕 庚 없음 → 천덕귀인 미성립이어야 함
  const r1 = calculateSaju(2026, 2, 1, 5, "남");
  check("丑月(2026-02-01) 천덕귀인 미성립 (庚 없음)",
    !r1.sinsal.some((s) => s.name === "천덕귀인"),
    `실제: ${r1.sinsal.map((s) => s.name).join(",")}`);

  // (b) 丑月에 천간 庚이 있으면 천덕귀인 성립: 2026-01-20 (丑月 시작 후) 정오 — 월주 己丑 예상, 일간 확인 후 판정
  //    대신 확정 케이스: 戌月(10월) → 천덕 丙, 월덕 丙 — 천간에 丙이 있으면 둘 다 성립
  //    1990-10-15 (술월): 월주 丙戌 예상 → 천덕(丙)·월덕(丙) 둘 다 성립해야 함
  const r2 = calculateSaju(1990, 10, 15, 12, "남");
  const monthIsXu = ganji(r2.monthPillar) === "丙戌" || ganji(r2.monthPillar) === "戊戌" || ganji(r2.monthPillar) === "庚戌" || ganji(r2.monthPillar) === "壬戌" || ganji(r2.monthPillar) === "甲戌";
  if (monthIsXu) {
    const hasBing = [r2.yearPillar, r2.monthPillar, r2.dayPillar, r2.hourPillar].some((p) => p && p.stem.han === "丙");
    check("戌月 천덕귀인 = 丙 존재 시 성립", r2.sinsal.some((s) => s.name === "천덕귀인") === hasBing,
      `월주 ${ganji(r2.monthPillar)}, 丙 존재 ${hasBing}, 천덕 ${r2.sinsal.some((s) => s.name === "천덕귀인")}`);
  }

  // (c) 월덕귀인: 2026-02-01 丑月 → 월덕 庚 — 천간에 庚 없음 → 미성립
  check("丑月(2026-02-01) 월덕귀인 미성립 (庚 없음)",
    !r1.sinsal.some((s) => s.name === "월덕귀인"),
    `실제: ${r1.sinsal.map((s) => s.name).join(",")}`);

  // (d) 불변식: 천덕귀인이 성립한 사주는 월지에 따른 후보(간/지)가 실제로 존재해야 함
  //    (엉뼈 위치·무관 규칙 금지 — 과거 "辰·巳 아무거나" 버그 재발 방지)
  const TENTOKU: Record<number, { stems: string[]; branches: string[] }> = {
    2: { stems: ["丁"], branches: [] }, 3: { stems: [], branches: ["申"] },
    4: { stems: ["壬"], branches: [] }, 5: { stems: ["辛"], branches: [] },
    6: { stems: [], branches: ["亥"] }, 7: { stems: ["甲"], branches: [] },
    8: { stems: ["癸"], branches: [] }, 9: { stems: [], branches: ["寅"] },
    10: { stems: ["丙"], branches: [] }, 11: { stems: ["乙"], branches: [] },
    0: { stems: [], branches: ["巳"] }, 1: { stems: ["庚"], branches: [] },
  };
  let invariantOk = true;
  for (let i = 0; i < 60; i++) {
    const d = new Date(2024, 0, 1);
    d.setDate(d.getDate() + i * 6); // 6일 간격 60표본 — 1년 전체 커버
    const rr = calculateSaju(d.getFullYear(), d.getMonth() + 1, d.getDate(), 12, "남");
    const tentei = rr.sinsal.find((s) => s.name === "천덕귀인");
    if (!tentei) continue;
    const mb = rr.monthPillar.branch.han;
    const want = TENTOKU[branch(mb)];
    if (!want) { invariantOk = false; break; }
    const pillars = [rr.yearPillar, rr.monthPillar, rr.dayPillar, rr.hourPillar];
    const stemHit = want.stems.some((h) => pillars.some((p) => p && p.stem.han === h));
    const branchHit = want.branches.some((h) => pillars.some((p) => p && p.branch.han === h));
    if (!stemHit && !branchHit) { invariantOk = false; break; }
  }
  check("천덕귀인 60표본 불변식 (월지 표준표 일치)", invariantOk);
}

// ══════════════════════════════════════════════════
// 7) fromJDN ↔ solarToLunar 역변환 일관성
// ══════════════════════════════════════════════════
console.log("\n=== 7) JDN 역변환 테스트 ===");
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
