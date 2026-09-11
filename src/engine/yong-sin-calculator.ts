/**
 * yong-sin-calculator.ts
 * 용신 선정 + 강약 판정 엔진 (v2 — 전면 개선판)
 * Next.js 14+ App Router / Pages Router 호환
 *
 * 포함 기능:
 *  ① 일간 강약 종합 판정 (득령·득지·득세·득기·생조·통근)
 *  ② 오행 강약 분석 (계절 가중치 + 빈도 + 생조)
 *  ③ 용신 선정 5법 + 종격 보정
 *     - 조후용신 (調候用神) — 10간별 상세 조후표
 *     - 억부용신 (抑扶用神)
 *     - 통관용신 (通關用神)
 *     - 병약용신 (病藥用神)
 *     - 격국용神 (格局用神)
 *  ④ 종격 판정 (從財·從官·從兒·從旺)
 *  ⑤ 용신 통근·존재 분석
 *  ⑥ 희신·기신·구신·한신 판정
 *  ⑦ 용신 종합 판단 + 신뢰도 점수
 *  ⑧ 대운별 용신 변화 분석
 *  ⑨ 용신 실용 가이드 (방향·색상·직업·숫자)
 *  ⑩ 해석 텍스트 생성
 */

// ================================================================
// 1. 타입 정의
// ================================================================

export type Element = "목" | "화" | "토" | "금" | "수";
export type YinYang = "양" | "음";
export type Gender = "남" | "여";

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

export interface StrengthEvidence {
  category: "득령" | "득지" | "득세" | "득기" | "통근" | "생조";
  score: number;
  description: string;
}

export interface DayMasterStrength {
  grade: "극강" | "강" | "중화" | "약" | "극약";
  totalScore: number;
  ratio: number;
  evidences: StrengthEvidence[];
  summary: string;
}

export interface ElementStrength {
  element: Element;
  count: number;
  seasonWeight: number;
  supportWeight: number;
  totalScore: number;
  status: "왕" | "상" | "휴" | "수" | "사";
}

export interface YongSinCandidate {
  element: Element;
  method: "조후" | "억부" | "통관" | "병약" | "격국" | "종격";
  score: number;
  reason: string;
}

export interface YongSinPresence {
  element: Element;
  positions: string[];
  stemCount: number;
  branchCount: number;
  hiddenCount: number;
  hasRoot: boolean;
  rootPositions: string[];
  strength: number;
  status: "강함" | "보통" | "약함" | "무근" | "부재";
}

export interface MajorLuckYongSin {
  order: number;
  startAge: number;
  endAge: number;
  pillar: Pillar;
  yongSin: Element;
  effect: "유리" | "보통" | "불리";
  description: string;
}

export interface YongSinGuide {
  element: Element;
  direction: string;
  colors: string[];
  numbers: string[];
  seasons: string[];
  careers: string[];
  healthOrgans: string[];
  advice: string;
}

export interface JongHyukResult {
  isJongHyuk: boolean;
  type: "종재" | "종관" | "종아" | "종왕" | null;
  targetElement: Element | null;
  description: string;
}

export interface YongSinResult {
  yongSin: Element;
  yongSinHan: string;
  method: string;
  reason: string;
  heeSin: Element[];
  giSin: Element[];
  guSin: Element[];
  hanSin: Element[];
  candidates: YongSinCandidate[];
  confidence: number;
  yongSinPresence: YongSinPresence;
  jongHyuk: JongHyukResult;
  majorLuckYongSin: MajorLuckYongSin[];
  guide: YongSinGuide;
  interpretation: string;
}

export interface SajuInput {
  yearPillar: Pillar;
  monthPillar: Pillar;
  dayPillar: Pillar;
  hourPillar: Pillar | null;
  gender: Gender;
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

const PRODUCES: Record<Element, Element> = { 목: "화", 화: "토", 토: "금", 금: "수", 수: "목" };
const CONTROLS: Record<Element, Element> = { 목: "토", 토: "수", 수: "화", 화: "금", 금: "목" };

const ELEMENT_HAN: Record<Element, string> = { 목: "木", 화: "火", 토: "土", 금: "金", 수: "水" };

const SEASON_WEIGHT: Record<Element, Record<Element, number>> = {
  목: { 목: 30, 화: 15, 토: 5,  금: 10, 수: 20 },
  화: { 목: 10, 화: 30, 토: 20, 금: 5,  수: 15 },
  토: { 목: 5,  화: 15, 토: 30, 금: 20, 수: 10 },
  금: { 목: 20, 화: 5,  토: 15, 금: 30, 수: 10 },
  수: { 목: 15, 화: 10, 토: 5,  금: 20, 수: 30 },
};

const JOHU_DETAIL: Record<number, Record<Element, Element>> = {
  0: { 목: "화", 화: "수", 토: "수", 금: "화", 수: "토" },
  1: { 목: "화", 화: "수", 토: "화", 금: "화", 수: "토" },
  2: { 목: "수", 화: "금", 토: "수", 금: "목", 수: "금" },
  3: { 목: "화", 화: "금", 토: "목", 금: "목", 수: "토" },
  4: { 목: "화", 화: "수", 토: "목", 금: "화", 수: "토" },
  5: { 목: "화", 화: "수", 토: "목", 금: "화", 수: "토" },
  6: { 목: "화", 화: "수", 토: "화", 금: "목", 수: "화" },
  7: { 목: "화", 화: "수", 토: "화", 금: "목", 수: "토" },
  8: { 목: "화", 화: "금", 토: "화", 금: "화", 수: "토" },
  9: { 목: "화", 화: "금", 토: "화", 금: "목", 수: "토" },
};

const GEONROK_POS: number[] = [2, 3, 5, 6, 5, 6, 8, 9, 11, 0];
const JEWANG_POS: number[] =  [3, 4, 6, 7, 6, 7, 9, 10, 0, 1];
const SAENG_POS: number[] =   [11, 6, 2, 9, 2, 9, 5, 0, 8, 3];

const ELEMENT_GUIDE: Record<Element, YongSinGuide> = {
  목: { element: "목", direction: "동쪽", colors: ["초록", "연두", "청색"], numbers: ["3", "8"], seasons: ["봄"], careers: ["교육", "출판", "목재", "식물", "환경", "의료(한의학)", "섬유"], healthOrgans: ["간", "담", "눈", "근육"], advice: "자연과 가까이 하고, 성장·발전의 기회를 추구하세요. 녹색 계열을 활용하세요." },
  화: { element: "화", direction: "남쪽", colors: ["빨강", "보라", "분홍", "주황"], numbers: ["2", "7"], seasons: ["여름"], careers: ["미디어", "예술", "요리", "에너지", "IT", "엔터테인먼트", "뷰티"], healthOrgans: ["심장", "소장", "혈액", "눈"], advice: "밝고 활발한 환경에서 능력을 발휘하세요. 따뜻한 색상을 활용하세요." },
  토: { element: "토", direction: "중앙", colors: ["노랑", "갈색", "베이지", "황토색"], numbers: ["5", "10"], seasons: ["환절기(6·7·12·1월)"], careers: ["부동산", "건설", "농업", "식품", "금융", "공무원", "관리직"], healthOrgans: ["위", "비장", "소화기", "피부"], advice: "안정적이고 신뢰할 수 있는 기반을 구축하세요. 흙·자연 소재를 활용하세요." },
  금: { element: "금", direction: "서쪽", colors: ["흰색", "금색", "은색", "밝은 회색"], numbers: ["4", "9"], seasons: ["가을"], careers: ["금융", "법률", "의료(외과)", "기계", "자동차", "귀금속", "IT하드웨어"], healthOrgans: ["폐", "대장", "피부", "뼈"], advice: "정리·정돈·결단이 필요한 시기입니다. 금속 액세서리를 활용하세요." },
  수: { element: "수", direction: "북쪽", colors: ["검정", "파랑", "남색", "진청색"], numbers: ["1", "6"], seasons: ["겨울"], careers: ["유통", "운송", "해운", "수산", "철학", "연구", "IT소프트웨어", "여행"], healthOrgans: ["신장", "방광", "귀", "뼈"], advice: "지혜와 유연함이 필요한 시기입니다. 물·어두운 색상을 활용하세요." },
};

// ================================================================
// 3. 내부 유틸
// ================================================================

function getDMElement(dmIdx: number): Element { return STEMS[dmIdx].element; }

function countElement(element: Element, pillars: Pillar[]): number {
  let count = 0;
  for (const p of pillars) {
    if (p.stem.element === element) count++;
    if (p.branch.element === element) count++;
  }
  return count;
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

function isTonggeun(dmIdx: number, branchIdx: number): boolean {
  const dmElem = STEMS[dmIdx].element;
  for (const hsIdx of BRANCHES[branchIdx].hiddenStems) {
    if (STEMS[hsIdx].element === dmElem) return true;
  }
  return false;
}

function hasStrongRoot(dmIdx: number, branchIdx: number): boolean {
  return (
    branchIdx === GEONROK_POS[dmIdx] ||
    branchIdx === JEWANG_POS[dmIdx] ||
    branchIdx === SAENG_POS[dmIdx] ||
    branchIdx === (SAENG_POS[dmIdx] + 2) % 12
  );
}

function findTonggeunPositions(element: Element, pillars: Pillar[], labels: string[]): { hasRoot: boolean; positions: string[] } {
  const positions: string[] = [];
  for (let i = 0; i < pillars.length; i++) {
    for (const hsIdx of BRANCHES[pillars[i].branchIndex].hiddenStems) {
      if (STEMS[hsIdx].element === element) { positions.push(labels[i]); break; }
    }
  }
  return { hasRoot: positions.length > 0, positions };
}

// ================================================================
// 4. 일간 강약 판정
// ================================================================

export function judgeDayMasterStrength(input: SajuInput): DayMasterStrength {
  const { yearPillar, monthPillar, dayPillar, hourPillar } = input;
  const dmIdx = dayPillar.stemIndex;
  const dmElem = getDMElement(dmIdx);
  const allPillars = [yearPillar, monthPillar, dayPillar];
  if (hourPillar) allPillars.push(hourPillar);

  const evidences: StrengthEvidence[] = [];
  let totalScore = 0;

  const monthBranchElem = monthPillar.branch.element;
  const monthSeasonWeight = SEASON_WEIGHT[monthBranchElem][dmElem];
  const producesDM = PRODUCES[monthBranchElem] === dmElem;
  const sameAsDM = monthBranchElem === dmElem;

  if (sameAsDM) {
    totalScore += 25;
    evidences.push({ category: "득령", score: 25, description: `월지(${monthPillar.branch.kor})가 일간과 같은 오행(${dmElem}) — 득령` });
  } else if (producesDM) {
    totalScore += 18;
    evidences.push({ category: "득령", score: 18, description: `월지(${monthPillar.branch.kor})가 일간을 생함 — 득령` });
  } else if (monthSeasonWeight >= 20) {
    totalScore += 8;
    evidences.push({ category: "득령", score: 8, description: `월지 계절이 일간에 유리한 편 — 부분 득령` });
  } else {
    totalScore -= 10;
    evidences.push({ category: "득령", score: -10, description: `월지가 일간을 생하지 않음 — 실령` });
  }

  let tonggeunCount = 0;
  let strongRootCount = 0;
  const branches = [yearPillar, monthPillar, dayPillar];
  if (hourPillar) branches.push(hourPillar);

  for (let i = 0; i < branches.length; i++) {
    if (i === 2) continue;
    if (isTonggeun(dmIdx, branches[i].branchIndex)) {
      tonggeunCount++;
      if (hasStrongRoot(dmIdx, branches[i].branchIndex)) strongRootCount++;
    }
  }

  if (strongRootCount >= 2) {
    totalScore += 20;
    evidences.push({ category: "득지", score: 20, description: `${strongRootCount}곳에 강한 뿌리 — 강한 득지` });
  } else if (tonggeunCount >= 2) {
    totalScore += 12;
    evidences.push({ category: "득지", score: 12, description: `${tonggeunCount}곳에 통근 — 득지` });
  } else if (tonggeunCount >= 1) {
    totalScore += 5;
    evidences.push({ category: "득지", score: 5, description: `${tonggeunCount}곳에 통근 — 약한 득지` });
  } else {
    totalScore -= 12;
    evidences.push({ category: "득지", score: -12, description: `통근 없음 — 실지(무근)` });
  }

  const sameElemCount = countElement(dmElem, allPillars);
  const producesMeElem = (Object.entries(PRODUCES).find(([, v]) => v === dmElem)?.[0]) as Element | undefined;
  const supportCount = producesMeElem ? countElement(producesMeElem, allPillars) : 0;
  const totalSupport = sameElemCount + supportCount;

  if (totalSupport >= 4) {
    totalScore += 18;
    evidences.push({ category: "득세", score: 18, description: `일간+인성 합계 ${totalSupport}개 — 강한 득세` });
  } else if (totalSupport >= 3) {
    totalScore += 10;
    evidences.push({ category: "득세", score: 10, description: `일간+인성 합계 ${totalSupport}개 — 득세` });
  } else if (totalSupport >= 2) {
    totalScore += 3;
    evidences.push({ category: "득세", score: 3, description: `일간+인성 합계 ${totalSupport}개 — 약한 득세` });
  } else {
    totalScore -= 8;
    evidences.push({ category: "득세", score: -8, description: `일간+인성 합계 ${totalSupport}개 — 실세` });
  }

  let hiddenSupport = 0;
  for (const p of allPillars) {
    const bonGiIdx = BRANCHES[p.branchIndex].hiddenStems[0];
    if (STEMS[bonGiIdx].element === dmElem) hiddenSupport++;
    if (producesMeElem && STEMS[bonGiIdx].element === producesMeElem) hiddenSupport += 0.5;
  }

  if (hiddenSupport >= 3) {
    totalScore += 10;
    evidences.push({ category: "득기", score: 10, description: `지장간 본기에 일간/인성 ${hiddenSupport}개 — 강한 득기` });
  } else if (hiddenSupport >= 1.5) {
    totalScore += 5;
    evidences.push({ category: "득기", score: 5, description: `지장간 본기에 일간/인성 ${hiddenSupport}개 — 득기` });
  } else {
    totalScore -= 3;
    evidences.push({ category: "득기", score: -3, description: `지장간 본기에 일간/인성 부족 — 실기` });
  }

  if (producesMeElem && hasElement(producesMeElem, allPillars)) {
    totalScore += 8;
    evidences.push({ category: "생조", score: 8, description: `인성(${producesMeElem}) 존재 — 생조 있음` });
  } else {
    totalScore -= 5;
    evidences.push({ category: "생조", score: -5, description: `인성 부재 — 생조 없음` });
  }

  if (isTonggeun(dmIdx, dayPillar.branchIndex)) {
    totalScore += 5;
    evidences.push({ category: "통근", score: 5, description: `일간이 일지(${dayPillar.branch.kor})에 통근 — 안정적` });
  }

  let grade: DayMasterStrength["grade"];
  let ratio: number;
  if (totalScore >= 50) { grade = "극강"; ratio = Math.min(95, 70 + (totalScore - 50) * 0.5); }
  else if (totalScore >= 25) { grade = "강"; ratio = 55 + (totalScore - 25) * 0.6; }
  else if (totalScore >= -5) { grade = "중화"; ratio = 45 + (totalScore + 5) * 1; }
  else if (totalScore >= -30) { grade = "약"; ratio = 25 + (totalScore + 30) * 0.8; }
  else { grade = "극약"; ratio = Math.max(5, 25 + (totalScore + 30) * 0.5); }
  ratio = Math.round(Math.max(5, Math.min(95, ratio)));

  return { grade, totalScore, ratio, evidences, summary: `일간 ${STEMS[dmIdx].kor}(${STEMS[dmIdx].han}) — ${grade} (종합점수: ${totalScore}, 강약비율: ${ratio}%)` };
}

// ================================================================
// 5. 오행 강약 분석
// ================================================================

export function analyzeElementStrength(input: SajuInput): ElementStrength[] {
  const { yearPillar, monthPillar, dayPillar, hourPillar } = input;
  const allPillars = [yearPillar, monthPillar, dayPillar];
  if (hourPillar) allPillars.push(hourPillar);

  const monthBranchElem = monthPillar.branch.element;
  const elements: Element[] = ["목", "화", "토", "금", "수"];

  return elements.map((elem) => {
    const count = countElement(elem, allPillars);
    const seasonWeight = SEASON_WEIGHT[monthBranchElem][elem];
    const producesMe = (Object.entries(PRODUCES).find(([, v]) => v === elem)?.[0]) as Element | undefined;
    const supportWeight = producesMe ? countElement(producesMe, allPillars) * 5 : 0;
    const totalScore = count * 10 + seasonWeight + supportWeight;

    let status: ElementStrength["status"];
    if (totalScore >= 45) status = "왕";
    else if (totalScore >= 30) status = "상";
    else if (totalScore >= 15) status = "휴";
    else if (totalScore >= 8) status = "수";
    else status = "사";

    return { element: elem, count, seasonWeight, supportWeight, totalScore, status };
  });
}

// ================================================================
// 6. 종격 판정
// ================================================================

function judgeJongHyuk(dmIdx: number, strength: DayMasterStrength, input: SajuInput, elemStrength: ElementStrength[]): JongHyukResult {
  if (strength.totalScore > -35) {
    return { isJongHyuk: false, type: null, targetElement: null, description: "" };
  }

  const dmElem = getDMElement(dmIdx);
  const allPillars = [input.yearPillar, input.monthPillar, input.dayPillar];
  if (input.hourPillar) allPillars.push(input.hourPillar);

  const sorted = [...elemStrength].filter(e => e.element !== dmElem).sort((a, b) => b.totalScore - a.totalScore);
  if (sorted.length === 0) return { isJongHyuk: false, type: null, targetElement: null, description: "" };

  const strongest = sorted[0];
  const secondStrongest = sorted[1];

  if (strongest.totalScore < 40 || (secondStrongest && strongest.totalScore - secondStrongest.totalScore < 20)) {
    return { isJongHyuk: false, type: null, targetElement: null, description: "" };
  }

  const controlsMe = (Object.entries(CONTROLS).find(([, v]) => v === dmElem)?.[0]) as Element | undefined;
  const iControl = CONTROLS[dmElem];

  let type: JongHyukResult["type"];
  let description: string;

  if (strongest.element === iControl) {
    type = "종재"; description = `재성(${strongest.element})이 압도적으로 강하여 재를 따르는 종재격`;
  } else if (strongest.element === controlsMe) {
    type = "종관"; description = `관성(${strongest.element})이 압도적으로 강하여 관을 따르는 종관격`;
  } else if (strongest.element === PRODUCES[dmElem]) {
    type = "종아"; description = `식상(${strongest.element})이 압도적으로 강하여 식상을 따르는 종아격`;
  } else if (strongest.element === dmElem) {
    type = "종왕"; description = `비겁(${strongest.element})이 압도적으로 강하여 세력을 따르는 종왕격`;
  } else {
    return { isJongHyuk: false, type: null, targetElement: null, description: "" };
  }

  return { isJongHyuk: true, type, targetElement: strongest.element, description };
}

// ================================================================
// 7. 용신 선정 5법
// ================================================================

function selectJohuYongSin(dmIdx: number, monthBranchIdx: number): YongSinCandidate | null {
  const johuElem = JOHU_DETAIL[dmIdx]?.[BRANCHES[monthBranchIdx].element];
  if (!johuElem) return null;
  return {
    element: johuElem, method: "조후", score: 20,
    reason: `월지(${BRANCHES[monthBranchIdx].kor})에서 ${STEMS[dmIdx].kor}(${STEMS[dmIdx].han})의 조후를 위해 ${johuElem}(${ELEMENT_HAN[johuElem]}) 필요`,
  };
}

// [수정] 억부용신 — 안전한 fallback 처리
function selectEokbuYongSin(dmIdx: number, strength: DayMasterStrength): YongSinCandidate {
  const dmElem = getDMElement(dmIdx);

  if (strength.grade === "강" || strength.grade === "극강") {
    const shikSang = PRODUCES[dmElem];
    const jaeSung = CONTROLS[dmElem];
    return {
      element: shikSang, method: "억부", score: 25,
      reason: `일간(${STEMS[dmIdx].kor})이 ${strength.grade} → 설기용 ${shikSang}(${ELEMENT_HAN[shikSang]}), 보조: 재성(${jaeSung})`,
    };
  } else {
    // [수정] Object.entries 대신 안전한 배열 탐색으로 변경
    const elements: Element[] = ["목", "화", "토", "금", "수"];
    const inSung = elements.find(e => PRODUCES[e] === dmElem);
    return {
      element: inSung || dmElem, method: "억부", score: 25,
      reason: `일간(${STEMS[dmIdx].kor})이 ${strength.grade} → 생조용 ${inSung || dmElem}(${ELEMENT_HAN[inSung || dmElem]}), 보조: 비겁(${dmElem})`,
    };
  }
}

function selectTonggwanYongSin(dmIdx: number, input: SajuInput): YongSinCandidate | null {
  const dmElem = getDMElement(dmIdx);
  const allPillars = [input.yearPillar, input.monthPillar, input.dayPillar];
  if (input.hourPillar) allPillars.push(input.hourPillar);

  const controlsMe = (Object.entries(CONTROLS).find(([, v]) => v === dmElem)?.[0]) as Element | undefined;
  if (!controlsMe) return null;

  const controlCount = countElement(controlsMe, allPillars);
  if (controlCount < 2) return null;

  const tonggwan = PRODUCES[controlsMe];
  return {
    element: tonggwan, method: "통관", score: 22,
    reason: `관성(${controlsMe})이 강하여 일간(${dmElem})과 충돌 → 통관: ${tonggwan}(${ELEMENT_HAN[tonggwan]})`,
  };
}

function selectByeongyakYongSin(dmIdx: number, input: SajuInput, elementStrength: ElementStrength[]): YongSinCandidate | null {
  const dmElem = getDMElement(dmIdx);
  const sorted = [...elementStrength].sort((a, b) => b.totalScore - a.totalScore);
  const strongest = sorted[0];
  if (strongest.element === dmElem) return null;
  if (strongest.totalScore < 40) return null;

  const medicine = CONTROLS[strongest.element];
  return {
    element: medicine, method: "병약", score: 18,
    reason: `${strongest.element}(${ELEMENT_HAN[strongest.element]}) 과다(병) → ${medicine}(${ELEMENT_HAN[medicine]})으로 제어(약)`,
  };
}

function selectGyeokgukYongSin(dmIdx: number, monthBranchIdx: number, strength: DayMasterStrength): YongSinCandidate | null {
  const bonGiIdx = BRANCHES[monthBranchIdx].hiddenStems[0];
  const dmElem = getDMElement(dmIdx);
  const bonGiElem = STEMS[bonGiIdx].element;

  const sameElem = dmElem === bonGiElem;
  const iProduce = PRODUCES[dmElem] === bonGiElem;
  const iControl = CONTROLS[dmElem] === bonGiElem;
  const controlsMe = CONTROLS[bonGiElem] === dmElem;
  const producesMe = PRODUCES[bonGiElem] === dmElem;

  const isStrong = strength.grade === "강" || strength.grade === "극강";
  let gyeokName: string;
  let yongElem: Element;
  let reason: string;

  if (sameElem) {
    gyeokName = isStrong ? "양인격" : "건록격";
    yongElem = isStrong ? PRODUCES[dmElem] : ((Object.entries(PRODUCES).find(([, v]) => v === dmElem)?.[0]) as Element || dmElem);
    reason = `월지 본기: ${gyeokName} → ${yongElem}(${ELEMENT_HAN[yongElem]})`;
  } else if (controlsMe) {
    gyeokName = "정관격";
    yongElem = isStrong ? PRODUCES[dmElem] : bonGiElem;
    reason = `월지 본기: ${gyeokName} → ${yongElem}(${ELEMENT_HAN[yongElem]})`;
  } else if (iControl) {
    gyeokName = "재격";
    yongElem = isStrong ? bonGiElem : ((Object.entries(PRODUCES).find(([, v]) => v === dmElem)?.[0]) as Element || dmElem);
    reason = `월지 본기: ${gyeokName} → ${yongElem}(${ELEMENT_HAN[yongElem]})`;
  } else if (iProduce) {
    gyeokName = "식상격";
    yongElem = bonGiElem;
    reason = `월지 본기: ${gyeokName} → ${yongElem}(${ELEMENT_HAN[yongElem]})`;
  } else if (producesMe) {
    gyeokName = "인격";
    yongElem = bonGiElem;
    reason = `월지 본기: ${gyeokName} → ${yongElem}(${ELEMENT_HAN[yongElem]})`;
  } else {
    return null;
  }

  return { element: yongElem, method: "격국", score: 15, reason };
}

// ================================================================
// 8. 용신 존재 분석
// ================================================================

function analyzeYongSinPresence(element: Element, input: SajuInput): YongSinPresence {
  const { yearPillar, monthPillar, dayPillar, hourPillar } = input;
  const allPillars = [yearPillar, monthPillar, dayPillar];
  const labels = ["년주", "월주", "일주"];
  if (hourPillar) { allPillars.push(hourPillar); labels.push("시주"); }

  const positions: string[] = [];
  let stemCount = 0, branchCount = 0, hiddenCount = 0;

  for (let i = 0; i < allPillars.length; i++) {
    const p = allPillars[i];
    if (p.stem.element === element) { stemCount++; positions.push(`${labels[i]} 천간`); }
    if (p.branch.element === element) { branchCount++; positions.push(`${labels[i]} 지지`); }
    for (const hsIdx of BRANCHES[p.branchIndex].hiddenStems) {
      if (STEMS[hsIdx].element === element) { hiddenCount++; positions.push(`${labels[i]} 지장간`); break; }
    }
  }

  const { hasRoot, positions: rootPositions } = findTonggeunPositions(element, allPillars, labels);

  let strength = 0;
  strength += stemCount * 25;
  strength += branchCount * 20;
  strength += hiddenCount * 8;
  if (hasRoot) strength += 15;
  strength = Math.min(100, strength);

  let status: YongSinPresence["status"];
  if (strength >= 60) status = "강함";
  else if (strength >= 35) status = "보통";
  else if (strength >= 15) status = "약함";
  else if (positions.length > 0) status = "무근";
  else status = "부재";

  return { element, positions, stemCount, branchCount, hiddenCount, hasRoot, rootPositions, strength, status };
}

// ================================================================
// 9. 희신·기신·구신·한신
// ================================================================

interface SinsClassification { heeSin: Element[]; giSin: Element[]; guSin: Element[]; hanSin: Element[]; }

function classifySins(dmIdx: number, yongSinElem: Element): SinsClassification {
  const dmElem = getDMElement(dmIdx);
  const elements: Element[] = ["목", "화", "토", "금", "수"];
  return {
    heeSin: elements.filter(e => PRODUCES[e] === yongSinElem),
    giSin: elements.filter(e => CONTROLS[e] === yongSinElem),
    guSin: elements.filter(e => PRODUCES[e] === dmElem),
    hanSin: elements.filter(e => PRODUCES[dmElem] === e),
  };
}

// ================================================================
// 10. 대운별 용신 변화
// ================================================================

// [수정] startAge 파라미터 추가 (하드코딩 제거)
function analyzeMajorLuckYongSin(dmIdx: number, yongSinElem: Element, input: SajuInput, majorLuckStartAge?: number): MajorLuckYongSin[] {
  const { yearPillar, monthPillar } = input;
  const gender = input.gender;
  const isYang = STEMS[yearPillar.stemIndex].yinYang === "양";
  const forward = (gender === "남" && isYang) || (gender === "여" && !isYang);

  const startAge = majorLuckStartAge ?? 5;
  let s = monthPillar.stemIndex;
  let b = monthPillar.branchIndex;

  const results: MajorLuckYongSin[] = [];

  for (let i = 0; i < 10; i++) {
    s = forward ? (s + 1) % 10 : (s + 9) % 10;
    b = forward ? (b + 1) % 12 : (b + 11) % 12;

    const pillar: Pillar = { stem: STEMS[s], branch: BRANCHES[b], stemIndex: s, branchIndex: b };
    const daeElem = STEMS[s].element;

    let effect: MajorLuckYongSin["effect"];
    let description: string;

    if (daeElem === yongSinElem) {
      effect = "유리";
      description = `대운 ${daeElem}(${ELEMENT_HAN[daeElem]}) = 용신과 일치 — 매우 유리`;
    } else if (PRODUCES[daeElem] === yongSinElem) {
      effect = "유리";
      description = `대운 ${daeElem}이 용신(${yongSinElem})을 생함 — 유리`;
    } else if (CONTROLS[daeElem] === yongSinElem) {
      effect = "불리";
      description = `대운 ${daeElem}이 용신(${yongSinElem})을 극함 — 불리`;
    } else if (CONTROLS[yongSinElem] === daeElem) {
      effect = "보통";
      description = `대운 ${daeElem}은 용신(${yongSinElem})이 극하는 오행 — 보통`;
    } else {
      effect = "보통";
      description = `대운 ${daeElem}(${ELEMENT_HAN[daeElem]}) — 중립`;
    }

    results.push({ order: i + 1, startAge: startAge + i * 10, endAge: startAge + (i + 1) * 10 - 1, pillar, yongSin: yongSinElem, effect, description });
  }

  return results;
}

// ================================================================
// 11. 용신 종합 판단
// ================================================================

export function selectYongSin(input: SajuInput): YongSinResult {
  const { yearPillar, monthPillar, dayPillar, hourPillar } = input;
  const dmIdx = dayPillar.stemIndex;
  const dmElem = getDMElement(dmIdx);
  const allPillars = [yearPillar, monthPillar, dayPillar];
  if (hourPillar) allPillars.push(hourPillar);

  const strength = judgeDayMasterStrength(input);
  const elemStrength = analyzeElementStrength(input);
  const jongHyuk = judgeJongHyuk(dmIdx, strength, input, elemStrength);

  const candidates: YongSinCandidate[] = [];

  if (jongHyuk.isJongHyuk && jongHyuk.targetElement) {
    candidates.push({ element: jongHyuk.targetElement, method: "종격", score: 35, reason: jongHyuk.description });
  }

  const johu = selectJohuYongSin(dmIdx, monthPillar.branchIndex);
  if (johu) candidates.push(johu);

  const eokbu = selectEokbuYongSin(dmIdx, strength);
  candidates.push(eokbu);

  const tonggwan = selectTonggwanYongSin(dmIdx, input);
  if (tonggwan) candidates.push(tonggwan);

  const byeongyak = selectByeongyakYongSin(dmIdx, input, elemStrength);
  if (byeongyak) candidates.push(byeongyak);

  const gyeokguk = selectGyeokgukYongSin(dmIdx, monthPillar.branchIndex, strength);
  if (gyeokguk) candidates.push(gyeokguk);

  for (const c of candidates) {
    if (hasElement(c.element, allPillars)) c.score += 5;
    const sameCount = candidates.filter(cc => cc.element === c.element).length;
    if (sameCount >= 3) c.score += 10;
    else if (sameCount >= 2) c.score += 5;
    if (strength.grade === "중화" && c.method === "조후") c.score += 8;
    if ((strength.grade === "강" || strength.grade === "극강") && c.method === "억부") c.score += 8;
    if ((strength.grade === "약" || strength.grade === "극약") && c.method === "억부") c.score += 8;
  }

  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];
  const sins = classifySins(dmIdx, best.element);
  const yongSinPresence = analyzeYongSinPresence(best.element, input);
  const majorLuckYongSin = analyzeMajorLuckYongSin(dmIdx, best.element, input);
  const guide = ELEMENT_GUIDE[best.element];

  let confidence = 50;
  confidence += Math.min(15, candidates.length * 3);
  if (candidates.length >= 2) {
    const gap = candidates[0].score - candidates[1].score;
    if (gap >= 10) confidence += 15;
    else if (gap >= 5) confidence += 8;
  }
  const bestCount = candidates.filter(c => c.element === best.element).length;
  if (bestCount >= 3) confidence += 12;
  else if (bestCount >= 2) confidence += 6;
  if (strength.grade === "중화") confidence += 10;
  if (strength.grade === "극강" || strength.grade === "극약") confidence += 10;
  if (yongSinPresence.status === "강함") confidence += 8;
  else if (yongSinPresence.status === "부재") confidence -= 10;
  confidence = Math.min(95, Math.max(30, confidence));

  const interpretation = generateInterpretation(dmIdx, strength, best, sins, candidates, elemStrength, yongSinPresence, jongHyuk, guide);

  return {
    yongSin: best.element, yongSinHan: ELEMENT_HAN[best.element], method: best.method, reason: best.reason,
    heeSin: sins.heeSin, giSin: sins.giSin, guSin: sins.guSin, hanSin: sins.hanSin,
    candidates, confidence, yongSinPresence, jongHyuk, majorLuckYongSin, guide, interpretation,
  };
}

// ================================================================
// 12. 해석 텍스트 생성
// ================================================================

function generateInterpretation(dmIdx: number, strength: DayMasterStrength, best: YongSinCandidate, sins: SinsClassification, candidates: YongSinCandidate[], elemStrength: ElementStrength[], presence: YongSinPresence, jongHyuk: JongHyukResult, guide: YongSinGuide): string {
  const dm = STEMS[dmIdx];
  const lines: string[] = [];

  lines.push(`■ 일간 ${dm.kor}(${dm.han}) = ${dm.element}(${ELEMENT_HAN[dm.element]}) ${dm.yinYang}간`);
  lines.push(`  강약: ${strength.grade} (종합점수 ${strength.totalScore}, 비율 ${strength.ratio}%)`);
  lines.push("");

  if (jongHyuk.isJongHyuk) {
    lines.push(`  ★ 종격 감지: ${jongHyuk.description}`);
    lines.push("");
  }

  lines.push("  [강약 판정 근거]");
  for (const e of strength.evidences) {
    const sign = e.score >= 0 ? "+" : "";
    lines.push(`    ${e.category}: ${sign}${e.score}점 — ${e.description}`);
  }
  lines.push("");

  lines.push("  [오행 강약]");
  for (const es of elemStrength) {
    const bar = "█".repeat(Math.min(10, Math.round(es.totalScore / 5)));
    lines.push(`    ${es.element}(${ELEMENT_HAN[es.element]}): ${bar} ${es.status} (${es.totalScore}점)`);
  }
  lines.push("");

  lines.push("  [용신 후보 (점수순)]");
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    const marker = i === 0 ? "▶" : " ";
    lines.push(`    ${marker} ${i + 1}위: ${c.element}(${ELEMENT_HAN[c.element]}) — ${c.method}용신 [${c.score}점]`);
    lines.push(`      ${c.reason}`);
  }
  lines.push("");

  lines.push(`  ▶ 최종 용신: ${best.element}(${ELEMENT_HAN[best.element]}) — ${best.method}용신`);
  lines.push(`    ${best.reason}`);
  lines.push("");

  lines.push("  [용신 존재 분석]");
  lines.push(`    상태: ${presence.status} (강도: ${presence.strength}점)`);
  lines.push(`    천간: ${presence.stemCount}회, 지지: ${presence.branchCount}회, 지장간: ${presence.hiddenCount}회`);
  if (presence.positions.length > 0) lines.push(`    위치: ${presence.positions.join(", ")}`);
  if (presence.hasRoot) {
    lines.push(`    통근: ${presence.rootPositions.join(", ")} — 용신이 뿌리를 가지고 있음`);
  } else if (presence.positions.length > 0) {
    lines.push(`    통근: 없음 — 용신이 약간 불안정`);
  } else {
    lines.push(`    ⚠ 용신 오행이 사주에 부재 — 대운·세운에서 보충 필요`);
  }
  lines.push("");

  lines.push("  [희신·기신·구신·한신]");
  lines.push(`    희신(용신 돕는): ${sins.heeSin.map(e => `${e}(${ELEMENT_HAN[e]})`).join(", ") || "없음"}`);
  lines.push(`    기신(용신 해치는): ${sins.giSin.map(e => `${e}(${ELEMENT_HAN[e]})`).join(", ") || "없음"}`);
  lines.push(`    구신(일간 생하는): ${sins.guSin.map(e => `${e}(${ELEMENT_HAN[e]})`).join(", ") || "없음"}`);
  lines.push(`    한신(일간이 생하는): ${sins.hanSin.map(e => `${e}(${ELEMENT_HAN[e]})`).join(", ") || "없음"}`);
  lines.push("");

  lines.push("  [용신 활용 가이드]");
  lines.push(`    방향: ${guide.direction}`);
  lines.push(`    색상: ${guide.colors.join(", ")}`);
  lines.push(`    숫자: ${guide.numbers.join(", ")}`);
  lines.push(`    계절: ${guide.seasons.join(", ")}`);
  lines.push(`    직업: ${guide.careers.join(", ")}`);
  lines.push(`    건강: ${guide.healthOrgans.join(", ")} 주의`);
  lines.push(`    조언: ${guide.advice}`);

  return lines.join("\n");
}

// ================================================================
// 13. 포맷터
// ================================================================

export function formatYongSin(r: YongSinResult): string {
  const lines: string[] = [];
  const sep = "═".repeat(62);

  lines.push(sep);
  lines.push("  용신 선정 + 강약 판정 결과");
  lines.push(sep);
  lines.push("");
  lines.push(r.interpretation);
  lines.push("");
  lines.push(`  신뢰도: ${r.confidence}%`);
  lines.push("");

  lines.push("  [대운별 용신 영향]");
  for (const d of r.majorLuckYongSin) {
    const tag = d.effect === "유리" ? "★" : d.effect === "불리" ? "▲" : "○";
    const p = `${d.pillar.stem.han}${d.pillar.branch.han}(${d.pillar.stem.kor}${d.pillar.branch.kor})`;
    lines.push(`    ${tag} ${String(d.order).padStart(2)}운 ${d.startAge}~${d.endAge}세 ${p} — ${d.description}`);
  }

  lines.push(sep);
  return lines.join("\n");
}

// ================================================================
// 14. 통합 헬퍼
// ================================================================

// [수정] gender 파라미터 추가 (하드코딩 제거)
export function fromSajuResult(sajuResult: {
  yearPillar: Pillar;
  monthPillar: Pillar;
  dayPillar: Pillar;
  hourPillar: Pillar | null;
}, gender: Gender = "남"): SajuInput {
  return {
    yearPillar: sajuResult.yearPillar,
    monthPillar: sajuResult.monthPillar,
    dayPillar: sajuResult.dayPillar,
    hourPillar: sajuResult.hourPillar,
    gender,
  };
}

export function calculateYongSin(
  yearPillar: Pillar, monthPillar: Pillar,
  dayPillar: Pillar, hourPillar: Pillar | null,
  gender: Gender = "남",
): YongSinResult {
  return selectYongSin({ yearPillar, monthPillar, dayPillar, hourPillar, gender });
}