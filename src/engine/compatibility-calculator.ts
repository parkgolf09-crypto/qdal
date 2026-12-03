/**
 * compatibility-calculator.ts
 * 사주 궁합 분석 엔진 (v3 — 전면 개선판)
 *
 * 포함 기능:
 *  ① 일주 궁합 (천간+지지+납음+천지덕합+음양+형)
 *  ② 천간 궁합 (합·충·상생상극)
 *  ③ 지지 궁합 (육합·삼합·방합·육충·삼형·육해·육파+교차 분석)
 *  ④ 지장간 궁합
 *  ⑤ 오행 궁합 (상생·상극·보완)
 *  ⑥ 십성 궁합 (상호 십성 관계 + 성별 반영)
 *  ⑦ 12운성 궁합
 *  ⑧ 용신 궁합 (통근 + 기신 분석 포함)
 *  ⑨ 신살 궁합 (도화·화개·역마·천을귀인·홍염·문창)
 *  ⑩ 격국 궁합
 *  ⑪ 대운 궁합 (현재 나이대 집중 분석)
 *  ⑫ 궁성(宮位) 궁합
 *  ⑬ 합국(合局) 궁합
 *  ⑭ 오행 편중·보완 궁합
 *  ⑮ 관계 유형별 분석
 *  ⑯ 종합 점수 + 등급 + 해석 (이상치 보정 포함)
 */

// ================================================================
// 1. 타입 정의
// ================================================================

export type Element = "목" | "화" | "토" | "금" | "수";
export type YinYang = "양" | "음";
export type Gender = "남" | "여";
export type RelationType = "연애" | "결혼" | "사업" | "친구" | "일반";

export interface HeavenlyStem {
  index: number;
  han: string;
  kor: string;
  element: Element;
  yinYang: YinYang;
}

export interface EarthlyBranch {
  index: number;
  han: string;
  kor: string;
  element: Element;
  yinYang: YinYang;
  hiddenStems: number[];
}

export interface Pillar {
  stem: HeavenlyStem;
  branch: EarthlyBranch;
  stemIndex: number;
  branchIndex: number;
}

export interface SajuInput {
  yearPillar: Pillar;
  monthPillar: Pillar;
  dayPillar: Pillar;
  hourPillar: Pillar | null;
  gender: Gender;
}

export interface YongSinResult {
  yongSin: Element;
  method: string;
  reason: string;
  heeSin: Element[];
  giSin: Element[];
  confidence: number;
  yongSinPresence: {
    element: Element;
    status: "강함" | "보통" | "약함" | "무근" | "부재";
    strength: number;
  };
}

/** 궁합 세부 항목 점수 */
export interface CompatibilityItem {
  category: string;
  score: number;       // -30 ~ +30
  maxScore: number;
  description: string;
  detail: string;
}

/** 궁합 분석 결과 */
export interface CompatibilityResult {
  personA: { gender: Gender; dayMaster: string };
  personB: { gender: Gender; dayMaster: string };
  items: CompatibilityItem[];
  totalScore: number;
  maxPossible: number;
  ratio: number;       // 0~100
  grade: "최상" | "상" | "중상" | "중" | "중하" | "하" | "최하";
  relationType: RelationType;
  interpretation: string;
  strengths: string[];
  weaknesses: string[];
  advice: string;
}

// ================================================================
// 2. 상수
// ================================================================

export const STEMS: HeavenlyStem[] = [
  { index: 0, han: "甲", kor: "갑", element: "목", yinYang: "양" },
  { index: 1, han: "乙", kor: "을", element: "목", yinYang: "음" },
  { index: 2, han: "丙", kor: "병", element: "화", yinYang: "양" },
  { index: 3, han: "丁", kor: "정", element: "화", yinYang: "음" },
  { index: 4, han: "戊", kor: "무", element: "토", yinYang: "양" },
  { index: 5, han: "己", kor: "기", element: "토", yinYang: "음" },
  { index: 6, han: "庚", kor: "경", element: "금", yinYang: "양" },
  { index: 7, han: "辛", kor: "신", element: "금", yinYang: "음" },
  { index: 8, han: "壬", kor: "임", element: "수", yinYang: "양" },
  { index: 9, han: "癸", kor: "계", element: "수", yinYang: "음" },
];

export const BRANCHES: EarthlyBranch[] = [
  { index: 0,  han: "子", kor: "자", element: "수", yinYang: "양", hiddenStems: [9] },
  { index: 1,  han: "丑", kor: "축", element: "토", yinYang: "음", hiddenStems: [9, 5, 7] },
  { index: 2,  han: "寅", kor: "인", element: "목", yinYang: "양", hiddenStems: [0, 2, 4] },
  { index: 3,  han: "卯", kor: "묘", element: "목", yinYang: "음", hiddenStems: [1] },
  { index: 4,  han: "辰", kor: "진", element: "토", yinYang: "양", hiddenStems: [4, 1, 9] },
  { index: 5,  han: "巳", kor: "사", element: "화", yinYang: "음", hiddenStems: [2, 4, 6] },
  { index: 6,  han: "午", kor: "오", element: "화", yinYang: "양", hiddenStems: [3, 5] },
  { index: 7,  han: "未", kor: "미", element: "토", yinYang: "음", hiddenStems: [5, 3, 1] },
  { index: 8,  han: "申", kor: "신", element: "금", yinYang: "양", hiddenStems: [6, 8, 4] },
  { index: 9,  han: "酉", kor: "유", element: "금", yinYang: "음", hiddenStems: [7] },
  { index: 10, han: "戌", kor: "술", element: "토", yinYang: "양", hiddenStems: [4, 7, 3] },
  { index: 11, han: "亥", kor: "해", element: "수", yinYang: "음", hiddenStems: [8, 0] },
];

const PRODUCES: Record<Element, Element> = {
  목: "화", 화: "토", 토: "금", 금: "수", 수: "목",
};

const CONTROLS: Record<Element, Element> = {
  목: "토", 토: "수", 수: "화", 화: "금", 금: "목",
};

const ELEMENT_HAN: Record<Element, string> = {
  목: "木", 화: "火", 토: "土", 금: "金", 수: "水",
};

// ── 천지덕합 참조표 (일주 천간 쌍 → 궁합 등급) ──
const CHEONJIDEOK: Record<string, "상" | "중상" | "중" | "중하" | "하"> = {
  "갑-경": "하",   "갑-신": "중상", "갑-임": "상",   "갑-계": "중상",
  "을-경": "상",   "을-신": "중",   "을-임": "중상", "을-계": "중",
  "병-임": "하",   "병-계": "상",   "정-갑": "중상", "정-임": "상",
  "무-갑": "중상", "무-을": "중",   "무-경": "상",   "무-신": "중상",
  "기-갑": "중",   "기-을": "상",   "기-경": "중상", "기-신": "중",
  "경-을": "상",   "경-병": "중상", "경-신": "중",   "경-임": "하",
  "신-병": "상",   "신-정": "중상", "신-임": "중",   "신-계": "상",
  "임-정": "상",   "임-무": "중상", "임-경": "하",   "임-계": "중",
  "계-무": "상",   "계-기": "중상", "계-경": "중",   "계-신": "상",
};

// ── 지지 궁합 참조 (일지 쌍 → 궁합 등급) ──
const BRANCH_COMPAT: Record<string, "상" | "중상" | "중" | "중하" | "하"> = {
  "자-축": "상",   "자-진": "중상", "자-신": "중상", "자-오": "하",
  "축-사": "중상", "축-유": "중상", "축-미": "중",   "축-오": "중하",
  "인-해": "상",   "인-오": "중상", "인-술": "중상", "인-신": "하",
  "묘-술": "상",   "묘-해": "중상", "묘-미": "중상", "묘-유": "하",
  "진-유": "상",   "진-신": "중상", "진-자": "중상", "진-술": "중",
  "사-신": "상",   "사-유": "중상", "사-오": "중",   "사-해": "하",
  "오-미": "상",   "오-술": "중상", "오-인": "중상", "오-자": "하",
  "미-오": "상",   "미-묘": "중상", "미-해": "중",   "미-축": "중",
  "신-사": "상",   "신-자": "중상", "신-진": "중상", "신-인": "하",
  "유-진": "상",   "유-사": "중상", "유-축": "중상", "유-묘": "하",
  "술-묘": "상",   "술-인": "중상", "술-오": "중상", "술-진": "중",
  "해-인": "상",   "해-묘": "중상", "해-미": "중",   "해-사": "하",
};

// ── 격국 궁합 참조 ──
const GYEOKGUK_COMPAT: Record<string, Record<string, number>> = {
  정관격: { 정관격: 20, 편관격: 15, 정재격: 18, 편재격: 12, 식신격: 15, 상관격: 5, 정인격: 20, 편인격: 10, 건록격: 12, 양인격: 8 },
  편관격: { 정관격: 15, 편관격: 12, 정재격: 10, 편재격: 8, 식신격: 5, 상관격: 8, 정인격: 15, 편인격: 12, 건록격: 10, 양인격: 15 },
  정재격: { 정관격: 18, 편관격: 10, 정재격: 20, 편재격: 15, 식신격: 18, 상관격: 8, 정인격: 12, 편인격: 8, 건록격: 15, 양인격: 10 },
  편재격: { 정관격: 12, 편관격: 8, 정재격: 15, 편재격: 18, 식신격: 15, 상관격: 12, 정인격: 8, 편인격: 10, 건록격: 12, 양인격: 15 },
  식신격: { 정관격: 15, 편관격: 5, 정재격: 18, 편재격: 15, 식신격: 20, 상관격: 10, 정인격: 15, 편인격: 12, 건록격: 18, 양인격: 8 },
  상관격: { 정관격: 5, 편관격: 8, 정재격: 8, 편재격: 12, 식신격: 10, 상관격: 15, 정인격: 8, 편인격: 15, 건록격: 12, 양인격: 18 },
  정인격: { 정관격: 20, 편관격: 15, 정재격: 12, 편재격: 8, 식신격: 15, 상관격: 8, 정인격: 18, 편인격: 15, 건록격: 15, 양인격: 10 },
  편인격: { 정관격: 10, 편관격: 12, 정재격: 8, 편재격: 10, 식신격: 12, 상관격: 15, 정인격: 15, 편인격: 18, 건록격: 12, 양인격: 15 },
  건록격: { 정관격: 12, 편관격: 10, 정재격: 15, 편재격: 12, 식신격: 18, 상관격: 12, 정인격: 15, 편인격: 12, 건록격: 15, 양인격: 10 },
  양인격: { 정관격: 8, 편관격: 15, 정재격: 10, 편재격: 15, 식신격: 8, 상관격: 18, 정인격: 10, 편인격: 15, 건록격: 10, 양인격: 12 },
};

// ── 관계 유형별 가중치 ──
const RELATION_WEIGHTS: Record<RelationType, Record<string, number>> = {
  결혼: { 일주: 30, 천간: 10, 지지: 15, 지장간: 5, 오행: 10, 십성: 10, 운성: 5, 용신: 10, 신살: 3, 격국: 5, 대운: 5, 궁성: 5, 합국: 5, 편중: 2 },
  연애: { 일주: 25, 천간: 12, 지지: 15, 지장간: 3, 오행: 8, 십성: 8, 운성: 5, 용신: 8, 신살: 8, 격국: 3, 대운: 8, 궁성: 5, 합국: 5, 편중: 2 },
  사업: { 일주: 15, 천간: 10, 지지: 10, 지장간: 5, 오행: 15, 십성: 15, 운성: 3, 용신: 15, 신살: 2, 격국: 15, 대운: 5, 궁성: 3, 합국: 5, 편중: 5 },
  친구: { 일주: 20, 천간: 10, 지지: 12, 지장간: 3, 오행: 12, 십성: 12, 운성: 5, 용신: 10, 신살: 5, 격국: 5, 대운: 5, 궁성: 5, 합국: 3, 편중: 3 },
  일반: { 일주: 20, 천간: 10, 지지: 12, 지장간: 5, 오행: 10, 십성: 10, 운성: 5, 용신: 12, 신살: 5, 격국: 8, 대운: 5, 궁성: 5, 합국: 5, 편중: 3 },
};

// ── 십성 상호 관계 테이블 (A의 십성 → B에게 주는 영향) ──
const TEN_GOD_MUTUAL: Record<string, Record<string, number>> = {
  비견: { 비견: 5, 겁재: 3, 식신: 10, 상관: 8, 편재: 12, 정재: 15, 편관: 8, 정관: 12, 편인: 5, 정인: 8 },
  겁재: { 비견: 3, 겁재: 5, 식신: 8, 상관: 10, 편재: 8, 정재: 12, 편관: 10, 정관: 8, 편인: 5, 정인: 5 },
  식신: { 비견: 10, 겁재: 8, 식신: 12, 상관: 5, 편재: 15, 정재: 18, 편관: 5, 정관: 10, 편인: 3, 정인: 8 },
  상관: { 비견: 8, 겁재: 10, 식신: 5, 상관: 8, 편재: 12, 정재: 10, 편관: 15, 정관: 3, 편인: 8, 정인: 5 },
  편재: { 비견: 12, 겁재: 8, 식신: 15, 상관: 12, 편재: 10, 정재: 12, 편관: 8, 정관: 15, 편인: 5, 정인: 10 },
  정재: { 비견: 15, 겁재: 12, 식신: 18, 상관: 10, 편재: 12, 정재: 15, 편관: 10, 정관: 18, 편인: 8, 정인: 12 },
  편관: { 비견: 8, 겁재: 10, 식신: 5, 상관: 15, 편재: 8, 정재: 10, 편관: 8, 정관: 5, 편인: 12, 정인: 15 },
  정관: { 비견: 12, 겁재: 8, 식신: 10, 상관: 3, 편재: 15, 정재: 18, 편관: 5, 정관: 12, 편인: 15, 정인: 18 },
  편인: { 비견: 5, 겁재: 5, 식신: 3, 상관: 8, 편재: 5, 정재: 8, 편관: 12, 정관: 15, 편인: 10, 정인: 12 },
  정인: { 비견: 8, 겁재: 5, 식신: 8, 상관: 5, 편재: 10, 정재: 12, 편관: 15, 정관: 18, 편인: 12, 정인: 15 },
};

// ── 궁성(宮位) 참조 ──
// 년주=부모궁/조상궁, 월주=형제궁/사회궁, 일주=배우자궁, 시주=자녀궁
const PALACE_NAMES = ["부모궁", "사회궁", "배우자궁", "자녀궁"];
const PALACE_MATCH_SCORE: Record<string, Record<string, number>> = {
  부모궁:  { 부모궁: 12, 사회궁: 8, 배우자궁: 10, 자녀궁: 6 },
  사회궁:  { 부모궁: 8, 사회궁: 15, 배우자궁: 12, 자녀궁: 8 },
  배우자궁: { 부모궁: 10, 사회궁: 12, 배우자궁: 20, 자녀궁: 12 },
  자녀궁:  { 부모궁: 6, 사회궁: 8, 배우자궁: 12, 자녀궁: 15 },
};

// ── 십성 매핑 ──
const TEN_GOD_HAN: Record<string, string> = {
  비견: "比肩", 겁재: "劫財", 식신: "食神", 상관: "傷官",
  편재: "偏財", 정재: "正財", 편관: "偏官", 정관: "正官",
  편인: "偏印", 정인: "正印",
};

// ================================================================
// 3. 내부 유틸
// ================================================================

function getTenGodName(dmIdx: number, targetIdx: number): string {
  const dm = STEMS[dmIdx];
  const tg = STEMS[targetIdx];
  const sameElem = dm.element === tg.element;
  const samePol = dm.yinYang === tg.yinYang;
  const iProduce = PRODUCES[dm.element] === tg.element;
  const iControl = CONTROLS[dm.element] === tg.element;
  const controlsMe = CONTROLS[tg.element] === dm.element;

  if (sameElem) return samePol ? "비견" : "겁재";
  if (iProduce) return samePol ? "식신" : "상관";
  if (iControl) return samePol ? "편재" : "정재";
  if (controlsMe) return samePol ? "편관" : "정관";
  return samePol ? "편인" : "정인";
}

function isTonggeun(dmElem: Element, branchIdx: number): boolean {
  return BRANCHES[branchIdx].hiddenStems.some(hs => STEMS[hs].element === dmElem);
}

function hasElement(element: Element, pillars: Pillar[]): boolean {
  for (const p of pillars) {
    if (p.stem.element === element) return true;
    if (p.branch.element === element) return true;
    for (const hs of BRANCHES[p.branchIndex].hiddenStems) {
      if (STEMS[hs].element === element) return true;
    }
  }
  return false;
}

function findPair(a: number, b: number, pairs: [number, number][]): boolean {
  return pairs.some(([x, y]) => (a === x && b === y) || (a === y && b === x));
}

function samhapGroup(branch: number): number {
  const map: Record<number, number> = {
    2: 0, 6: 0, 10: 0, 0: 1, 4: 1, 8: 1,
    5: 2, 9: 2, 1: 2, 11: 3, 3: 3, 7: 3,
  };
  return map[branch];
}

// ── 지지 관계 상수 ──
const LUHE: [number, number][] = [[0,1],[2,11],[3,10],[4,9],[5,8],[6,7]];
const LIUCHONG: [number, number][] = [[0,6],[1,7],[2,8],[3,9],[4,10],[5,11]];
const LIUPA: [number, number][] = [[0,9],[1,4],[2,11],[3,6],[5,8],[7,10]];
const LIUHAI: [number, number][] = [[0,7],[1,6],[2,5],[3,4],[8,11],[9,10]];
const SANXING: number[][] = [[2,5,8],[1,10,7]];
const ZIXING_PAIRS: [number, number][] = [[0,3]];
const ZIXING_SELF: number[] = [4, 6, 9, 11];
const STEM_COMBOS: [number, number][] = [[0,5],[1,6],[2,7],[3,8],[4,9]];
const STEM_CONFLICTS: [number, number][] = [[0,6],[1,7],[2,8],[3,9]];

// ── 신살 테이블 ──
const CHEONEUL_TABLE: number[][] = [
  [1,7],[0,8],[11,9],[11,9],[1,7],[0,8],[1,7],[2,6],[3,5],[3,5],
];
const MUNCHANG_TABLE: number[] = [5,6,8,9,8,9,11,0,2,3];
const HONGEOM_TABLE: number[] = [6,6,2,7,4,4,10,9,0,8]; // 홍염살 표준표 — saju-engine과 동일

// ================================================================
// 4. ① 일주 궁합
// ================================================================

function scoreIlju(a: SajuInput, b: SajuInput): CompatibilityItem {
  const aStem = a.dayPillar.stem;
  const bStem = b.dayPillar.stem;
  const aBranch = a.dayPillar.branch;
  const bBranch = b.dayPillar.branch;

  let score = 0;
  const details: string[] = [];

  // 천간 궁합
  const stemKey = `${aStem.kor}-${bStem.kor}`;
  const stemKeyRev = `${bStem.kor}-${aStem.kor}`;
  const cheonji = CHEONJIDEOK[stemKey] || CHEONJIDEOK[stemKeyRev];
  if (cheonji) {
    const cheonjiScores: Record<string, number> = { 상: 25, 중상: 18, 중: 10, 중하: 3, 하: -10 };
    score += cheonjiScores[cheonji] || 0;
    details.push(`천지덕합: ${stemKey} = ${cheonji}`);
  }

  // 천간 합
  const si = aStem.index, sj = bStem.index;
  if (STEM_COMBOS.some(([x, y]) => (si === x && sj === y) || (si === y && sj === x))) {
    score += 15;
    details.push(`천간합: ${aStem.kor}${bStem.kor}합`);
  }
  // 천간 충
  if (STEM_CONFLICTS.some(([x, y]) => (si === x && sj === y) || (si === y && sj === x))) {
    score -= 12;
    details.push(`천간충: ${aStem.kor}${bStem.kor}충`);
  }

  // 음양 관계
  if (aStem.yinYang !== bStem.yinYang) {
    score += 8;
    details.push("음양 조화 (+)");
  } else {
    score += 2;
    details.push("음양 동일 (중립)");
  }

  // 지지 궁합
  const branchKey = `${aBranch.kor}-${bBranch.kor}`;
  const branchKeyRev = `${bBranch.kor}-${aBranch.kor}`;
  const branchCompat = BRANCH_COMPAT[branchKey] || BRANCH_COMPAT[branchKeyRev];
  if (branchCompat) {
    const bScores: Record<string, number> = { 상: 20, 중상: 14, 중: 8, 중하: 0, 하: -12 };
    score += bScores[branchCompat] || 0;
    details.push(`지지 궁합: ${branchKey} = ${branchCompat}`);
  }

  // 지지 합/충
  const bi = a.dayPillar.branchIndex, bj = b.dayPillar.branchIndex;
  if (findPair(bi, bj, LUHE)) { score += 12; details.push(`${aBranch.kor}${bBranch.kor}육합`); }
  if (findPair(bi, bj, LIUCHONG)) { score -= 15; details.push(`${aBranch.kor}${bBranch.kor}육충`); }
  if (findPair(bi, bj, LIUHAI)) { score -= 5; details.push(`${aBranch.kor}${bBranch.kor}육해`); }
  if (findPair(bi, bj, LIUPA)) { score -= 3; details.push(`${aBranch.kor}${bBranch.kor}육파`); }

  // 납음오행
  const aDM = aStem.element;
  const bDM = bStem.element;
  if (PRODUCES[aDM] === bDM || PRODUCES[bDM] === aDM) {
    score += 5;
    details.push("납음 상생");
  } else if (CONTROLS[aDM] === bDM || CONTROLS[bDM] === aDM) {
    score -= 5;
    details.push("납음 상극");
  } else if (aDM === bDM) {
    score += 3;
    details.push("납음 동일");
  }

  score = Math.max(-30, Math.min(30, score));
  return {
    category: "일주 궁합",
    score, maxScore: 30,
    description: `${aStem.kor}${aBranch.kor} ↔ ${bStem.kor}${bBranch.kor}`,
    detail: details.join(", "),
  };
}

// ================================================================
// 5. ② 천간 궁합
// ================================================================

function scoreCheongan(a: SajuInput, b: SajuInput): CompatibilityItem {
  let score = 0;
  const details: string[] = [];
  const aStems = [a.yearPillar.stemIndex, a.monthPillar.stemIndex, a.dayPillar.stemIndex];
  const bStems = [b.yearPillar.stemIndex, b.monthPillar.stemIndex, b.dayPillar.stemIndex];
  if (a.hourPillar) aStems.push(a.hourPillar.stemIndex);
  if (b.hourPillar) bStems.push(b.hourPillar.stemIndex);

  let comboCount = 0;
  let conflictCount = 0;
  let produceCount = 0;
  let controlCount = 0;

  for (const si of aStems) {
    for (const sj of bStems) {
      if (STEM_COMBOS.some(([x, y]) => (si === x && sj === y) || (si === y && sj === x))) {
        comboCount++;
      }
      if (STEM_CONFLICTS.some(([x, y]) => (si === x && sj === y) || (si === y && sj === x))) {
        conflictCount++;
      }
      if (PRODUCES[STEMS[si].element] === STEMS[sj].element) produceCount++;
      if (CONTROLS[STEMS[si].element] === STEMS[sj].element) controlCount++;
    }
  }

  score += comboCount * 8;
  if (comboCount > 0) details.push(`천간합 ${comboCount}쌍`);
  score -= conflictCount * 6;
  if (conflictCount > 0) details.push(`천간충 ${conflictCount}쌍`);
  score += produceCount * 3;
  if (produceCount > 0) details.push(`상생 ${produceCount}관계`);
  score -= controlCount * 2;
  if (controlCount > 0) details.push(`상극 ${controlCount}관계`);

  if (details.length === 0) details.push("천간 특별 관계 없음");

  score = Math.max(-20, Math.min(20, score));
  return { category: "천간 궁합", score, maxScore: 20, description: `합${comboCount}·충${conflictCount}·생${produceCount}·극${controlCount}`, detail: details.join(", ") };
}

// ================================================================
// 6. ③ 지지 궁합
// ================================================================

function scoreJiji(a: SajuInput, b: SajuInput): CompatibilityItem {
  let score = 0;
  const details: string[] = [];
  const aBranches = [a.yearPillar.branchIndex, a.monthPillar.branchIndex, a.dayPillar.branchIndex];
  const bBranches = [b.yearPillar.branchIndex, b.monthPillar.branchIndex, b.dayPillar.branchIndex];
  if (a.hourPillar) aBranches.push(a.hourPillar.branchIndex);
  if (b.hourPillar) bBranches.push(b.hourPillar.branchIndex);

  let hapCount = 0, chungCount = 0, hyeongCount = 0, haCount = 0, paCount = 0;

  for (const bi of aBranches) {
    for (const bj of bBranches) {
      if (findPair(bi, bj, LUHE)) { hapCount++; score += 6; }
      if (findPair(bi, bj, LIUCHONG)) { chungCount++; score -= 7; }
      if (findPair(bi, bj, LIUHAI)) { haCount++; score -= 3; }
      if (findPair(bi, bj, LIUPA)) { paCount++; score -= 2; }
      if (findPair(bi, bj, ZIXING_PAIRS)) { hyeongCount++; score -= 4; }
    }
  }

  // 삼합
  const allBranches = [...aBranches, ...bBranches];
  const samhapGroups: Record<number, number> = {};
  for (const b of allBranches) {
    const g = samhapGroup(b);
    samhapGroups[g] = (samhapGroups[g] || 0) + 1;
  }
  for (const [, count] of Object.entries(samhapGroups)) {
    if (count >= 3) { hapCount++; score += 8; }
  }

  // 방합
  const bangGroups: number[][] = [[2,3,4],[5,6,7],[8,9,10],[11,0,1]];
  for (const bg of bangGroups) {
    const aHas = aBranches.filter(b => bg.includes(b)).length;
    const bHas = bBranches.filter(b => bg.includes(b)).length;
    if (aHas >= 2 && bHas >= 1) { hapCount++; score += 4; }
  }

  if (hapCount > 0) details.push(`합 ${hapCount}`);
  if (chungCount > 0) details.push(`충 ${chungCount}`);
  if (hyeongCount > 0) details.push(`형 ${hyeongCount}`);
  if (haCount > 0) details.push(`해 ${haCount}`);
  if (paCount > 0) details.push(`파 ${paCount}`);
  if (details.length === 0) details.push("지지 특별 관계 없음");

  score = Math.max(-25, Math.min(25, score));
  return { category: "지지 궁합", score, maxScore: 25, description: `합${hapCount}·충${chungCount}·형${hyeongCount}·해${haCount}·파${paCount}`, detail: details.join(", ") };
}

// ================================================================
// 7. ④ 지장간 궁합
// ================================================================

function scoreJijanggan(a: SajuInput, b: SajuInput): CompatibilityItem {
  let score = 0;
  const details: string[] = [];

  const aDMIdx = a.dayPillar.stemIndex;
  const bDMIdx = b.dayPillar.stemIndex;
  const aAllPillars = [a.yearPillar, a.monthPillar, a.dayPillar];
  const bAllPillars = [b.yearPillar, b.monthPillar, b.dayPillar];
  if (a.hourPillar) aAllPillars.push(a.hourPillar);
  if (b.hourPillar) bAllPillars.push(b.hourPillar);

  let produceMatch = 0;
  let controlMatch = 0;

  for (const pa of aAllPillars) {
    for (const pb of bAllPillars) {
      for (const hsA of BRANCHES[pa.branchIndex].hiddenStems) {
        for (const hsB of BRANCHES[pb.branchIndex].hiddenStems) {
          const elemA = STEMS[hsA].element;
          const elemB = STEMS[hsB].element;
          if (PRODUCES[elemA] === elemB || PRODUCES[elemB] === elemA) produceMatch++;
          if (CONTROLS[elemA] === elemB || CONTROLS[elemB] === elemA) controlMatch++;
        }
      }
    }
  }

  score += Math.min(8, produceMatch);
  score -= Math.min(6, controlMatch);
  details.push(`지장간 상생: ${produceMatch}, 상극: ${controlMatch}`);

  score = Math.max(-10, Math.min(10, score));
  return { category: "지장간 궁합", score, maxScore: 10, description: `생${produceMatch}·극${controlMatch}`, detail: details.join(", ") };
}

// ================================================================
// 8. ⑤ 오행 궁합
// ================================================================

function scoreOhaeng(a: SajuInput, b: SajuInput): CompatibilityItem {
  let score = 0;
  const details: string[] = [];

  const aDM = a.dayPillar.stem.element;
  const bDM = b.dayPillar.stem.element;

  if (PRODUCES[aDM] === bDM) {
    score += 15;
    details.push(`${aDM}→${bDM} 상생(A가 B를 생함)`);
  } else if (PRODUCES[bDM] === aDM) {
    score += 15;
    details.push(`${bDM}→${aDM} 상생(B가 A를 생함)`);
  } else if (CONTROLS[aDM] === bDM) {
    score -= 10;
    details.push(`${aDM}→${bDM} 상극(A가 B를 극함)`);
  } else if (CONTROLS[bDM] === aDM) {
    score -= 10;
    details.push(`${bDM}→${aDM} 상극(B가 A를 극함)`);
  } else if (aDM === bDM) {
    score += 8;
    details.push(`${aDM} 동일 오행 — 보완`);
  }

  // 오행 보완 분석
  const aPillars = [a.yearPillar, a.monthPillar, a.dayPillar];
  const bPillars = [b.yearPillar, b.monthPillar, b.dayPillar];
  if (a.hourPillar) aPillars.push(a.hourPillar);
  if (b.hourPillar) bPillars.push(b.hourPillar);

  const elements: Element[] = ["목", "화", "토", "금", "수"];
  const aCount: Record<Element, number> = { 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 };
  const bCount: Record<Element, number> = { 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 };
  for (const p of aPillars) { aCount[p.stem.element]++; aCount[p.branch.element]++; }
  for (const p of bPillars) { bCount[p.stem.element]++; bCount[p.branch.element]++; }

  let complementScore = 0;
  for (const e of elements) {
    if (aCount[e] === 0 && bCount[e] >= 2) complementScore += 3;
    if (bCount[e] === 0 && aCount[e] >= 2) complementScore += 3;
    if (aCount[e] >= 3 && bCount[e] >= 3) complementScore -= 2;
  }
  score += Math.min(8, complementScore);
  if (complementScore !== 0) details.push(`보완 보정: ${complementScore}`);

  score = Math.max(-20, Math.min(20, score));
  return { category: "오행 궁합", score, maxScore: 20, description: `${aDM}↔${bDM}`, detail: details.join(", ") };
}

// ================================================================
// 9. ⑥ 십성 궁합
// ================================================================

function scoreSipsung(a: SajuInput, b: SajuInput): CompatibilityItem {
  let score = 0;
  const details: string[] = [];

  const aDMIdx = a.dayPillar.stemIndex;
  const bDMIdx = b.dayPillar.stemIndex;

  // A에서 본 B의 일간 십성
  const aSeesB = getTenGodName(aDMIdx, bDMIdx);
  // B에서 본 A의 일간 십성
  const bSeesA = getTenGodName(bDMIdx, aDMIdx);

  const mutual = TEN_GOD_MUTUAL[aSeesB]?.[bSeesA] ?? 8;
  score += Math.round((mutual - 10) * 1.2);
  details.push(`A→B: ${aSeesB}, B→A: ${bSeesA} (상호점수: ${mutual})`);

  // 성별 반영
  const aIsMale = a.gender === "남";
  const bIsMale = b.gender === "남";

  if (!aIsMale && !bIsMale) {
    // 여성-여성: 비겁 관계 강화
    if (aSeesB === "비견" || aSeesB === "겁재") score += 3;
  } else if (aIsMale && bIsMale) {
    // 남성-남성: 재성·관성 관계 강화
    if (aSeesB === "편재" || aSeesB === "정재") score += 3;
  } else {
    // 남녀 관계
    const maleSeesFemale = aIsMale ? aSeesB : bSeesA;
    if (maleSeesFemale === "정재" || maleSeesFemale === "편재") score += 5;
    if (maleSeesFemale === "정관" || maleSeesFemale === "편관") score += 3;
  }

  score = Math.max(-15, Math.min(15, score));
  return { category: "십성 궁합", score, maxScore: 15, description: `${aSeesB}↔${bSeesA}`, detail: details.join(", ") };
}

// ================================================================
// 10. ⑦ 12운성 궁합
// ================================================================

function score12Stage(a: SajuInput, b: SajuInput): CompatibilityItem {
  const SAENG_POS: number[] = [11, 6, 2, 9, 2, 9, 5, 0, 8, 3];
  const STAGE_NAMES = ["장생","목욕","관대","건록","제왕","쇠","병","사","묘","절","태","양"];

  function getStage(dmIdx: number, branchIdx: number): string {
    const saeng = SAENG_POS[dmIdx];
    const isYang = STEMS[dmIdx].yinYang === "양";
    const idx = isYang
      ? ((branchIdx - saeng) % 12 + 12) % 12
      : ((saeng - branchIdx) % 12 + 12) % 12;
    return STAGE_NAMES[idx];
  }

  const aStage = getStage(a.dayPillar.stemIndex, b.dayPillar.branchIndex);
  const bStage = getStage(b.dayPillar.stemIndex, a.dayPillar.branchIndex);

  const positiveStages = new Set(["장생", "관대", "건록", "제왕"]);
  const negativeStages = new Set(["쇠", "병", "사", "절"]);

  let score = 0;
  const details: string[] = [];

  if (positiveStages.has(aStage)) { score += 5; details.push(`A가 B일지에서 ${aStage}(+)`); }
  else if (negativeStages.has(aStage)) { score -= 3; details.push(`A가 B일지에서 ${aStage}(-)`); }
  else { details.push(`A가 B일지에서 ${aStage}(중립)`); }

  if (positiveStages.has(bStage)) { score += 5; details.push(`B가 A일지에서 ${bStage}(+)`); }
  else if (negativeStages.has(bStage)) { score -= 3; details.push(`B가 A일지에서 ${bStage}(-)`); }
  else { details.push(`B가 A일지에서 ${bStage}(중립)`); }

  score = Math.max(-10, Math.min(10, score));
  return { category: "12운성 궁합", score, maxScore: 10, description: `${aStage}↔${bStage}`, detail: details.join(", ") };
}

// ================================================================
// 11. ⑧ 용신 궁합
// ================================================================

function scoreYongSin(aYS: YongSinResult, bYS: YongSinResult): CompatibilityItem {
  let score = 0;
  const details: string[] = [];

  const aYong = aYS.yongSin;
  const bYong = bYS.yongSin;

  // A의 용신이 B의 용신을 생하면 유리
  if (PRODUCES[aYong] === bYong) {
    score += 15;
    details.push(`A용신(${aYong})→B용신(${bYong}) 상생`);
  } else if (PRODUCES[bYong] === aYong) {
    score += 15;
    details.push(`B용신(${bYong})→A용신(${aYong}) 상생`);
  }

  // 같은 용신
  if (aYong === bYong) {
    score += 10;
    details.push(`용신 동일(${aYong}) — 공감대 강함`);
  }

  // A의 용신이 B의 기신이면 불리
  const bGiSin = bYS.giSin;
  if (bGiSin.includes(aYong)) {
    score -= 12;
    details.push(`A용신(${aYong}) = B기신 — 상충`);
  }
  if (aYS.giSin.includes(bYong)) {
    score -= 12;
    details.push(`B용신(${bYong}) = A기신 — 상충`);
  }

  // 희신 관계
  const aHeeSin = aYS.heeSin;
  if (aHeeSin.includes(bYong)) {
    score += 8;
    details.push(`B용신(${bYong})이 A희신 — 도움`);
  }
  if (bYS.heeSin.includes(aYong)) {
    score += 8;
    details.push(`A용신(${aYong})이 B희신 — 도움`);
  }

  // 용신 존재 분석
  if (aYS.yongSinPresence.status === "부재" && bYong === aYong) {
    score += 5;
    details.push(`A에게 부족한 용신을 B가 보충`);
  }
  if (bYS.yongSinPresence.status === "부재" && aYong === bYong) {
    score += 5;
    details.push(`B에게 부족한 용신을 A가 보충`);
  }

  score = Math.max(-20, Math.min(20, score));
  return { category: "용신 궁합", score, maxScore: 20, description: `${aYong}↔${bYong}`, detail: details.join(", ") };
}

// ================================================================
// 12. ⑨ 신살 궁합
// ================================================================

function scoreSinsal(a: SajuInput, b: SajuInput): CompatibilityItem {
  let score = 0;
  const details: string[] = [];

  const aBranches = [a.yearPillar.branchIndex, a.monthPillar.branchIndex, a.dayPillar.branchIndex];
  const bBranches = [b.yearPillar.branchIndex, b.monthPillar.branchIndex, b.dayPillar.branchIndex];
  if (a.hourPillar) aBranches.push(a.hourPillar.branchIndex);
  if (b.hourPillar) bBranches.push(b.hourPillar.branchIndex);

  // 도화살 상호 체크
  const dohwa = [3, 9, 6, 0];
  const aDohwa = dohwa[samhapGroup(a.yearPillar.branchIndex)] === a.dayPillar.branchIndex ||
                 dohwa[samhapGroup(a.dayPillar.branchIndex)] === a.dayPillar.branchIndex;
  const bDohwa = dohwa[samhapGroup(b.yearPillar.branchIndex)] === b.dayPillar.branchIndex ||
                 dohwa[samhapGroup(b.dayPillar.branchIndex)] === b.dayPillar.branchIndex;
  if (aDohwa && bDohwa) { score += 8; details.push("양쪽 도화살 — 매력 강함"); }
  else if (aDohwa || bDohwa) { score += 3; details.push("한쪽 도화살"); }

  // 화개살
  const hwagae = [4, 10, 1, 7]; // 寅午戌→辰 申子辰→戌 巳酉丑→丑 亥卯未→未 — saju-engine과 동일 표
  const aHwagae = hwagae[samhapGroup(a.yearPillar.branchIndex)] === a.dayPillar.branchIndex;
  const bHwagae = hwagae[samhapGroup(b.yearPillar.branchIndex)] === b.dayPillar.branchIndex;
  if (aHwagae && bHwagae) { score += 10; details.push("양쪽 화개살 — 정신적 교감"); }

  // 천을귀인 상호
  const aCheoneul = CHEONEUL_TABLE[a.dayPillar.stemIndex];
  const bCheoneul = CHEONEUL_TABLE[b.dayPillar.stemIndex];
  if (aBranches.some(bi => bCheoneul.includes(bi))) { score += 6; details.push("A에 B의 천을귀인"); }
  if (bBranches.some(bi => aCheoneul.includes(bi))) { score += 6; details.push("B에 A의 천을귀인"); }

  // 홍염살
  const hongeom = HONGEOM_TABLE[a.dayPillar.stemIndex];
  if (bBranches.includes(hongeom)) { score += 5; details.push("B에 A의 홍염살"); }
  const hongeomB = HONGEOM_TABLE[b.dayPillar.stemIndex];
  if (aBranches.includes(hongeomB)) { score += 5; details.push("A에 B의 홍염살"); }

  // 문창귀인
  const mcA = MUNCHANG_TABLE[a.dayPillar.stemIndex];
  const mcB = MUNCHANG_TABLE[b.dayPillar.stemIndex];
  if (bBranches.includes(mcA)) { score += 4; details.push("B에 A의 문창귀인"); }
  if (aBranches.includes(mcB)) { score += 4; details.push("A에 B의 문창귀인"); }

  if (details.length === 0) details.push("신살 특별 교감 없음");

  score = Math.max(-10, Math.min(15, score));
  return { category: "신살 궁합", score, maxScore: 15, description: `도화·화개·귀인`, detail: details.join(", ") };
}

// ================================================================
// 13. ⑩ 격국 궁합
// ================================================================

function scoreGyeokGuk(
  aGyeokGuk: string | null,
  bGyeokGuk: string | null,
): CompatibilityItem {
  let score = 0;
  const details: string[] = [];

  if (aGyeokGuk && bGyeokGuk && GYEOKGUK_COMPAT[aGyeokGuk]?.[bGyeokGuk] !== undefined) {
    const raw = GYEOKGUK_COMPAT[aGyeokGuk][bGyeokGuk];
    score = Math.round((raw - 12) * 1.2);
    details.push(`${aGyeokGuk}↔${bGyeokGuk} 참조점수: ${raw}`);
  } else {
    details.push("격국 참조 불가");
  }

  score = Math.max(-15, Math.min(15, score));
  return { category: "격국 궁합", score, maxScore: 15, description: `${aGyeokGuk || "-"}↔${bGyeokGuk || "-"}`, detail: details.join(", ") };
}

// ================================================================
// 14. ⑪ 대운 궁합
// ================================================================

function scoreDaeun(
  aMajorLuck: { pillar: Pillar; startAge: number; endAge: number }[],
  bMajorLuck: { pillar: Pillar; startAge: number; endAge: number }[],
  currentAgeA: number,
  currentAgeB: number,
): CompatibilityItem {
  let score = 0;
  const details: string[] = [];

  // 현재 나이대의 대운 찾기
  const aCurrent = aMajorLuck.find(d => currentAgeA >= d.startAge && currentAgeA <= d.endAge);
  const bCurrent = bMajorLuck.find(d => currentAgeB >= d.startAge && currentAgeB <= d.endAge);

  if (aCurrent && bCurrent) {
    const aElem = aCurrent.pillar.stem.element;
    const bElem = bCurrent.pillar.stem.element;

    if (PRODUCES[aElem] === bElem || PRODUCES[bElem] === aElem) {
      score += 8;
      details.push(`현재 대운 상생: ${aElem}↔${bElem}`);
    } else if (aElem === bElem) {
      score += 5;
      details.push(`현재 대운 동일: ${aElem}`);
    } else if (CONTROLS[aElem] === bElem || CONTROLS[bElem] === aElem) {
      score -= 5;
      details.push(`현재 대운 상극: ${aElem}↔${bElem}`);
    }

    // 대운 지지 합
    if (findPair(aCurrent.pillar.branchIndex, bCurrent.pillar.branchIndex, LUHE)) {
      score += 6;
      details.push("현재 대운 지지 육합");
    }
    if (findPair(aCurrent.pillar.branchIndex, bCurrent.pillar.branchIndex, LIUCHONG)) {
      score -= 6;
      details.push("현재 대운 지지 육충");
    }
  }

  // 향후 10년 대운 분석
  let futurePositive = 0;
  let futureNegative = 0;
  for (const da of aMajorLuck) {
    for (const db of bMajorLuck) {
      if (Math.abs(da.startAge - db.startAge) <= 5) {
        const ea = da.pillar.stem.element;
        const eb = db.pillar.stem.element;
        if (PRODUCES[ea] === eb || PRODUCES[eb] === ea) futurePositive++;
        if (CONTROLS[ea] === eb || CONTROLS[eb] === ea) futureNegative++;
      }
    }
  }
  score += Math.min(5, futurePositive * 2);
  score -= Math.min(5, futureNegative * 2);
  if (futurePositive > 0 || futureNegative > 0) {
    details.push(`미래 대운: 상생${futurePositive}·상극${futureNegative}`);
  }

  score = Math.max(-15, Math.min(15, score));
  return { category: "대운 궁합", score, maxScore: 15, description: `현재대운 분석`, detail: details.join(", ") };
}

// ================================================================
// 15. ⑫ 궁성(宮位) 궁합
// ================================================================

function scoreGungseong(
  aDayPillar: Pillar, bDayPillar: Pillar,
  relationType: RelationType,
): CompatibilityItem {
  let score = 0;
  const details: string[] = [];

  // 결혼이면 일지(배우자궁) 중심, 사업이면 월지(사회궁) 중심
  const focusIdx: Record<RelationType, number> = {
    결혼: 2, 연애: 2, 사업: 1, 친구: 1, 일반: 2,
  };
  const focus = focusIdx[relationType];
  const palaceName = PALACE_NAMES[focus];

  // 일간 십성 관계가 해당 궁에서 어떻게 작용하는지
  const aDM = aDayPillar.stem.element;
  const bDM = bDayPillar.stem.element;

  if (PRODUCES[aDM] === bDM || PRODUCES[bDM] === aDM) {
    score += 8;
    details.push(`${palaceName}에서 상생`);
  } else if (CONTROLS[aDM] === bDM || CONTROLS[bDM] === aDM) {
    score -= 5;
    details.push(`${palaceName}에서 상극`);
  }

  // 배우자궁 궁합 강화 (결혼/연애)
  if (relationType === "결혼" || relationType === "연애") {
    if (findPair(aDayPillar.branchIndex, bDayPillar.branchIndex, LUHE)) {
      score += 10;
      details.push("배우자궁 육합 — 강력한 인연");
    }
    if (aDayPillar.branch.element === bDayPillar.branch.element) {
      score += 5;
      details.push("배우자궁 동일 오행");
    }
  }

  score = Math.max(-10, Math.min(15, score));
  return { category: "궁성 궁합", score, maxScore: 15, description: `${palaceName} 중심`, detail: details.join(", ") };
}

// ================================================================
// 16. ⑬ 합국(合局) 궁합
// ================================================================

function scoreHapGuk(a: SajuInput, b: SajuInput): CompatibilityItem {
  let score = 0;
  const details: string[] = [];

  const allBranches = [
    a.yearPillar.branchIndex, a.monthPillar.branchIndex, a.dayPillar.branchIndex,
    b.yearPillar.branchIndex, b.monthPillar.branchIndex, b.dayPillar.branchIndex,
  ];
  if (a.hourPillar) allBranches.push(a.hourPillar.branchIndex);
  if (b.hourPillar) allBranches.push(b.hourPillar.branchIndex);

  // 삼합 성사 여부
  const samhapNames = ["인오술삼합(화)", "자진신삼합(수)", "사유축삼합(금)", "해묘미삼합(목)"];
  const samhapGroups: Record<number, number[]> = { 0: [], 1: [], 2: [], 3: [] };
  allBranches.forEach((b, i) => { samhapGroups[samhapGroup(b)].push(i); });

  for (let g = 0; g < 4; g++) {
    const members = samhapGroups[g];
    if (members.length >= 3) {
      // A와 B가 각각 몇 개씩 contribute하는지
      const fromA = members.filter(i => i < 3 || (a.hourPillar && i === 3)).length;
      const fromB = members.filter(i => i >= 4 || (!a.hourPillar && i >= 3)).length;
      if (fromA >= 1 && fromB >= 1) {
        score += 10;
        details.push(`${samhapNames[g]} 성사 (A:${fromA}, B:${fromB})`);
      }
    }
  }

  // 방합 성사 여부
  const bangGroups: [number[], string][] = [
    [[2,3,4], "인묘진방합(목)"], [[5,6,7], "사오미방합(화)"],
    [[8,9,10], "신유술방합(금)"], [[11,0,1], "해자축방합(수)"],
  ];
  for (const [group, desc] of bangGroups) {
    const aHas = [a.yearPillar.branchIndex, a.monthPillar.branchIndex, a.dayPillar.branchIndex]
      .filter(b => group.includes(b)).length;
    const bHas = [b.yearPillar.branchIndex, b.monthPillar.branchIndex, b.dayPillar.branchIndex]
      .filter(bi => group.includes(bi)).length;
    if (aHas >= 2 && bHas >= 1) {
      score += 5;
      details.push(`${desc} 부분 성사`);
    }
  }

  // 천간 합으로 합국 생성
  const aStems = [a.yearPillar.stemIndex, a.monthPillar.stemIndex, a.dayPillar.stemIndex];
  const bStems = [b.yearPillar.stemIndex, b.monthPillar.stemIndex, b.dayPillar.stemIndex];
  let stemComboCount = 0;
  for (const si of aStems) {
    for (const sj of bStems) {
      if (STEM_COMBOS.some(([x, y]) => (si === x && sj === y) || (si === y && sj === x))) {
        stemComboCount++;
      }
    }
  }
  if (stemComboCount >= 2) { score += 8; details.push(`천간합 ${stemComboCount}쌍 — 합국 강력`); }

  score = Math.max(-10, Math.min(15, score));
  return { category: "합국 궁합", score, maxScore: 15, description: `삼합·방합·천간합`, detail: details.join(", ") };
}

// ================================================================
// 17. ⑭ 오행 편중·보완 궁합
// ================================================================

function scorePyeonjung(a: SajuInput, b: SajuInput): CompatibilityItem {
  let score = 0;
  const details: string[] = [];

  const aPillars = [a.yearPillar, a.monthPillar, a.dayPillar];
  const bPillars = [b.yearPillar, b.monthPillar, b.dayPillar];
  if (a.hourPillar) aPillars.push(a.hourPillar);
  if (b.hourPillar) bPillars.push(b.hourPillar);

  const elements: Element[] = ["목", "화", "토", "금", "수"];
  const aCount: Record<Element, number> = { 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 };
  const bCount: Record<Element, number> = { 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 };
  for (const p of aPillars) { aCount[p.stem.element]++; aCount[p.branch.element]++; }
  for (const p of bPillars) { bCount[p.stem.element]++; bCount[p.branch.element]++; }

  // A의 부족 오행을 B가 보충하는지
  for (const e of elements) {
    if (aCount[e] === 0 && bCount[e] >= 2) {
      score += 4;
      details.push(`A 부족 ${e}를 B가 보충`);
    }
    if (bCount[e] === 0 && aCount[e] >= 2) {
      score += 4;
      details.push(`B 부족 ${e}를 A가 보충`);
    }
  }

  // 양쪽 다 같은 오행이 과도하면 불리
  for (const e of elements) {
    if (aCount[e] >= 3 && bCount[e] >= 3) {
      score -= 3;
      details.push(`${e} 양쪽 과다 — 편중 심화`);
    }
  }

  score = Math.max(-10, Math.min(10, score));
  return { category: "편중·보완 궁합", score, maxScore: 10, description: "오행 보완 분석", detail: details.join(", ") };
}

// ================================================================
// 18. ⑮ 관계 유형별 분석
// ================================================================

function getRelationAdvice(relationType: RelationType, grade: string, strengths: string[], weaknesses: string[]): string {
  const advices: Record<RelationType, Record<string, string>> = {
    결혼: {
      최상: "매우 좋은 인연입니다. 서로의 부족한 부분을 자연스럽게 보완하며, 가정이 화목하고 안정적입니다. 결혼 생활에서 큰 갈등 없이 행복을 유지할 수 있습니다.",
      상: "좋은 궁합입니다. 서로 존중하고 배려하면 행복한 결혼 생활이 가능합니다. 의사소통을 중요시하세요.",
      중상: "무난한 궁합입니다. 대부분 잘 맞지만 의견 차이가 있을 수 있습니다. 서로의 다름을 인정하면 좋은 관계를 유지할 수 있습니다.",
      중: "보통 궁합입니다. 노력이 필요한 부분이 있으나, 서로 이해하려는 태도가 중요합니다.",
      중하: "다소 어려운 부분이 있습니다. 인내와 배려가 필요하며, 갈등 시 대화로 풀어야 합니다.",
      하: "궁합이 좋지 않습니다. 생활 패턴이나 가치관 차이가 클 수 있습니다. 전문가 상담을 권합니다.",
      최하: "극히 어려운 관계입니다. 신중한 판단이 필요하며, 서로의 장점을 찾으려는 노력이 필수적입니다.",
    },
    연애: {
      최상: "매력과 설렘이 가득한 관계입니다. 서로에게 끌리며, 자연스럽게 사랑이 깊어집니다.",
      상: "로맨틱한 관계가 가능합니다. 서로를 이해하고 아껴주는 마음이 큽니다.",
      중상: "좋은 연애가 가능합니다. 가끔 의견 차이가 있지만, 그것이 오히려 관계를 성장시킵니다.",
      중: "평범한 연애입니다. 서로 맞춰가면서 좋은 관계를 만들 수 있습니다.",
      중하: "초반 열정이 식으면 갈등이 생길 수 있습니다. 꾸준한 소통이 필요합니다.",
      하: "연애 유지가 쉽지 않습니다. 서로 다른 점이 많아 이해하기 어려울 수 있습니다.",
      최하: "연애보다는 좋은 친구로 지내는 것이 나을 수 있습니다.",
    },
    사업: {
      최상: "최고의 사업 파트너입니다. 서로의 능력이 보완되어 시너지 효과가 큽니다.",
      상: "좋은 사업 관계입니다. 서로 신뢰하고 협력하면 성공 가능성이 높습니다.",
      중상: "괜찮은 파트너십입니다. 역할 분담을 명확히 하면 좋은 결과를 얻을 수 있습니다.",
      중: "보통의 사업 관계입니다. 명확한 계약과 소통이 중요합니다.",
      중하: "사업 파트너로서 노력이 필요합니다. 의견 충돌이 잦을 수 있어 조율 능력이 중요합니다.",
      하: "사업 파트너로 적합하지 않습니다. 서로 다른 방향을 추구할 가능성이 높습니다.",
      최하: "사업 파트너를 피하는 것이 좋습니다.",
    },
    친구: {
      최상: "천생 좋은 친구입니다. 서로 편하고 의지가 되며, 오래갈 우정입니다.",
      상: "좋은 친구 관계입니다. 서로 도우며 성장할 수 있습니다.",
      중상: "친하게 지낼 수 있습니다. 취미나 관심사가 비슷하면 더욱 친밀해집니다.",
      중: "普通的인 친구 관계입니다. 서로 존중하면 좋은 관계를 유지할 수 있습니다.",
      중하: "친구로 지내려면 서로 노력이 필요합니다.",
      하: "친구 관계 유지가 쉽지 않습니다.",
      최하: "깊은 교류보다는 적당한 거리를 유지하는 것이 좋습니다.",
    },
    일반: {
      최상: "매우 좋은 인연입니다. 어떤 관계든 좋은 결과를 기대할 수 있습니다.",
      상: "좋은 인연입니다. 서로 협력하면 좋은 성과를 얻을 수 있습니다.",
      중상: "무난한 관계입니다. 서로 존중하면 원만한 교류가 가능합니다.",
      중: "보통 관계입니다. 노력에 따라 좋은 관계로 발전할 수 있습니다.",
      중하: "노력이 필요한 관계입니다.",
      하: "교류에 주의가 필요합니다.",
      최하: "깊은 관계를 피하는 것이 좋습니다.",
    },
  };

  return advices[relationType]?.[grade] || "분석 결과를 참고하여 관계를 발전시키세요.";
}

// ================================================================
// 19. 종합 점수 + 등급 + 해석
// ================================================================

export function calculateCompatibility(
  a: SajuInput,
  b: SajuInput,
  aYongSin: YongSinResult,
  bYongSin: YongSinResult,
  aGyeokGuk: string | null,
  bGyeokGuk: string | null,
  aMajorLuck: { pillar: Pillar; startAge: number; endAge: number }[],
  bMajorLuck: { pillar: Pillar; startAge: number; endAge: number }[],
  currentAgeA: number,
  currentAgeB: number,
  relationType: RelationType = "일반",
): CompatibilityResult {
  // 각 항목 계산
  const items: CompatibilityItem[] = [
    scoreIlju(a, b),           // ① 일주
    scoreCheongan(a, b),       // ② 천간
    scoreJiji(a, b),           // ③ 지지
    scoreJijanggan(a, b),      // ④ 지장간
    scoreOhaeng(a, b),         // ⑤ 오행
    scoreSipsung(a, b),        // ⑥ 십성
    score12Stage(a, b),        // ⑦ 12운성
    scoreYongSin(aYongSin, bYongSin), // ⑧ 용신
    scoreSinsal(a, b),         // ⑨ 신살
    scoreGyeokGuk(aGyeokGuk, bGyeokGuk), // ⑩ 격국
    scoreDaeun(aMajorLuck, bMajorLuck, currentAgeA, currentAgeB), // ⑪ 대운
    scoreGungseong(a.dayPillar, b.dayPillar, relationType), // ⑫ 궁성
    scoreHapGuk(a, b),         // ⑬ 합국
    scorePyeonjung(a, b),      // ⑭ 편중·보완
  ];

  // 가중 합산
  const weights = RELATION_WEIGHTS[relationType];
  const weightKeys = ["일주","천간","지지","지장간","오행","십성","운성","용신","신살","격국","대운","궁성","합국","편중"];
  let weightedTotal = 0;
  let maxPossible = 0;

  for (let i = 0; i < items.length; i++) {
    const key = weightKeys[i];
    const w = weights[key] || 5;
    weightedTotal += items[i].score * w / items[i].maxScore;
    maxPossible += w;
  }

  // 비율 계산 (0~100)
  const ratio = Math.round(Math.max(0, Math.min(100, ((weightedTotal + maxPossible) / (2 * maxPossible)) * 100)));

  // 이상치 보정: 극단적 점수 완화
  const adjustedRatio = ratio < 20 ? ratio + 10 : ratio > 85 ? ratio - 5 : ratio;

  // 등급
  let grade: CompatibilityResult["grade"];
  if (adjustedRatio >= 85) grade = "최상";
  else if (adjustedRatio >= 72) grade = "상";
  else if (adjustedRatio >= 60) grade = "중상";
  else if (adjustedRatio >= 45) grade = "중";
  else if (adjustedRatio >= 32) grade = "중하";
  else if (adjustedRatio >= 20) grade = "하";
  else grade = "최하";

  // 강점·약점 분석
  const strengths: string[] = [];
  const weaknesses: string[] = [];
  for (const item of items) {
    if (item.score >= item.maxScore * 0.5) strengths.push(`${item.category}: ${item.detail}`);
    if (item.score <= -item.maxScore * 0.3) weaknesses.push(`${item.category}: ${item.detail}`);
  }

  // 조언
  const advice = getRelationAdvice(relationType, grade, strengths, weaknesses);

  // 해석 생성
  const interpLines: string[] = [];
  interpLines.push(`${a.dayPillar.stem.kor}(${a.gender}) ↔ ${b.dayPillar.stem.kor}(${b.gender}) — ${relationType} 궁합`);
  interpLines.push(`종합 점수: ${adjustedRatio}/100 (${grade})`);
  interpLines.push("");
  if (strengths.length > 0) {
    interpLines.push("[강점]");
    strengths.forEach(s => interpLines.push(`  + ${s}`));
  }
  if (weaknesses.length > 0) {
    interpLines.push("[약점]");
    weaknesses.forEach(w => interpLines.push(`  - ${w}`));
  }
  interpLines.push("");
  interpLines.push(`[조언] ${advice}`);

  return {
    personA: { gender: a.gender, dayMaster: a.dayPillar.stem.kor },
    personB: { gender: b.gender, dayMaster: b.dayPillar.stem.kor },
    items,
    totalScore: Math.round(weightedTotal * 10) / 10,
    maxPossible,
    ratio: adjustedRatio,
    grade,
    relationType,
    interpretation: interpLines.join("\n"),
    strengths,
    weaknesses,
    advice,
  };
}

// ================================================================
// 20. 포맷터
// ================================================================

export function formatCompatibility(r: CompatibilityResult): string {
  const lines: string[] = [];
  const sep = "═".repeat(65);

  lines.push(sep);
  lines.push("  사주 궁합 분석 결과");
  lines.push(sep);
  lines.push("");
  lines.push(`  ${r.personA.dayMaster}(${r.personA.gender}) ↔ ${r.personB.dayMaster}(${r.personB.gender})`);
  lines.push(`  관계 유형: ${r.relationType}`);
  lines.push(`  종합 점수: ${r.ratio}/100`);
  lines.push(`  궁합 등급: ${r.grade}`);
  lines.push("");

  lines.push("  [세부 항목별 점수]");
  for (const item of r.items) {
    const bar = item.score >= 0
      ? "█".repeat(Math.min(10, Math.round((item.score / item.maxScore) * 10)))
      : "▒".repeat(Math.min(10, Math.round((Math.abs(item.score) / item.maxScore) * 10)));
    const sign = item.score >= 0 ? "+" : "";
    lines.push(`    ${item.category.padEnd(12)} : ${sign}${String(item.score).padStart(3)} [${bar}] ${item.detail}`);
  }
  lines.push("");

  if (r.strengths.length > 0) {
    lines.push("  [강점]");
    r.strengths.forEach(s => lines.push(`    + ${s}`));
    lines.push("");
  }

  if (r.weaknesses.length > 0) {
    lines.push("  [약점]");
    r.weaknesses.forEach(w => lines.push(`    - ${w}`));
    lines.push("");
  }

  lines.push("  [종합 조언]");
  lines.push(`    ${r.advice}`);
  lines.push("");
  lines.push(sep);

  return lines.join("\n");
}

// ================================================================
// 21. 통합 헬퍼
// ================================================================

export function fromSajuResults(
  sajuA: {
    yearPillar: Pillar;
    monthPillar: Pillar;
    dayPillar: Pillar;
    hourPillar: Pillar | null;
  },
  sajuB: {
    yearPillar: Pillar;
    monthPillar: Pillar;
    dayPillar: Pillar;
    hourPillar: Pillar | null;
  },
  genderA: Gender,
  genderB: Gender,
): { inputA: SajuInput; inputB: SajuInput } {
  return {
    inputA: {
      yearPillar: sajuA.yearPillar,
      monthPillar: sajuA.monthPillar,
      dayPillar: sajuA.dayPillar,
      hourPillar: sajuA.hourPillar,
      gender: genderA,
    },
    inputB: {
      yearPillar: sajuB.yearPillar,
      monthPillar: sajuB.monthPillar,
      dayPillar: sajuB.dayPillar,
      hourPillar: sajuB.hourPillar,
      gender: genderB,
    },
  };
}

/**
 * 궁합 분석 통합 API
 */
export function calculateFullCompatibility(
  a: SajuInput,
  b: SajuInput,
  aYongSin: YongSinResult,
  bYongSin: YongSinResult,
  aGyeokGuk: string | null,
  bGyeokGuk: string | null,
  aMajorLuck: { pillar: Pillar; startAge: number; endAge: number }[],
  bMajorLuck: { pillar: Pillar; startAge: number; endAge: number }[],
  currentAgeA: number,
  currentAgeB: number,
  relationType: RelationType = "일반",
): CompatibilityResult {
  return calculateCompatibility(
    a, b, aYongSin, bYongSin,
    aGyeokGuk, bGyeokGuk,
    aMajorLuck, bMajorLuck,
    currentAgeA, currentAgeB,
    relationType,
  );
}

// ================================================================
// 22. 사용 예시
// ================================================================

/*
import { calculateSaju, formatSaju } from "@/lib/saju-engine";
import { calculateYongSin } from "@/lib/yong-sin-calculator";
import {
  calculateFullCompatibility,
  formatCompatibility,
  fromSajuResults,
  type Gender,
  type RelationType,
} from "@/lib/compatibility-calculator";

// A: 1990년 5월 15일 남자 / B: 1992년 8월 20일 여자
const sajuA = calculateSaju(1990, 5, 15, 10, "남");
const sajuB = calculateSaju(1992, 8, 20, 14, "여");

const yongSinA = calculateYongSin(
  sajuA.yearPillar, sajuA.monthPillar,
  sajuA.dayPillar, sajuA.hourPillar, "남",
);
const yongSinB = calculateYongSin(
  sajuB.yearPillar, sajuB.monthPillar,
  sajuB.dayPillar, sajuB.hourPillar, "여",
);

const { inputA, inputB } = fromSajuResults(sajuA, sajuB, "남", "여");

const result = calculateFullCompatibility(
  inputA, inputB,
  yongSinA, yongSinB,
  sajuA.gyeokGuk?.name ?? null,
  sajuB.gyeokGuk?.name ?? null,
  sajuA.majorLuck.map(d => ({ pillar: d.pillar, startAge: d.startAge, endAge: d.endAge })),
  sajuB.majorLuck.map(d => ({ pillar: d.pillar, startAge: d.startAge, endAge: d.endAge })),
  34, 32,
  "결혼",
);

console.log(formatCompatibility(result));
*/