/**
 * saju-advanced.ts
 * 납음오행 · 천간 합충 · 격국 판정 · 종합 해석 모듈
 * saju-shared.ts의 타입/상수를 import하여 사용
 */

import {
  type Element, type Pillar, type TenGod, type Gender,
  STEMS, BRANCHES, PRODUCES, CONTROLS, ELEMENT_HAN,
  NAYIN_ELEMENTS, NAYIN_LABELS, NAYIN_HANJA,
  STEM_COMBOS, STEM_CONFLICTS,
  GYEOKGUK_DATA, STEM_INTERPRETATIONS, BRANCH_INTERPRETATIONS,
  HIDDEN_STEM_TYPES,
  getTenGod, getTwelveStage,
} from "./saju-shared";

// ================================================================
// 1. 납음오행 계산
// ================================================================

export interface NayinInfo {
  element: Element;
  label: string;
  labelHanja: string;
}

/**
 * 60갑자 인덱스(0~59)로 납음오행 조회
 * 갑자=0, 을축=1, 병인=2, ... 계해=59
 */
function getNayinIndex(stemIdx: number, branchIdx: number): number {
  // 60갑자 인덱스: 갑자(0,0)=0, 을축(1,1)=1, ...
  // 공식: stemIdx와 branchIdx가 같은 나머지를 가지는 조합
  let idx = stemIdx;
  while (idx % 12 !== branchIdx) idx += 10;
  return idx % 60;
}

export function getNayin(stemIdx: number, branchIdx: number): NayinInfo {
  const nayinIdx = getNayinIndex(stemIdx, branchIdx);
  return {
    element: NAYIN_ELEMENTS[nayinIdx],
    label: NAYIN_LABELS[nayinIdx],
    labelHanja: NAYIN_HANJA[nayinIdx],
  };
}

export function analyzeAllNayin(
  yearP: Pillar, monthP: Pillar, dayP: Pillar, hourP: Pillar | null,
): { year: NayinInfo; month: NayinInfo; day: NayinInfo; hour: NayinInfo | null } {
  return {
    year: getNayin(yearP.stemIndex, yearP.branchIndex),
    month: getNayin(monthP.stemIndex, monthP.branchIndex),
    day: getNayin(dayP.stemIndex, dayP.branchIndex),
    hour: hourP ? getNayin(hourP.stemIndex, hourP.branchIndex) : null,
  };
}

// ================================================================
// 2. 천간 합·충 분석
// ================================================================

export interface StemRelation {
  category: "합" | "충";
  stems: number[];
  positions: string[];
  resultElement: Element | null;
  description: string;
}

export function analyzeStemRelations(
  allStemIdxs: number[],
  positions: string[],
): StemRelation[] {
  const results: StemRelation[] = [];
  const n = allStemIdxs.length;

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = allStemIdxs[i];
      const b = allStemIdxs[j];
      const pos = [positions[i], positions[j]];

      // 천간 합 검사
      for (const combo of STEM_COMBOS) {
        if (
          (a === combo.pair[0] && b === combo.pair[1]) ||
          (a === combo.pair[1] && b === combo.pair[0])
        ) {
          results.push({
            category: "합",
            stems: [a, b],
            positions: pos,
            resultElement: combo.resultElement,
            description: combo.label,
          });
          break;
        }
      }

      // 천간 충 검사
      for (const conflict of STEM_CONFLICTS) {
        if (
          (a === conflict[0] && b === conflict[1]) ||
          (a === conflict[1] && b === conflict[0])
        ) {
          results.push({
            category: "충",
            stems: [a, b],
            positions: pos,
            resultElement: null,
            description: `${STEMS[a].kor}${STEMS[b].kor}충(${STEMS[a].han}${STEMS[b].han}沖)`,
          });
          break;
        }
      }
    }
  }

  return results;
}

// ================================================================
// 3. 격국 판정
// ================================================================

export interface GyeokGukResult {
  name: string;
  han: string;
  category: string;
  description: string;
  career: string;
  personality: string;
}

/**
 * 격국 판정
 * 월지 본기(첫 번째 지장간)를 기준으로 일간과의 관계로 격국 결정
 */
export function judgeGyeokGuk(
  dayMasterIdx: number,
  monthBranchIdx: number,
  dayMasterStrength: "극강" | "강" | "중화" | "약" | "극약",
): GyeokGukResult | null {
  const dmElem = STEMS[dayMasterIdx].element;
  const bonGiIdx = BRANCHES[monthBranchIdx].hiddenStems[0]; // 본기
  const bonGiElem = STEMS[bonGiIdx].element;

  const sameElem = dmElem === bonGiElem;
  const iProduce = PRODUCES[dmElem] === bonGiElem;
  const iControl = CONTROLS[dmElem] === bonGiElem;
  const controlsMe = CONTROLS[bonGiElem] === dmElem;
  const producesMe = PRODUCES[bonGiElem] === dmElem;

  const isStrong = dayMasterStrength === "강" || dayMasterStrength === "극강";
  // 일간과 본기의 음양 극성 비교 — 같은 극성이면 偏格, 다르면 正格 (십성 판정과 동일 규칙)
  const samePol = STEMS[dayMasterIdx].yinYang === STEMS[bonGiIdx].yinYang;

  let gyeokName: string;

  if (sameElem) {
    // 일간과 본기 오행이 같음
    // 강하면 양인격, 그 외 건록격
    gyeokName = isStrong ? "양인격" : "건록격";
  } else if (controlsMe) {
    // 본기가 일간을 극함 → 관격 (같은 극성: 偏官 / 다른 극성: 正官)
    gyeokName = samePol ? "편관격" : "정관격";
  } else if (iControl) {
    // 일간이 본기를 극함 → 재격 (같은 극성: 偏財 / 다른 극성: 正財)
    gyeokName = samePol ? "편재격" : "정재격";
  } else if (iProduce) {
    // 일간이 본기를 생함 → 식상격 (같은 극성: 食神 / 다른 극성: 傷官)
    gyeokName = samePol ? "식신격" : "상관격";
  } else if (producesMe) {
    // 본기가 일간을 생함 → 인격 (같은 극성: 偏印 / 다른 극성: 正印)
    gyeokName = samePol ? "편인격" : "정인격";
  } else {
    return null;
  }

  const data = GYEOKGUK_DATA[gyeokName];
  if (!data) return null;

  return {
    name: gyeokName,
    han: data.han,
    category: data.category,
    description: data.description,
    career: data.career,
    personality: data.personality,
  };
}

// ================================================================
// 4. 음력 변환 (간략 근사치)
// ================================================================

export interface LunarDate {
  year: number;
  month: number;
  day: number;
  isLeapMonth: boolean;
}

/**
 * 양력 → 음력 근사 변환
 * 참고: 정확한 변환을 위해서는 만세력 데이터 테이블이 필요
 * 이 함수는 절기 기반 근사치를 제공
 */
export function approximateLunarDate(
  year: number,
  month: number,
  day: number,
): LunarDate {
  // 음력-양력 차이는 연도에 따라 다름 (대략 1~2월 차이)
  // 간략 근사: 음력은 양력보다 약 21~51일 정도 늦음
  // 정밀한 변환은 별도 만세력 DB 필요

  const dayOfYear = getDayOfYear(year, month, day);

  // 대략적인 음력 시작일 (입춘 기준 근사)
  // 실제로는 매년 다르므로 만세력 DB 참조 필요
  const lunarNewYearApprox = getApproxLunarNewYear(year);
  const daysSinceNewYear = dayOfYear - lunarNewYearApprox;

  let lunarYear = year;
  let lunarMonth: number;
  let lunarDay: number;
  let isLeapMonth = false;

  if (daysSinceNewYear < 0) {
    lunarYear = year - 1;
    lunarDay = daysSinceNewYear + 355; // 근사 음력년 길이
  } else {
    lunarDay = daysSinceNewYear;
  }

  // 음력 월 계산 (평균 29.53일/월)
  lunarMonth = Math.floor(lunarDay / 29.53) + 1;
  lunarDay = Math.floor(lunarDay % 29.53) + 1;

  if (lunarMonth > 12) {
    lunarMonth = 12;
  }
  if (lunarMonth < 1) {
    lunarMonth = 1;
  }
  if (lunarDay < 1) {
    lunarDay = 1;
  }
  if (lunarDay > 30) {
    lunarDay = 30;
  }

  return { year: lunarYear, month: lunarMonth, day: lunarDay, isLeapMonth };
}

function getDayOfYear(year: number, month: number, day: number): number {
  const daysInMonth = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if ((year % 4 === 0 && year % 100 !== 0) || year % 400 === 0) {
    daysInMonth[2] = 29;
  }
  let total = 0;
  for (let m = 1; m < month; m++) {
    total += daysInMonth[m];
  }
  return total + day;
}

function getApproxLunarNewYear(year: number): number {
  // 음력 설날의 양력 대략 위치 (1월 21일~2월 20일 사이)
  // 간단한 근사 공식
  const base = 35 + ((year - 1900) * 11) % 30;
  return getDayOfYear(year, 1, Math.max(21, Math.min(20 + base % 30, 50)));
}

// ================================================================
// 5. 종합 해석 생성
// ================================================================

export interface ComprehensiveInterpretation {
  dayMaster: {
    symbol: string;
    image: string;
    personality: string;
    strength: string;
    weakness: string;
  };
  yearBranch: {
    animal: string;
    season: string;
    time: string;
    direction: string;
    personality: string;
    keywords: string[];
  };
  monthBranch: {
    animal: string;
    season: string;
    time: string;
    direction: string;
    personality: string;
    keywords: string[];
  };
  dayBranch: {
    animal: string;
    season: string;
    time: string;
    direction: string;
    personality: string;
    keywords: string[];
  };
  hourBranch: {
    animal: string;
    season: string;
    time: string;
    direction: string;
    personality: string;
    keywords: string[];
  } | null;
  overallSummary: string;
}

export function generateComprehensiveInterpretation(
  dayMasterIdx: number,
  yearBranchIdx: number,
  monthBranchIdx: number,
  dayBranchIdx: number,
  hourBranchIdx: number | null,
  gyeokGuk: GyeokGukResult | null,
  nayinDay: NayinInfo,
): ComprehensiveInterpretation {
  const dmKor = STEMS[dayMasterIdx].kor;
  const dmInterp = STEM_INTERPRETATIONS[dmKor];

  const yearBranch = BRANCH_INTERPRETATIONS[BRANCHES[yearBranchIdx].kor];
  const monthBranch = BRANCH_INTERPRETATIONS[BRANCHES[monthBranchIdx].kor];
  const dayBranch = BRANCH_INTERPRETATIONS[BRANCHES[dayBranchIdx].kor];
  const hourBranch = hourBranchIdx !== null
    ? BRANCH_INTERPRETATIONS[BRANCHES[hourBranchIdx].kor]
    : null;

  // 종합 요약 생성
  const lines: string[] = [];
  lines.push(`${dmInterp.symbol}의 기질을 가진 ${dmKor}(${STEMS[dayMasterIdx].han})일간입니다.`);
  lines.push(`${dmInterp.personality}의 특성을 보이며, 강점은 "${dmInterp.strength}", 약점은 "${dmInterp.weakness}"입니다.`);
  lines.push(`납음오행은 ${nayinDay.label}(${nayinDay.labelHanja})입니다.`);

  if (gyeokGuk) {
    lines.push(`격국은 ${gyeokGuk.name}(${gyeokGuk.han})으로, ${gyeokGuk.description}합니다.`);
    lines.push(`적합 직업: ${gyeokGuk.career}`);
  }

  lines.push(`년지 ${BRANCHES[yearBranchIdx].kor}(${yearBranch.animal})의 영향으로 ${yearBranch.personality} 성향이 있으며,`);
  lines.push(`월지 ${BRANCHES[monthBranchIdx].kor}(${monthBranch.animal})의 계절적 에너지가 사회적 성격을 형성합니다.`);
  lines.push(`일지 ${BRANCHES[dayBranchIdx].kor}(${dayBranch.animal})은 배우자궁과 내면을 나타냅니다.`);

  if (hourBranch) {
    lines.push(`시지 ${BRANCHES[hourBranchIdx!].kor}(${hourBranch.animal})은 자녀궁과 말년운을 상징합니다.`);
  }

  return {
    dayMaster: {
      symbol: dmInterp.symbol,
      image: dmInterp.image,
      personality: dmInterp.personality,
      strength: dmInterp.strength,
      weakness: dmInterp.weakness,
    },
    yearBranch,
    monthBranch,
    dayBranch,
    hourBranch,
    overallSummary: lines.join("\n"),
  };
}

// ================================================================
// 6. 통합 포맷터
// ================================================================

export function formatAdvancedAnalysis(
  nayin: { year: NayinInfo; month: NayinInfo; day: NayinInfo; hour: NayinInfo | null },
  stemRelations: StemRelation[],
  gyeokGuk: GyeokGukResult | null,
  interpretation: ComprehensiveInterpretation,
): string {
  const lines: string[] = [];
  const sep = "═".repeat(62);

  lines.push(sep);
  lines.push("  심화 분석 결과");
  lines.push(sep);

  // 납음오행
  lines.push("");
  lines.push("  [납음오행]");
  lines.push(`    년주: ${nayin.year.label}(${nayin.year.labelHanja}) — ${nayin.year.element}`);
  lines.push(`    월주: ${nayin.month.label}(${nayin.month.labelHanja}) — ${nayin.month.element}`);
  lines.push(`    일주: ${nayin.day.label}(${nayin.day.labelHanja}) — ${nayin.day.element}`);
  if (nayin.hour) {
    lines.push(`    시주: ${nayin.hour.label}(${nayin.hour.labelHanja}) — ${nayin.hour.element}`);
  }

  // 천간 관계
  if (stemRelations.length > 0) {
    lines.push("");
    lines.push("  [천간 관계]");
    for (const rel of stemRelations) {
      const tag = rel.category === "합" ? "◎" : "╳";
      const extra = rel.resultElement ? ` → ${rel.resultElement}(${ELEMENT_HAN[rel.resultElement]})` : "";
      lines.push(`    ${tag} ${rel.description}${extra}  (${rel.positions.join(", ")})`);
    }
  }

  // 격국
  if (gyeokGuk) {
    lines.push("");
    lines.push("  [격국]");
    lines.push(`    ${gyeokGuk.name}(${gyeokGuk.han}) — ${gyeokGuk.category}`);
    lines.push(`    ${gyeokGuk.description}`);
    lines.push(`    성격: ${gyeokGuk.personality}`);
    lines.push(`    직업: ${gyeokGuk.career}`);
  }

  // 종합 해석
  lines.push("");
  lines.push("  [종합 해석]");
  lines.push(`    일간: ${interpretation.dayMaster.symbol} — ${interpretation.dayMaster.personality}`);
  lines.push(`    이미지: ${interpretation.dayMaster.image}`);
  lines.push(`    강점: ${interpretation.dayMaster.strength}`);
  lines.push(`    약점: ${interpretation.dayMaster.weakness}`);
  lines.push("");
  lines.push(`    년지(${interpretation.yearBranch.animal}): ${interpretation.yearBranch.personality}`);
  lines.push(`    월지(${interpretation.monthBranch.animal}): ${interpretation.monthBranch.personality}`);
  lines.push(`    일지(${interpretation.dayBranch.animal}): ${interpretation.dayBranch.personality}`);
  if (interpretation.hourBranch) {
    lines.push(`    시지(${interpretation.hourBranch.animal}): ${interpretation.hourBranch.personality}`);
  }

  lines.push("");
  lines.push("  [종합 요약]");
  // 줄바꿈 처리
  for (const line of interpretation.overallSummary.split("\n")) {
    lines.push(`    ${line}`);
  }

  lines.push(sep);
  return lines.join("\n");
}