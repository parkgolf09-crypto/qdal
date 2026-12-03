/**
 * saju-engine.ts
 * 사주팔자 통합 계산 + 해석 엔진
 * Next.js 14+ App Router / Pages Router 호환
 *
 * 포함 기능:
 *  ① 4주 산출 (년주·월주·일주·시주)
 *  ② 십성 계산 + 상세 해석
 *  ③ 12운성 계산 + 상세 해석
 *  ④ 납음오행 계산
 *  ⑤ 지지 관계 (합·충·형·파·해·삼합·방합)
 *  ⑥ 천간 합·충 분석
 *  ⑦ 대운 계산 (순행/역행, 운성 포함)
 *  ⑧ 공망 계산
 *  ⑨ 신살 계산 (10종)
 *  ⑩ 격국 판정
 *  ⑪ 오행 분석 + 계절 강약
 *  ⑫ 지장간 분석
 *  ⑬ 세운 계산
 *  ⑭ 음력 변환
 *  ⑮ 종합 해석 생성
 */

// ================================================================
// 1. 타입 정의
// ================================================================

export type YinYang = "양" | "음";
export type Element = "목" | "화" | "토" | "금" | "수";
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

export interface TenGod {
  name: string;
  han: string;
  category: string;
  description: string;
  keywords: string[];
}

export interface TwelveStageInfo {
  stage: string;
  han: string;
  energy: string;
  description: string;
  keywords: string[];
}

export interface MajorLuckPeriod {
  order: number;
  startAge: number;
  endAge: number;
  startYear: number;
  endYear: number;
  pillar: Pillar;
  tenGod: TenGod;
  twelveStage: TwelveStageInfo;
}

export interface Sinsal {
  name: string;
  han: string;
  type: "길신" | "흉살";
  description: string;
  keywords: string[];
  foundIn: string[];
}

export interface ElementCount {
  목: number;
  화: number;
  토: number;
  금: number;
  수: number;
}

export interface BranchRelation {
  category: "합" | "충" | "형" | "파" | "해";
  subType: string;
  branches: number[];
  positions: string[];
  description: string;
}

export interface StemRelation {
  category: "합" | "충";
  stems: number[];
  positions: string[];
  resultElement: Element | null;
  description: string;
}

export interface HiddenStemInfo {
  stemIndex: number;
  stem: HeavenlyStem;
  tenGod: TenGod;
  type: "본기" | "중기" | "여기";
}

export interface YearlyLuck {
  year: number;
  stem: HeavenlyStem;
  branch: EarthlyBranch;
  tenGod: TenGod;
  twelveStage: TwelveStageInfo;
}

export interface NayinInfo {
  element: Element;
  label: string;
  labelHanja: string;
}

export interface GyeokGukResult {
  name: string;
  han: string;
  category: string;
  description: string;
  career: string;
  personality: string;
}

export interface ElementStrength {
  element: Element;
  count: number;
  seasonWeight: number;
  totalScore: number;
  status: "왕" | "상" | "휴" | "수" | "사";
}

export interface LunarDate {
  year: number;
  month: number;
  day: number;
  isLeapMonth: boolean;
}

export interface StemInterpretation {
  symbol: string;
  image: string;
  personality: string;
  strength: string;
  weakness: string;
}

export interface BranchInterpretation {
  animal: string;
  season: string;
  time: string;
  direction: string;
  personality: string;
  keywords: string[];
}

export interface SajuResult {
  yearPillar: Pillar;
  monthPillar: Pillar;
  dayPillar: Pillar;
  hourPillar: Pillar | null;
  dayMaster: HeavenlyStem;
  tenGods: { yearStem: TenGod; monthStem: TenGod; hourStem: TenGod | null };
  twelveStages: { year: TwelveStageInfo; month: TwelveStageInfo; day: TwelveStageInfo; hour: TwelveStageInfo | null };
  nayin: { year: NayinInfo; month: NayinInfo; day: NayinInfo; hour: NayinInfo | null };
  branchRelations: BranchRelation[];
  stemRelations: StemRelation[];
  hiddenStems: { year: HiddenStemInfo[]; month: HiddenStemInfo[]; day: HiddenStemInfo[]; hour: HiddenStemInfo[] | null };
  majorLuck: MajorLuckPeriod[];
  voidBranches: string[];
  sinsal: Sinsal[];
  elementCount: ElementCount;
  elementStrength: ElementStrength[];
  gyeokGuk: GyeokGukResult | null;
  lunarDate: LunarDate;
  /** 고객이 입력한 양력 생년월일 (표시용 — lunarDate는 변환된 음력) */
  solarDate?: LunarDate;
  /** 엔진 계산 정확도 버전 — v2(2026-09): 월간·절기·지장간·격국 오류 수정판.
   *  이 필드가 없는 사주 페이로드는 수정 전 오염 데이터로 간주해 재계산해야 한다. */
  engineVersion?: number;
  interpretation: {
    dayMaster: StemInterpretation;
    yearBranch: BranchInterpretation;
    monthBranch: BranchInterpretation;
    dayBranch: BranchInterpretation;
    hourBranch: BranchInterpretation | null;
  };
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
  { index: 1,  han: "丑", kor: "축", element: "토", yinYang: "음", hiddenStems: [5, 9, 7] }, // 표준 지장간: 本氣 己·中氣 癸·餘氣 辛 (이전 [癸,己,辛]은 본기 순서 오류 — 격국·십성 오염 원인)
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

// 지장간 구분 표 — hiddenStems 배열 순서와 1:1 대응.
// ※ BRANCHES.hiddenStems는 모두 [本氣, 中氣, 餘氣] 순서로 정규화되어 있으므로
//   (丑·辰·未·戌 포함 — 이전 배열이 餘氣先行이던 시절의 [여기,중기,본기] 표는 오염),
//   이 표도 전 지지 [본기, 중기, 여기]로 통일한다.
const HIDDEN_STEM_TYPES: ("본기" | "중기" | "여기")[][] = [
  ["본기"],
  ["본기", "중기", "여기"],
  ["본기", "중기", "여기"],
  ["본기"],
  ["본기", "중기", "여기"],
  ["본기", "중기", "여기"],
  ["본기", "여기"],
  ["본기", "중기", "여기"],
  ["본기", "중기", "여기"],
  ["본기"],
  ["본기", "중기", "여기"],
  ["본기", "여기"],
];

const PRODUCES: Record<Element, Element> = { 목: "화", 화: "토", 토: "금", 금: "수", 수: "목" };
const CONTROLS: Record<Element, Element> = { 목: "토", 토: "수", 수: "화", 화: "금", 금: "목" };

const TEN_GOD_INFO: Record<string, { han: string; category: string; description: string; keywords: string[] }> = {
  비견: { han: "比肩", category: "비겁", description: "같은 오행, 같은 음양", keywords: ["경쟁", "독립", "자존심", "형제"] },
  겁재: { han: "劫財", category: "비겁", description: "같은 오행, 다른 음양", keywords: ["도전", "충동", "손재"] },
  식신: { han: "食神", category: "식상", description: "내가 생하는 오행, 같은 음양", keywords: ["표현력", "창의력", "식복"] },
  상관: { han: "傷官", category: "식상", description: "내가 생하는 오행, 다른 음양", keywords: ["반항", "재능", "비판"] },
  편재: { han: "偏財", category: "재성", description: "내가 극하는 오행, 같은 음양", keywords: ["투자", "유동재물", "사교"] },
  정재: { han: "正財", category: "재성", description: "내가 극하는 오행, 다른 음양", keywords: ["안정적수입", "성실", "검약"] },
  편관: { han: "偏官", category: "관성", description: "나를 극하는 오행, 같은 음양", keywords: ["압박", "추진력", "카리스마"] },
  정관: { han: "正官", category: "관성", description: "나를 극하는 오행, 다른 음양", keywords: ["명예", "규율", "책임감"] },
  편인: { han: "偏印", category: "인성", description: "나를 생하는 오행, 같은 음양", keywords: ["독창성", "직관", "고독"] },
  정인: { han: "正印", category: "인성", description: "나를 생하는 오행, 다른 음양", keywords: ["학문", "보호", "문서"] },
};

const TWELVE_STAGE_DATA: { name: string; han: string; energy: string; description: string; keywords: string[] }[] = [
  { name: "장생", han: "長生", energy: "상승", description: "탄생, 시작, 잠재력이 폭발하는 시기", keywords: ["탄생", "시작", "잠재력"] },
  { name: "목욕", han: "沐浴", energy: "상승", description: "성장통, 방황, 매력이 피어나는 시기", keywords: ["성장통", "방황", "매력"] },
  { name: "관대", han: "冠帶", energy: "상승", description: "성숙, 사회 진출, 능력을 인정받기 시작", keywords: ["성숙", "사회진출", "인정"] },
  { name: "건록", han: "建祿", energy: "정점", description: "자립, 안정, 독립적 수입이 생기는 시기", keywords: ["자립", "안정", "독립"] },
  { name: "제왕", han: "帝旺", energy: "정점", description: "정점, 가장 강한 에너지, 자존심 극대화", keywords: ["정점", "강함", "자존심"] },
  { name: "쇠",   han: "衰",   energy: "하강", description: "에너지 하락, 안정, 내면의 성숙으로 전환", keywords: ["하락", "안정", "관조"] },
  { name: "병",   han: "病",   energy: "하강", description: "약점 노출, 고민, 내적 갈등이 시작", keywords: ["약점", "고민", "갈등"] },
  { name: "사",   han: "死",   energy: "전환", description: "전환점, 포기, 재탄생을 위한 준비", keywords: ["전환", "포기", "재탄생"] },
  { name: "묘",   han: "墓",   energy: "하강", description: "저장, 보존, 내면의 깊이가 쌓이는 시기", keywords: ["저장", "보존", "축적"] },
  { name: "절",   han: "絶",   energy: "전환", description: "절단, 새로운 시작을 위한 바닥", keywords: ["절단", "새시작", "각성"] },
  { name: "태",   han: "胎",   energy: "준비", description: "잉태, 준비, 가능성의 씨앗", keywords: ["잉태", "준비", "가능성"] },
  { name: "양",   han: "養",   energy: "준비", description: "양육, 성장, 기반을 마련하는 시기", keywords: ["양육", "성장", "기반"] },
];

const SAENG_POSITION: number[] = [11, 6, 2, 9, 2, 9, 5, 0, 8, 3];

// [수정] 납음오행 — 오행과 라벨 모두 정정
const NAYIN_ELEMENTS: Element[] = [
  "금","금","화","화","목","목","토","토","금","금",
  "화","화","수","수","토","토","금","금","목","목",
  "수","수","토","토","화","화","목","목","수","수",
  "금","금","화","화","목","목","토","토","금","금",
  "화","화","수","수","토","토","금","금","목","목",
  "수","수","토","토","화","화","목","목","수","수",
];

const NAYIN_LABELS: string[] = [
  "해중금","해중금","로중화","로중화","대림목","대림목","로방토","로방토","검봉금","검봉금",
  "산두화","산두화","감하수","감하수","성두토","성두토","백랍금","백랍금","양류목","양류목",
  "천하수","천하수","옥상토","옥상토","벽력화","벽력화","송백목","송백목","장류수","장류수",
  "사석금","사석금","산하화","산하화","평지목","평지목","벽상토","벽상토","금박금","금박금",
  "복등화","복등화","천하수","천하수","대역토","대역토","채환금","채환금","상자목","상자목",
  "대계수","대계수","사중토","사중토","천상화","천상화","석류목","석류목","대해수","대해수",
];

/** 납음 한자명 (NAYIN_LABELS와 1:1 대응 — 일본어 표시용) */
export const NAYIN_HANJA: string[] = [
  "海中金","海中金","爐中火","爐中火","大林木","大林木","路傍土","路傍土","劍鋒金","劍鋒金",
  "山頭火","山頭火","澗下水","澗下水","城頭土","城頭土","白蠟金","白蠟金","楊柳木","楊柳木",
  "泉中水","泉中水","屋上土","屋上土","霹靂火","霹靂火","松柏木","松柏木","長流水","長流水",
  "砂中金","砂中金","山下火","山下火","平地木","平地木","壁上土","壁上土","金箔金","金箔金",
  "覆燈火","覆燈火","天河水","天河水","大驛土","大驛土","釵釧金","釵釧金","桑柘木","桑柘木",
  "大溪水","大溪水","沙中土","沙中土","天上火","天上火","石榴木","石榴木","大海水","大海水",
];
// ※ 표기 통일: 사중금(갑오·을미) = 沙中金 (engine 표기 砂中金 → 沙中金으로 통일)

const STEM_COMBOS: { pair: [number, number]; resultElement: Element; label: string }[] = [
  { pair: [0, 5], resultElement: "토", label: "갑기합토(甲己合土)" },
  { pair: [1, 6], resultElement: "금", label: "을경합금(乙庚合金)" },
  { pair: [2, 7], resultElement: "수", label: "병신합수(丙辛合水)" },
  { pair: [3, 8], resultElement: "목", label: "정임합목(丁壬合木)" },
  { pair: [4, 9], resultElement: "화", label: "무계합화(戊癸合火)" },
];

const STEM_CONFLICTS: [number, number][] = [[0, 6], [1, 7], [2, 8], [3, 9]];

const LUHE_PAIRS: [number, number][] = [[0,1],[2,11],[3,10],[4,9],[5,8],[6,7]];
const LIUCHONG_PAIRS: [number, number][] = [[0,6],[1,7],[2,8],[3,9],[4,10],[5,11]];
const LIUPA_PAIRS: [number, number][] = [[0,9],[1,4],[2,11],[3,6],[5,8],[7,10]];
const LIUHAI_PAIRS: [number, number][] = [[0,7],[1,6],[2,5],[3,4],[8,11],[9,10]];
const SANXING_GROUPS: number[][] = [[2,5,8],[1,10,7]];
const ZIXING_PAIRS: [number, number][] = [[0,3]];
const ZIXING_SELF: number[] = [4, 6, 9, 11];

const CHEONEUL_TABLE: number[][] = [
  [1,7],[0,8],[11,9],[11,9],[1,7],[0,8],[1,7],[2,6],[3,5],[3,5],
];
const MUNCHANG_TABLE: number[] = [5,6,8,9,8,9,11,0,2,3];
const YANGIN_TABLE: number[] = [3,2,6,5,6,5,9,8,0,11];
// 금여록(金輿祿) — 일간(日干) 기준: 건록 앞 두 번째 지지 (삼명통회 논금여)
// 갑辰(4) 을巳(5) 丙·戊未(7) 丁·己申(8) 庚戌(10) 辛亥(11) 壬丑(1) 癸寅(2)
// ※ 이전 [1,2,5,6,...] 12개 표는 일지 기준의 잘못된 표였음 — 일간 기준 10개로 교체
const GEUMYEO_TABLE: number[] = [4,5,7,8,7,8,10,11,1,2];
// 홍염살(紅艷殺) — 일간 기준 표준표: 갑·을→午(6) 병→寅(2) 정→未(7) 무·기→辰(4) 경→戌(10) 신→酉(9) 임→子(0) 계→申(8)
// ※ 이전 [9,8,2,1,2,1,9,8,6,5]는 거의 전 항목이 표준과 불일치 — 정정
const HONGEOM_TABLE: number[] = [6,6,2,7,4,4,10,9,0,8];

const SEASON_WEIGHT: Record<Element, Record<Element, number>> = {
  목: { 목:30, 화:15, 토:5,  금:10, 수:20 },
  화: { 목:10, 화:30, 토:20, 금:5,  수:15 },
  토: { 목:5,  화:15, 토:30, 금:20, 수:10 },
  금: { 목:20, 화:5,  토:15, 금:30, 수:10 },
  수: { 목:15, 화:10, 토:5,  금:20, 수:30 },
};

const STEM_INTERPRETATIONS: Record<string, StemInterpretation> = {
  갑: { symbol: "큰 나무", image: "곧게 뻗은 참나무", personality: "리더십, 자존심, 곧은 성품", strength: "굴하지 않는 의지", weakness: "고집, 융통성 부족" },
  을: { symbol: "풀·덩굴", image: "바람에 유연하게 흔들리는 풀", personality: "유연함, 적응력, 섬세함", strength: "어떤 환경에도 적응", weakness: "우유부단, 의존적 성향" },
  병: { symbol: "태양", image: "하늘에서 모든 것을 비추는 태양", personality: "활발함, 카리스마, 표현욕", strength: "밝은 에너지, 사람을 끌어당기는 힘", weakness: "과시욕, 참을성 부족" },
  정: { symbol: "촛불·별빛", image: "어둠 속에서 은은히 빛나는 촛불", personality: "따뜻함, 섬세함, 직관력", strength: "깊은 통찰력", weakness: "감정 기복, 걱정 많음" },
  무: { symbol: "산·대지", image: "묵직하게 우뚝 선 산", personality: "포용력, 안정감, 신뢰", strength: "든든한 버팀목", weakness: "느림, 고집" },
  기: { symbol: "밭·정원", image: "만물을 키우는 비옥한 밭", personality: "섬세함, 생산성, 배려심", strength: "조용한 내조, 계획적 관리", weakness: "걱정 많음, 소심" },
  경: { symbol: "칼·쇠", image: "예리하게 벼린 강철 칼", personality: "결단력, 추진력, 원칙주의", strength: "강한 의지, 빠른 실행력", weakness: "냉정함, 공격적" },
  신: { symbol: "보석·금속", image: "정교하게 세공된 보석", personality: "세련됨, 예민함, 완벽주의", strength: "섬세한 관찰력", weakness: "까다로움, 자기과소평가" },
  임: { symbol: "바다·큰 강", image: "끝없이 펼쳐진 바다", personality: "지혜, 포용력, 적응력", strength: "넓은 시야, 풍부한 상상력", weakness: "변덕, 집중력 부족" },
  계: { symbol: "이슬·빗물", image: "풀잎 위의 이슬", personality: "섬세함, 직관력, 영적 감수성", strength: "뛰어난 직관", weakness: "소극적, 우유부단" },
};

const BRANCH_INTERPRETATIONS: Record<string, BranchInterpretation> = {
  자: { animal: "쥐", season: "겨울", time: "23:00~01:00", direction: "북", personality: "지혜, 야망, 활동성", keywords: ["지혜", "야망", "활동"] },
  축: { animal: "소", season: "겨울", time: "01:00~03:00", direction: "북동", personality: "인내, 성실, 보수적", keywords: ["인내", "성실", "끈기"] },
  인: { animal: "호랑이", season: "봄", time: "03:00~05:00", direction: "동북", personality: "용기, 독립성, 리더십", keywords: ["용기", "독립", "도전"] },
  묘: { animal: "토끼", season: "봄", time: "05:00~07:00", direction: "동", personality: "섬세, 예술성, 평화로움", keywords: ["예술", "평화", "성장"] },
  진: { animal: "용", season: "봄", time: "07:00~09:00", direction: "동남", personality: "야망, 변화, 신비로움", keywords: ["용", "야망", "신비"] },
  사: { animal: "뱀", season: "여름", time: "09:00~11:00", direction: "남동", personality: "지혜, 직관, 치밀함", keywords: ["지혜", "직관", "재생"] },
  오: { animal: "말", season: "여름", time: "11:00~13:00", direction: "남", personality: "열정, 활동성, 자존심", keywords: ["열정", "활동", "속도"] },
  미: { animal: "양", season: "여름", time: "13:00~15:00", direction: "남서", personality: "예술성, 감성, 온화함", keywords: ["예술", "감성", "풍요"] },
  신: { animal: "원숭이", season: "가을", time: "15:00~17:00", direction: "서남", personality: "영리함, 적응력, 재치", keywords: ["영리", "적응", "변화"] },
  유: { animal: "닭", season: "가을", time: "17:00~19:00", direction: "서", personality: "완벽주의, 미적 감각", keywords: ["완벽", "미감", "결실"] },
  술: { animal: "개", season: "가을", time: "19:00~21:00", direction: "서북", personality: "충성, 정의감, 신뢰", keywords: ["충성", "정의", "수호"] },
  해: { animal: "돼지", season: "겨울", time: "21:00~23:00", direction: "북서", personality: "관용, 낙천적, 풍요로움", keywords: ["관용", "낙천", "풍요"] },
};

const GYEOKGUK_DATA: Record<string, { han: string; category: string; description: string; career: string; personality: string }> = {
  정관격: { han: "正官格", category: "정격", description: "규율과 명예를 중시", career: "공직, 대기업, 법률", personality: "책임감 강하고 원칙주의" },
  편관격: { han: "偏官格", category: "정격", description: "강한 추진력과 카리스마", career: "사업, 군경, 스포츠", personality: "결단력 있고 카리스마 강함" },
  정재격: { han: "正財格", category: "정격", description: "안정적 재물과 성실함", career: "회계, 금융, 부동산", personality: "성실하고 검약하며 안정 추구" },
  편재격: { han: "偏財格", category: "정격", description: "투자와 유동재물", career: "투자, 사업, 무역", personality: "사교적이고 낙천적" },
  식신격: { han: "食神格", category: "정격", description: "표현력과 창의력", career: "예술, 요리, 교육", personality: "여유롭고 표현력 풍부" },
  상관격: { han: "傷官格", category: "정격", description: "반항적 재능과 비판적 사고", career: "예술, IT, 혁신", personality: "독창적이고 비판적" },
  정인격: { han: "正印格", category: "정격", description: "학문과 보호", career: "교육, 연구, 종교", personality: "학문적이고 자비로움" },
  편인격: { han: "偏印格", category: "정격", description: "독창성과 비정통적 학습", career: "IT, 예술, 철학", personality: "독창적이고 직관력 뛰어남" },
  건록격: { han: "建祿格", category: "특수격", description: "건록이 위치한 격국", career: "자영업, 전문직", personality: "자립심 강하고 독립적" },
  양인격: { han: "羊刃格", category: "특수격", description: "양인이 위치한 격국", career: "군경, 스포츠, 수술의학", personality: "의지 강하고 과감" },
};

// ================================================================
// 3. 천문 계산 + 메모이제이션
// ================================================================

const _solarTermCache = new Map<string, number>();

export function toJDN(y: number, m: number, d: number, hour = 12): number {
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  const jdn = d + Math.floor((153 * mm + 2) / 5) + 365 * yy
    + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
  return jdn + (hour - 12) / 24;
}

export function fromJDN(jdn: number): { year: number; month: number; day: number } {
  const z = Math.floor(jdn + 0.5);
  const f = jdn + 0.5 - z;
  const A = z < 2299161 ? z
    : z + 1 + Math.floor((z - 1867216.25) / 36524.25)
      - Math.floor(Math.floor((z - 1867216.25) / 36524.25) / 4);
  const B = A + 1524;
  const C = Math.floor((B - 122.1) / 365.25);
  const D = Math.floor(365.25 * C);
  const E = Math.floor((B - D) / 30.6001);
  const day = B - D - Math.floor(30.6001 * E) + f;
  const month = E < 14 ? E - 1 : E - 13;
  const year = month > 2 ? C - 4716 : C - 4715;
  return { year, month, day: Math.floor(day) };
}

export function solarLongitude(jd: number): number {
  const T = (jd - 2451545.0) / 36525.0;
  const L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
  const M = ((357.52911 + 35999.05029 * T - 0.0001537 * T * T) * Math.PI) / 180;
  const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(M)
    + (0.019993 - 0.000101 * T) * Math.sin(2 * M) + 0.000289 * Math.sin(3 * M);
  const omega = ((125.04 - 1934.136 * T) * Math.PI) / 180;
  const lng = L0 + C - 0.00569 - 0.00478 * Math.sin(omega);
  return ((lng % 360) + 360) % 360;
}

export function findSolarTermJDN(year: number, targetLong: number): number {
  const key = `${year}_${targetLong}`;
  const cached = _solarTermCache.get(key);
  if (cached !== undefined) return cached;

  const springEq = toJDN(year, 3, 20);
  let offsetDeg = targetLong;
  if (offsetDeg > 180) offsetDeg -= 360;
  let jd = springEq + (offsetDeg / 360) * 365.2422;

  const converge = (start: number): number => {
    let j = start;
    for (let i = 0; i < 60; i++) {
      const lng = solarLongitude(j);
      let diff = targetLong - lng;
      if (diff > 180) diff -= 360;
      if (diff < -180) diff += 360;
      if (Math.abs(diff) < 0.0001) return j;
      j += diff / 0.9856;
    }
    return j;
  };

  jd = converge(jd);
  // 수렴 결과가 요청 연도의 절기가 아니면 1년 이동 후 재수렴.
  // ※ 초기 추정이 전년도로 떨어지는 한가을(195°)·입동(225°)·대설(255°) 보정 —
  //    이 버그가 있으면 10~12월생 월지가 한 달 이상 어긋났다.
  let convergedYear = fromJDN(jd).year;
  let guard = 0;
  while (convergedYear !== year && guard < 3) {
    jd = converge(jd + (convergedYear < year ? 365.2422 : -365.2422));
    convergedYear = fromJDN(jd).year;
    guard++;
  }

  if (convergedYear !== year) {
    console.warn(`[saju-engine] 절기 수렴 실패: year=${year}, targetLong=${targetLong}`);
  }
  _solarTermCache.set(key, jd);
  return jd;
}

// ================================================================
// 4. 음력 변환
// ================================================================

const LUNAR_INFO: number[] = [
  0x04bd8,0x04ae0,0x0a570,0x054d5,0x0d260,0x0d950,0x16554,0x056a0,0x09ad0,0x055d2,
  0x04ae0,0x0a5b6,0x0a4d0,0x0d250,0x1d255,0x0b540,0x0d6a0,0x0ada2,0x095b0,0x14977,
  0x04970,0x0a4b0,0x0b4b5,0x06a50,0x06d40,0x1ab54,0x02b60,0x09570,0x052f2,0x04970,
  0x06566,0x0d4a0,0x0ea50,0x16e95,0x05ad0,0x02b60,0x186e3,0x092e0,0x1c8d7,0x0c950,
  0x0d4a0,0x1d8a6,0x0b550,0x056a0,0x1a5b4,0x025d0,0x092d0,0x0d2b2,0x0a950,0x0b557,
  0x06ca0,0x0b550,0x15355,0x04da0,0x0a5b0,0x14573,0x052b0,0x0a9a8,0x0e950,0x06aa0,
  0x0aea6,0x0ab50,0x04b60,0x0aae4,0x0a570,0x05260,0x0f263,0x0d950,0x05b57,0x056a0,
  0x096d0,0x04dd5,0x04ad0,0x0a4d0,0x0d4d4,0x0d250,0x0d558,0x0b540,0x0b6a0,0x195a6,
  0x095b0,0x049b0,0x0a974,0x0a4b0,0x0b27a,0x06a50,0x06d40,0x0af46,0x0ab60,0x09570,
  0x04af5,0x04970,0x064b0,0x074a3,0x0ea50,0x06b58,0x05ac0,0x0ab60,0x096d5,0x092e0,
  0x0c960,0x0d954,0x0d4a0,0x0da50,0x07552,0x056a0,0x0abb7,0x025d0,0x092d0,0x0cab5,
  0x0a950,0x0b4a0,0x0baa4,0x0ad50,0x055d9,0x04ba0,0x0a5b0,0x15176,0x052b0,0x0a930,
  0x07954,0x06aa0,0x0ad50,0x05b52,0x04b60,0x0a6e6,0x0a4e0,0x0d260,0x0ea65,0x0d530,
  0x05aa0,0x076a3,0x096d0,0x04afb,0x04ad0,0x0a4d0,0x1d0b6,0x0d250,0x0d520,0x0dd45,
  0x0b5a0,0x056d0,0x055b2,0x049b0,0x0a577,0x0a4b0,0x0aa50,0x1b255,0x06d20,0x0ada0,
  0x14b63,0x09370,0x049f8,0x04970,0x064b0,0x168a6,0x0ea50,0x06b20,0x1a6c4,0x0aae0,
  0x092e0,0x0d2e3,0x0c960,0x0d557,0x0d4a0,0x0da50,0x05d55,0x056a0,0x0a6d0,0x055d4,
  0x052d0,0x0a9b8,0x0a950,0x0b4a0,0x0b6a6,0x0ad50,0x055a0,0x0aba4,0x0a5b0,0x052b0,
  0x0b273,0x06930,0x07337,0x06aa0,0x0ad50,0x14b55,0x04b60,0x0a570,0x054e4,0x0d160,
  0x0e968,0x0d520,0x0daa0,0x16aa6,0x056d0,0x04ae0,0x0a9d4,0x0a4d0,0x0d150,0x0f252,
  0x0d520,
];

function lunarLeapMonth(year: number): number { return LUNAR_INFO[year - 1900] & 0xf; }
function lunarLeapDays(year: number): number {
  if (lunarLeapMonth(year) === 0) return 0;
  return (LUNAR_INFO[year - 1900] & 0x10000) ? 30 : 29;
}
function lunarYearDays(year: number): number {
  let sum = 348;
  const info = LUNAR_INFO[year - 1900];
  for (let i = 0x8000; i > 0x8; i >>= 1) { if (info & i) sum += 1; }
  return sum + lunarLeapDays(year);
}
function lunarMonthDays(year: number, month: number): number {
  return (LUNAR_INFO[year - 1900] & (0x10000 >> month)) ? 30 : 29;
}

export function solarToLunar(sYear: number, sMonth: number, sDay: number): LunarDate {
  const baseDate = new Date(1900, 0, 31);
  const targetDate = new Date(sYear, sMonth - 1, sDay);
  let offset = Math.round((targetDate.getTime() - baseDate.getTime()) / 86400000);
  if (offset < 0) throw new RangeError("1900-01-31 이후 날짜만 지원");

  let year = 1900;
  for (; year < 2101; year++) {
    const yearDays = lunarYearDays(year);
    if (offset < yearDays) break;
    offset -= yearDays;
  }

  const leapMonth = lunarLeapMonth(year);
  let month = 1;
  let isLeapMonth = false;

  for (let m = 1; m <= 12; m++) {
    const days = lunarMonthDays(year, m);
    if (offset < days) { month = m; isLeapMonth = false; break; }
    offset -= days;
    if (m === leapMonth) {
      const leapDays = lunarLeapDays(year);
      if (offset < leapDays) { month = m; isLeapMonth = true; break; }
      offset -= leapDays;
    }
  }

  return { year, month, day: offset + 1, isLeapMonth };
}

// ================================================================
// 5. 사주 4주 계산
// ================================================================

function isBeforeIpchun(year: number, month: number, day: number, hour: number): boolean {
  return toJDN(year, month, day, hour) < findSolarTermJDN(year, 315);
}

export function calcYearPillar(year: number, month: number, day: number, hour = 12): Pillar {
  const y = isBeforeIpchun(year, month, day, hour) ? year - 1 : year;
  const si = ((y - 4) % 10 + 10) % 10;
  const bi = ((y - 4) % 12 + 12) % 12;
  return { stem: STEMS[si], branch: BRANCHES[bi], stemIndex: si, branchIndex: bi };
}

export function calcMonthPillar(year: number, month: number, day: number, hour = 12): Pillar {
  const birthJDN = toJDN(year, month, day, hour);
  const ipchunThis = findSolarTermJDN(year, 315);
  const sajuYear = birthJDN >= ipchunThis ? year : year - 1;

  const termDefs = [
    { long: 285, branch: 1, yearOff: 1 },
    { long: 315, branch: 2, yearOff: 0 },
    { long: 345, branch: 3, yearOff: 0 },
    { long: 15,  branch: 4, yearOff: 0 },
    { long: 45,  branch: 5, yearOff: 0 },
    { long: 75,  branch: 6, yearOff: 0 },
    { long: 105, branch: 7, yearOff: 0 },
    { long: 135, branch: 8, yearOff: 0 },
    { long: 165, branch: 9, yearOff: 0 },
    { long: 195, branch: 10, yearOff: 0 },
    { long: 225, branch: 11, yearOff: 0 },
    { long: 255, branch: 0, yearOff: 0 },
  ];

  const entries = termDefs.map(t => ({
    jdn: findSolarTermJDN(sajuYear + t.yearOff, t.long),
    branch: t.branch,
  }));
  entries.sort((a, b) => a.jdn - b.jdn);

  let monthBranch = 2;
  for (let i = entries.length - 1; i >= 0; i--) {
    if (birthJDN >= entries[i].jdn) { monthBranch = entries[i].branch; break; }
  }

  const yearStem = ((sajuYear - 4) % 10 + 10) % 10;
  // 오호둔월(五虎遁) 범용 공식: 寅월(연초)을 기준점으로 월지 오프셋을 더한다.
  //   monthStem = (연간*2 + 2 + (월지-2)) % 10
  // ※ 이전 공식 (연간*2 + 월지) % 10 은 寅~亥월에서만 우연히 일치하고
  //    子月(12월)·丑月(1~2월)에서 +2 오류(예: 乙巳년 丑월 己丑→丁丑)가 났다.
  const monthOffset = (monthBranch - 2 + 12) % 12;
  const monthStem = (yearStem * 2 + 2 + monthOffset) % 10;

  return { stem: STEMS[monthStem], branch: BRANCHES[monthBranch], stemIndex: monthStem, branchIndex: monthBranch };
}

export function calcDayPillar(year: number, month: number, day: number, hour: number): Pillar {
  let y = year, m = month, d = day;
  if (hour >= 23) {
    // 야자시(23:00~)는 다음 날 일주를 사용 (일본 관습: 夜子時도 다음날 간지 적용)
    const next = fromJDN(toJDN(y, m, d, 12) + 1);
    y = next.year; m = next.month; d = next.day;
  }
  // 공식: 자정 기준 정수 JDN에 K=50을 더한 것을 60으로 나눈 나머지가 60갑자 인덱스
  // 기원 검증: 2000-01-01 (JDN 2451544) → (2451544+50)%60 = 54 = 戊午 ✓
  //            2024-01-01 → 甲子 ✓ / 1990-05-15 → 庚辰 ✓ (복수 만세력 교차 확인)
  const intJDN = Math.floor(toJDN(y, m, d, 0));
  const idx60 = ((intJDN + 50) % 60 + 60) % 60;
  const si = idx60 % 10;
  const bi = idx60 % 12;
  return { stem: STEMS[si], branch: BRANCHES[bi], stemIndex: si, branchIndex: bi };
}

export function calcHourPillar(dayStemIndex: number, hour: number): Pillar {
  let bi: number;
  if (hour >= 23 || hour < 1) bi = 0;
  else bi = Math.floor((hour + 1) / 2);
  // 오합(五鼠遁): 갑·기일 → 자시 甲子 / 을·경일 → 丙子 / 병·신일 → 戊子 / 정·임일 → 庚子 / 무·계일 → 壬子
  // 공식: 시간 = (일간인덱스*2 + 시지인덱스) % 10
  // 검증: 갑(0)자시 → 0=甲 ✓ / 을(1)자시 → 2=丙 ✓ / 병(2)자시 → 4=戊 ✓ / 기(5)자시 → 0=甲 ✓
  const si = ((dayStemIndex * 2 + bi) % 10 + 10) % 10;
  return { stem: STEMS[si], branch: BRANCHES[bi], stemIndex: si, branchIndex: bi };
}

// ================================================================
// 6. 십성
// ================================================================

export function getTenGod(dayMasterIdx: number, targetIdx: number): TenGod {
  const dm = STEMS[dayMasterIdx];
  const tg = STEMS[targetIdx];
  const sameElem = dm.element === tg.element;
  const iProduce = PRODUCES[dm.element] === tg.element;
  const iControl = CONTROLS[dm.element] === tg.element;
  const producesMe = PRODUCES[tg.element] === dm.element;
  const controlsMe = CONTROLS[tg.element] === dm.element;
  const samePol = dm.yinYang === tg.yinYang;

  let name: string;
  if (sameElem) name = samePol ? "비견" : "겁재";
  else if (iProduce) name = samePol ? "식신" : "상관";
  else if (iControl) name = samePol ? "편재" : "정재";
  else if (controlsMe) name = samePol ? "편관" : "정관";
  else if (producesMe) name = samePol ? "편인" : "정인";
  else name = "비견";

  const info = TEN_GOD_INFO[name];
  return { name, han: info.han, category: info.category, description: info.description, keywords: info.keywords };
}

// ================================================================
// 7. 12운성
// ================================================================

export function getTwelveStage(dayMasterIdx: number, branchIdx: number): TwelveStageInfo {
  const saengPos = SAENG_POSITION[dayMasterIdx];
  const isYang = STEMS[dayMasterIdx].yinYang === "양";
  const stageIdx = isYang
    ? ((branchIdx - saengPos) % 12 + 12) % 12
    : ((saengPos - branchIdx) % 12 + 12) % 12;
  const data = TWELVE_STAGE_DATA[stageIdx];
  return { stage: data.name, han: data.han, energy: data.energy, description: data.description, keywords: data.keywords };
}

// ================================================================
// 8. 납음오행
// ================================================================

export function getNayin(stemIdx: number, branchIdx: number): NayinInfo {
  let cycle = stemIdx;
  while (cycle % 12 !== branchIdx) cycle += 10;
  const idx = cycle % 60;
  const elem = NAYIN_ELEMENTS[idx];
  return {
    element: elem,
    label: NAYIN_LABELS[idx] || `${STEMS[stemIdx].kor}${BRANCHES[branchIdx].kor}`,
    labelHanja: NAYIN_HANJA[idx] || `${STEMS[stemIdx].han}${BRANCHES[branchIdx].han}`,
  };
}

// ================================================================
// 9. 천간 관계 분석
// ================================================================

export function analyzeStemRelations(allStemIdxs: number[], positions: string[]): StemRelation[] {
  const result: StemRelation[] = [];
  for (let i = 0; i < allStemIdxs.length; i++) {
    for (let j = i + 1; j < allStemIdxs.length; j++) {
      const a = allStemIdxs[i];
      const b = allStemIdxs[j];
      const pos = [positions[i], positions[j]];

      for (const combo of STEM_COMBOS) {
        if ((a === combo.pair[0] && b === combo.pair[1]) || (a === combo.pair[1] && b === combo.pair[0])) {
          result.push({ category: "합", stems: [a, b], positions: pos, resultElement: combo.resultElement, description: combo.label });
        }
      }

      for (const [x, y] of STEM_CONFLICTS) {
        if ((a === x && b === y) || (a === y && b === x)) {
          result.push({ category: "충", stems: [a, b], positions: pos, resultElement: null, description: `${STEMS[a].kor}${STEMS[b].kor}충(${STEMS[a].han}${STEMS[b].han}沖)` });
        }
      }
    }
  }
  return result;
}

// ================================================================
// 10. 지지 관계 분석
// ================================================================

function findPair(a: number, b: number, pairs: [number, number][]): boolean {
  return pairs.some(([x, y]) => (a === x && b === y) || (a === y && b === x));
}

function samhapGroup(branch: number): number {
  const map: Record<number, number> = { 2:0,6:0,10:0, 0:1,4:1,8:1, 5:2,9:2,1:2, 11:3,3:3,7:3 };
  return map[branch];
}

export function analyzeBranchRelations(allBranchIdxs: number[], positions: string[]): BranchRelation[] {
  const result: BranchRelation[] = [];
  const n = allBranchIdxs.length;

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = allBranchIdxs[i];
      const b = allBranchIdxs[j];
      const pos = [positions[i], positions[j]];
      const name = `${BRANCHES[a].kor}${BRANCHES[b].kor}`;

      if (findPair(a, b, LUHE_PAIRS))
        result.push({ category: "합", subType: "육합", branches: [a,b], positions: pos, description: `${name}합(${BRANCHES[a].han}${BRANCHES[b].han}合)` });
      if (findPair(a, b, LIUCHONG_PAIRS))
        result.push({ category: "충", subType: "육충", branches: [a,b], positions: pos, description: `${name}충(${BRANCHES[a].han}${BRANCHES[b].han}沖)` });
      if (findPair(a, b, LIUPA_PAIRS))
        result.push({ category: "파", subType: "육파", branches: [a,b], positions: pos, description: `${name}파(${BRANCHES[a].han}${BRANCHES[b].han}破)` });
      if (findPair(a, b, LIUHAI_PAIRS))
        result.push({ category: "해", subType: "육해", branches: [a,b], positions: pos, description: `${name}해(${BRANCHES[a].han}${BRANCHES[b].han}害)` });
      if (findPair(a, b, ZIXING_PAIRS))
        result.push({ category: "형", subType: "자형(無禮之刑)", branches: [a,b], positions: pos, description: `${name}형(無禮之刑)` });
    }
  }

  // 자형 (같은 지지)
  const branchCount = new Map<number, string[]>();
  allBranchIdxs.forEach((b, i) => {
    const existing = branchCount.get(b) ?? [];
    existing.push(positions[i]);
    branchCount.set(b, existing);
  });
  for (const self of ZIXING_SELF) {
    const locs = branchCount.get(self);
    if (locs && locs.length >= 2) {
      result.push({ category: "형", subType: "자형(自刑)", branches: [self, self], positions: locs, description: `${BRANCHES[self].kor}${BRANCHES[self].kor}자형(自刑)` });
    }
  }

  // 삼합
  const samhapGroups: Record<number, number[]> = { 0:[], 1:[], 2:[], 3:[] };
  const samhapDesc = ["인오술삼합(寅午戌三合火)","자진신삼합(子辰申三合水)","사유축삼합(巳酉丑三合金)","해묘미삼합(亥卯未三合木)"];
  allBranchIdxs.forEach((b, i) => { samhapGroups[samhapGroup(b)].push(i); });
  for (let g = 0; g < 4; g++) {
    if (samhapGroups[g].length >= 3) {
      const idx = samhapGroups[g].slice(0, 3);
      result.push({ category: "합", subType: "삼합", branches: idx.map(i => allBranchIdxs[i]), positions: idx.map(i => positions[i]), description: samhapDesc[g] });
    }
  }

  // 방합
  const banghap: [number[], string][] = [
    [[2,3,4], "인묘진방합(寅卯辰方合木)"],
    [[5,6,7], "사오미방합(巳午未方合火)"],
    [[8,9,10], "신유술방합(申酉戌方合金)"],
    [[11,0,1], "해자축방합(亥子丑方合水)"],
  ];
  for (const [group, desc] of banghap) {
    const found: number[] = [];
    const foundPos: string[] = [];
    allBranchIdxs.forEach((b, i) => { if (group.includes(b)) { found.push(b); foundPos.push(positions[i]); } });
    if (found.length >= 3) {
      result.push({ category: "합", subType: "방합", branches: found.slice(0,3), positions: foundPos.slice(0,3), description: desc });
    }
  }

  // 삼형
  for (const group of SANXING_GROUPS) {
    const found: number[] = [];
    const foundPos: string[] = [];
    allBranchIdxs.forEach((b, i) => { if (group.includes(b)) { found.push(b); foundPos.push(positions[i]); } });
    if (found.length >= 3) {
      const names = found.map(b => BRANCHES[b].kor).join("");
      result.push({ category: "형", subType: "삼형", branches: found.slice(0,3), positions: foundPos.slice(0,3), description: `${names}삼형` });
    }
  }

  return result;
}

// ================================================================
// 11. 지장간 분석
// ================================================================

export function analyzeHiddenStems(branchIdx: number, dayMasterIdx: number): HiddenStemInfo[] {
  return BRANCHES[branchIdx].hiddenStems.map((stemIdx, i) => ({
    stemIndex: stemIdx,
    stem: STEMS[stemIdx],
    tenGod: getTenGod(dayMasterIdx, stemIdx),
    type: HIDDEN_STEM_TYPES[branchIdx][i],
  }));
}

// ================================================================
// 12. 대운
// ================================================================

export function calcMajorLuck(
  yearStemIdx: number, monthStemIdx: number, monthBranchIdx: number,
  dayMasterIdx: number, gender: Gender,
  birthYear: number, birthMonth: number, birthDay: number, birthHour: number,
): MajorLuckPeriod[] {
  const isYang = STEMS[yearStemIdx].yinYang === "양";
  const forward = (gender === "남" && isYang) || (gender === "여" && !isYang);
  const birthJDN = toJDN(birthYear, birthMonth, birthDay, birthHour);

  const jieqiLongs = [285,315,345,15,45,75,105,135,165,195,225,255];
  let prevJDN = -Infinity, nextJDN = Infinity;
  for (let yr = birthYear - 1; yr <= birthYear + 1; yr++) {
    for (const lng of jieqiLongs) {
      const tJDN = findSolarTermJDN(yr, lng);
      if (tJDN <= birthJDN && tJDN > prevJDN) prevJDN = tJDN;
      if (tJDN > birthJDN && tJDN < nextJDN) nextJDN = tJDN;
    }
  }

  const daysDiff = forward ? nextJDN - birthJDN : birthJDN - prevJDN;
  const startAge = Math.max(0, Math.round(daysDiff / 3));

  const periods: MajorLuckPeriod[] = [];
  let s = monthStemIdx, b = monthBranchIdx;
  for (let i = 0; i < 10; i++) {
    s = forward ? (s + 1) % 10 : (s + 9) % 10;
    b = forward ? (b + 1) % 12 : (b + 11) % 12;
    const pillar: Pillar = { stem: STEMS[s], branch: BRANCHES[b], stemIndex: s, branchIndex: b };
    periods.push({
      order: i + 1,
      startAge: startAge + i * 10,
      endAge: startAge + (i + 1) * 10 - 1,
      startYear: birthYear + startAge + i * 10,
      endYear: birthYear + startAge + (i + 1) * 10 - 1,
      pillar,
      tenGod: getTenGod(dayMasterIdx, s),
      twelveStage: getTwelveStage(dayMasterIdx, b),
    });
  }
  return periods;
}

// ================================================================
// 13. 공망
// ================================================================

export function calcVoidBranches(stemIdx: number, branchIdx: number): string[] {
  let cycle = stemIdx;
  while (cycle % 12 !== branchIdx) cycle += 10;
  const xunIdx = Math.floor(cycle / 10);
  const startBranch = ((12 - xunIdx * 2) % 12 + 12) % 12;
  return [BRANCHES[(startBranch + 10) % 12].kor, BRANCHES[(startBranch + 11) % 12].kor];
}

// ================================================================
// 14. 신살 (중복 제거 + 10종)
// ================================================================

export function calcSinsal(
  yearBranchIdx: number, dayBranchIdx: number, dayStemIdx: number,
  allBranchIdxs: number[],
  monthBranchIdx?: number,
  allStemIdxs?: number[],
): Sinsal[] {
  const labels = ["년지", "월지", "일지", "시지"];
  const sinsalMap = new Map<string, Sinsal>();
  const stemLabels = ["년간", "월간", "일간", "시간"];
  const stemsByPillar = allStemIdxs ?? [];

  const addIf = (targetBranch: number, name: string, han: string, type: "길신" | "흉살", desc: string, kw: string[]) => {
    const found: string[] = [];
    allBranchIdxs.forEach((b, i) => { if (b === targetBranch) found.push(labels[i]); });
    if (found.length > 0) {
      const key = `${name}_${targetBranch}`;
      const existing = sinsalMap.get(key);
      if (existing) {
        existing.foundIn = [...new Set([...existing.foundIn, ...found])];
      } else {
        sinsalMap.set(key, { name, han, type, description: desc, keywords: kw, foundIn: found });
      }
    }
  };

  const dohwa = [3,9,6,0];
  addIf(dohwa[samhapGroup(yearBranchIdx)], "도화살", "桃花殺", "흉살", "이성관계·매력·감성", ["매력","이성운","예술"]);
  addIf(dohwa[samhapGroup(dayBranchIdx)], "도화살", "桃花殺", "흉살", "이성관계·매력·감성", ["매력","이성운","예술"]);

  const yeokma = [8,2,11,5];
  addIf(yeokma[samhapGroup(yearBranchIdx)], "역마살", "驛馬殺", "흉살", "이동·변화·활동성", ["이동","변화","해외"]);
  addIf(yeokma[samhapGroup(dayBranchIdx)], "역마살", "驛馬殺", "흉살", "이동·변화·활동성", ["이동","변화","해외"]);

  const hwagae = [4,10,1,7]; // 寅午戌→辰(4) 申子辰→戌(10) 巳酉丑→丑(1) 亥卯未→未(7) — 이전 [10,4]는 인오술·자진신 그룹이 뒤바뀐 오류
  addIf(hwagae[samhapGroup(yearBranchIdx)], "화개살", "華蓋殺", "길신", "학문·예술·종교·고독", ["학문","종교","예술"]);
  addIf(hwagae[samhapGroup(dayBranchIdx)], "화개살", "華蓋殺", "길신", "학문·예술·종교·고독", ["학문","종교","예술"]);

  {
    const branches = CHEONEUL_TABLE[dayStemIdx];
    const found: string[] = [];
    allBranchIdxs.forEach((b, i) => { if (branches.includes(b)) found.push(labels[i]); });
    if (found.length > 0) {
      sinsalMap.set(`천을귀인_${branches.join(",")}`, {
        name: "천을귀인", han: "天乙貴人", type: "길신",
        description: "귀인의 도움·사회적 성공", keywords: ["귀인","도움","인맥"], foundIn: found,
      });
    }
  }

  {
    const mc = MUNCHANG_TABLE[dayStemIdx];
    const found: string[] = [];
    allBranchIdxs.forEach((b, i) => { if (b === mc) found.push(labels[i]); });
    if (found.length > 0) {
      sinsalMap.set(`문창귀인_${mc}`, {
        name: "문창귀인", han: "文昌貴人", type: "길신",
        description: "학업·문필·총명", keywords: ["학문","시험","지적능력"], foundIn: found,
      });
    }
  }

  {
    const yb = YANGIN_TABLE[dayStemIdx];
    const found: string[] = [];
    allBranchIdxs.forEach((b, i) => { if (b === yb) found.push(labels[i]); });
    if (found.length > 0) {
      sinsalMap.set(`양인살_${yb}`, {
        name: "양인살", han: "羊刃殺", type: "흉살",
        description: "강한 성격·의지력·파괴력", keywords: ["강한의지","추진력","사고"], foundIn: found,
      });
    }
  }

  {
    const s = dayStemIdx, b = dayBranchIdx;
    if ((s===6&&b===4)||(s===6&&b===10)||(s===8&&b===4)||(s===4&&b===10)) {
      sinsalMap.set("괴강살_일지", {
        name: "괴강살", han: "魁罡殺", type: "흉살",
        description: "강직·고집·권위", keywords: ["강직","고집","권위"], foundIn: ["일지"],
      });
    }
  }

  {
    const gy = GEUMYEO_TABLE[dayStemIdx];
    const found: string[] = [];
    allBranchIdxs.forEach((b, i) => { if (b === gy) found.push(labels[i]); });
    if (found.length > 0) {
      sinsalMap.set(`금여록_${gy}`, {
        name: "금여록", han: "金輿祿", type: "길신",
        description: "재물·교통·편안함", keywords: ["재물","교통","편안"], foundIn: found,
      });
    }
  }

  {
    const he = HONGEOM_TABLE[dayStemIdx];
    const found: string[] = [];
    allBranchIdxs.forEach((b, i) => { if (b === he) found.push(labels[i]); });
    if (found.length > 0) {
      sinsalMap.set(`홍염살_${he}`, {
        name: "홍염살", han: "紅艷殺", type: "길신",
        description: "매력·이성편·낭만", keywords: ["매력","낭만","인기"], foundIn: found,
      });
    }
  }



  // ── 天德貴人：월지(月支) 기준 고전 표준표 — "정정곤궁, 삼임사신동, 오건갑상, 계간민봉, 병십거을, 자공축경중"
  //   寅→丁 卯→申 辰→壬 巳→辛 午→亥 未→甲 申→癸 酉→寅 戌→丙 亥→乙 子→巳 丑→庚
  //   (천간 후보는 사주 천간과, 지지 후보는 사주 지지와 대조)
  // ── 月德貴人：寅午戌月→丙, 申子辰月→壬, 巳酉丑月→庚, 亥卯未月→甲 (천간만)
  {
    const m = monthBranchIdx ?? -1;
    if (m >= 0) {
      const TENTOKU: Record<number, { stems: number[]; branches: number[] }> = {
        2: { stems: [3], branches: [] },   // 寅月 → 丁
        3: { stems: [], branches: [8] },   // 卯月 → 申
        4: { stems: [8], branches: [] },   // 辰月 → 壬
        5: { stems: [7], branches: [] },   // 巳月 → 辛
        6: { stems: [], branches: [11] },  // 午月 → 亥
        7: { stems: [0], branches: [] },   // 未月 → 甲
        8: { stems: [9], branches: [] },   // 申月 → 癸
        9: { stems: [], branches: [2] },   // 酉月 → 寅
        10: { stems: [2], branches: [] },  // 戌月 → 丙
        11: { stems: [1], branches: [] },  // 亥月 → 乙
        0: { stems: [], branches: [5] },   // 子月 → 巳
        1: { stems: [6], branches: [] },   // 丑月 → 庚
      };
      const WOLTOKU: Record<number, number[]> = {
        2: [2], 6: [2], 10: [2],   // 寅午戌月 → 丙
        8: [8], 0: [8], 4: [8],    // 申子辰月 → 壬
        5: [6], 9: [6], 1: [6],    // 巳酉丑月 → 庚
        11: [0], 3: [0], 7: [0],   // 亥卯未月 → 甲
      };
      const tt = TENTOKU[m];
      if (tt) {
        const found: string[] = [];
        stemsByPillar.forEach((s, i) => { if (tt.stems.includes(s)) found.push(stemLabels[i]); });
        allBranchIdxs.forEach((b, i) => { if (tt.branches.includes(b)) found.push(labels[i]); });
        if (found.length > 0) {
          sinsalMap.set("천덕귀인", {
            name: "천덕귀인", han: "天德貴人", type: "길신",
            description: "하늘의 덕으로 화를 복으로 바꿈", keywords: ["덕","화복전환","구원"], foundIn: found,
          });
        }
      }
      const wantW = WOLTOKU[m] ?? [];
      if (wantW.length) {
        const foundW: string[] = [];
        stemsByPillar.forEach((s, i) => { if (wantW.includes(s)) foundW.push(stemLabels[i]); });
        if (foundW.length > 0) {
          sinsalMap.set("월덕귀인", {
            name: "월덕귀인", han: "月德貴人", type: "길신",
            description: "달의 덕으로 부드러운 귀인운", keywords: ["부드러운귀인","덕","보호"], foundIn: foundW,
          });
        }
      }
    }
  }

  return [...sinsalMap.values()];
}

export function analyzeElements(yearP: Pillar, monthP: Pillar, dayP: Pillar, hourP: Pillar | null): ElementCount {
  const count: ElementCount = { 목:0, 화:0, 토:0, 금:0, 수:0 };
  const pillars = [yearP, monthP, dayP];
  if (hourP) pillars.push(hourP);
  for (const p of pillars) { count[p.stem.element]++; count[p.branch.element]++; }
  return count;
}

export function analyzeElementStrength(elementCount: ElementCount, monthBranchElement: Element): ElementStrength[] {
  const elements: Element[] = ["목","화","토","금","수"];
  const weights = SEASON_WEIGHT[monthBranchElement];

  return elements.map(elem => {
    const count = elementCount[elem];
    const seasonWeight = weights[elem];
    const totalScore = count * 10 + seasonWeight;

    let status: "왕" | "상" | "휴" | "수" | "사";
    if (totalScore >= 40) status = "왕";
    else if (totalScore >= 25) status = "상";
    else if (totalScore >= 15) status = "휴";
    else if (totalScore >= 8) status = "수";
    else status = "사";

    return { element: elem, count, seasonWeight, totalScore, status };
  });
}

// ================================================================
// 16. 격국 판정
// ================================================================

export function determineGyeokGuk(
  monthBranchIdx: number, dayMasterIdx: number, monthStemIdx: number, allStemIdxs: number[],
): GyeokGukResult | null {
  const bonGiIdx = BRANCHES[monthBranchIdx].hiddenStems[0];
  const bonGiTenGod = getTenGod(dayMasterIdx, bonGiIdx);

  const gyeokMap: Record<string, string> = {
    "정관": "정관격", "편관": "편관격", "정재": "정재격", "편재": "편재격",
    "식신": "식신격", "상관": "상관격", "정인": "정인격", "편인": "편인격",
    "비견": "건록격", "겁재": "양인격",
  };

  const gyeokName = gyeokMap[bonGiTenGod.name];
  if (!gyeokName) return null;

  const data = GYEOKGUK_DATA[gyeokName];
  if (!data) return null;

  return { name: gyeokName, han: data.han, category: data.category, description: data.description, career: data.career, personality: data.personality };
}

// ================================================================
// 17. 입력 검증
// ================================================================

const MAX_DAYS = [0,31,28,31,30,31,30,31,31,30,31,30,31];
function isLeapYear(y: number): boolean { return (y%4===0&&y%100!==0)||y%400===0; }

function validateInput(year: number, month: number, day: number, hour: number | null, gender: Gender): void {
  if (!Number.isInteger(year) || year < 1900 || year > 2100) throw new RangeError(`출생 연도 오류: ${year}`);
  if (!Number.isInteger(month) || month < 1 || month > 12) throw new RangeError(`출생 월 오류: ${month}`);
  const maxDay = month === 2 && isLeapYear(year) ? 29 : MAX_DAYS[month];
  if (!Number.isInteger(day) || day < 1 || day > maxDay) throw new RangeError(`출생 일 오류: ${day} (${year}년 ${month}월 1~${maxDay}일)`);
  if (hour !== null && (!Number.isInteger(hour) || hour < 0 || hour > 23)) throw new RangeError(`출생 시 오류: ${hour}`);
  if (gender !== "남" && gender !== "여") throw new TypeError(`성별 오류: "${gender}"`);
}

// ================================================================
// 18. 메인 함수
// ================================================================

/**
 * 사주 엔진 계산 정확도 버전.
 * v2 = 2026-09-13 수정판: 월간 五虎遁 범용 공식(子月·丑월 오차 수정),
 *       겨울 절기 연도 보정, 丑 지장간 본기(己) 순서, 음양 극성 반영 격국 판정.
 * 이 값이 없거나 다른 사주 페이로드는 "수정 전 오염 데이터"로 간주해 재계산한다.
 */
export const SAJU_ENGINE_VERSION = 2;

export function calculateSaju(
  year: number, month: number, day: number,
  hour: number | null, gender: Gender,
): SajuResult {
  validateInput(year, month, day, hour, gender);
  const h = hour ?? 12;

  const yearP = calcYearPillar(year, month, day, h);
  const monthP = calcMonthPillar(year, month, day, h);
  const dayP = calcDayPillar(year, month, day, h);
  const hourP = hour !== null ? calcHourPillar(dayP.stemIndex, hour) : null;
  const dayMaster = dayP.stem;

  const tenGods = {
    yearStem: getTenGod(dayP.stemIndex, yearP.stemIndex),
    monthStem: getTenGod(dayP.stemIndex, monthP.stemIndex),
    hourStem: hourP ? getTenGod(dayP.stemIndex, hourP.stemIndex) : null,
  };

  const twelveStages = {
    year: getTwelveStage(dayP.stemIndex, yearP.branchIndex),
    month: getTwelveStage(dayP.stemIndex, monthP.branchIndex),
    day: getTwelveStage(dayP.stemIndex, dayP.branchIndex),
    hour: hourP ? getTwelveStage(dayP.stemIndex, hourP.branchIndex) : null,
  };

  const nayin = {
    year: getNayin(yearP.stemIndex, yearP.branchIndex),
    month: getNayin(monthP.stemIndex, monthP.branchIndex),
    day: getNayin(dayP.stemIndex, dayP.branchIndex),
    hour: hourP ? getNayin(hourP.stemIndex, hourP.branchIndex) : null,
  };

  const allBranches = [yearP.branchIndex, monthP.branchIndex, dayP.branchIndex];
  const branchPositions = ["년지","월지","일지"];
  if (hourP) { allBranches.push(hourP.branchIndex); branchPositions.push("시지"); }
  const branchRelations = analyzeBranchRelations(allBranches, branchPositions);

  const allStems = [yearP.stemIndex, monthP.stemIndex, dayP.stemIndex];
  const stemPositions = ["년간","월간","일간"];
  if (hourP) { allStems.push(hourP.stemIndex); stemPositions.push("시간"); }
  const stemRelations = analyzeStemRelations(allStems, stemPositions);

  const hiddenStems = {
    year: analyzeHiddenStems(yearP.branchIndex, dayP.stemIndex),
    month: analyzeHiddenStems(monthP.branchIndex, dayP.stemIndex),
    day: analyzeHiddenStems(dayP.branchIndex, dayP.stemIndex),
    hour: hourP ? analyzeHiddenStems(hourP.branchIndex, dayP.stemIndex) : null,
  };

  const majorLuck = calcMajorLuck(yearP.stemIndex, monthP.stemIndex, monthP.branchIndex, dayP.stemIndex, gender, year, month, day, h);
  const voidBranches = calcVoidBranches(dayP.stemIndex, dayP.branchIndex);
  const sinsal = calcSinsal(yearP.branchIndex, dayP.branchIndex, dayP.stemIndex, allBranches, monthP.branchIndex, allStems);
  const elementCount = analyzeElements(yearP, monthP, dayP, hourP);
  const elementStrength = analyzeElementStrength(elementCount, monthP.branch.element);
  const gyeokGuk = determineGyeokGuk(monthP.branchIndex, dayP.stemIndex, monthP.stemIndex, allStems);
  const lunarDate = solarToLunar(year, month, day);

  const interpretation = {
    dayMaster: STEM_INTERPRETATIONS[dayMaster.kor] || { symbol:"", image:"", personality:"", strength:"", weakness:"" },
    yearBranch: BRANCH_INTERPRETATIONS[yearP.branch.kor] || { animal:"", season:"", time:"", direction:"", personality:"", keywords:[] },
    monthBranch: BRANCH_INTERPRETATIONS[monthP.branch.kor] || { animal:"", season:"", time:"", direction:"", personality:"", keywords:[] },
    dayBranch: BRANCH_INTERPRETATIONS[dayP.branch.kor] || { animal:"", season:"", time:"", direction:"", personality:"", keywords:[] },
    hourBranch: hourP ? (BRANCH_INTERPRETATIONS[hourP.branch.kor] || null) : null,
  };

  return {
    yearPillar: yearP, monthPillar: monthP, dayPillar: dayP, hourPillar: hourP,
    dayMaster, tenGods, twelveStages, nayin,
    branchRelations, stemRelations, hiddenStems,
    majorLuck, voidBranches, sinsal,
    elementCount, elementStrength, gyeokGuk,
    lunarDate, solarDate: { year, month, day, isLeapMonth: false },
    engineVersion: SAJU_ENGINE_VERSION,
    interpretation,
  };
}

// ================================================================
// 19. 세운
// ================================================================

export function calcYearlyLuck(year: number, dayMasterIdx: number): YearlyLuck {
  const si = ((year - 4) % 10 + 10) % 10;
  const bi = ((year - 4) % 12 + 12) % 12;
  return { year, stem: STEMS[si], branch: BRANCHES[bi], tenGod: getTenGod(dayMasterIdx, si), twelveStage: getTwelveStage(dayMasterIdx, bi) };
}

export function calcYearlyLuckRange(fromYear: number, toYear: number, dayMasterIdx: number): YearlyLuck[] {
  const result: YearlyLuck[] = [];
  for (let y = fromYear; y <= toYear; y++) result.push(calcYearlyLuck(y, dayMasterIdx));
  return result;
}

// ================================================================
// 20. 포맷터
// ================================================================

export function formatPillar(p: Pillar): string {
  return `${p.stem.han}${p.branch.han}(${p.stem.kor}${p.branch.kor})`;
}

export function formatSaju(r: SajuResult): string {
  const lines: string[] = [];
  const sep = "─".repeat(65);

  lines.push(sep);
  lines.push("  사주팔자 종합 분석 결과");
  lines.push(sep);

  lines.push(`  음력 : ${r.lunarDate.year}년 ${r.lunarDate.month}월 ${r.lunarDate.day}일${r.lunarDate.isLeapMonth ? " (윤달)" : ""}`);

  const pillars = [
    { label: "년주", p: r.yearPillar, tg: r.tenGods.yearStem, ts: r.twelveStages.year, nayin: r.nayin.year },
    { label: "월주", p: r.monthPillar, tg: r.tenGods.monthStem, ts: r.twelveStages.month, nayin: r.nayin.month },
    { label: "일주", p: r.dayPillar, tg: { name: `일간(${r.dayMaster.kor})`, han: r.dayMaster.han, category: "", description: "", keywords: [] }, ts: r.twelveStages.day, nayin: r.nayin.day },
  ];
  if (r.hourPillar && r.twelveStages.hour && r.nayin.hour) {
    pillars.push({ label: "시주", p: r.hourPillar, tg: r.tenGods.hourStem!, ts: r.twelveStages.hour, nayin: r.nayin.hour });
  }

  for (const item of pillars) {
    lines.push(`  ${item.label} : ${formatPillar(item.p)}  [십성: ${item.tg.name}]  [운성: ${item.ts.stage}]  [납음: ${item.nayin.label}]`);
  }
  if (!r.hourPillar) lines.push("  시주 : (시간 미상)");

  lines.push("");
  lines.push(`  공망 : ${r.voidBranches.join(", ")}`);

  lines.push("");
  const ec = r.elementCount;
  lines.push(`  오행 : 목(${ec.목}) 화(${ec.화}) 토(${ec.토}) 금(${ec.금}) 수(${ec.수})`);

  lines.push("");
  lines.push("  [오행 강약]");
  for (const es of r.elementStrength) {
    const bar = "█".repeat(Math.min(10, Math.round(es.totalScore / 5)));
    lines.push(`    ${es.element} : ${bar} ${es.status} (점수:${es.totalScore})`);
  }

  if (r.gyeokGuk) {
    lines.push("");
    lines.push(`  격국 : ${r.gyeokGuk.name}(${r.gyeokGuk.han}) [${r.gyeokGuk.category}]`);
    lines.push(`    ${r.gyeokGuk.description}`);
    lines.push(`    적성: ${r.gyeokGuk.career}`);
  }

  lines.push("");
  lines.push("  [지장간 십성]");
  const hsLabels = ["년지","월지","일지","시지"];
  const hsData = [r.hiddenStems.year, r.hiddenStems.month, r.hiddenStems.day, r.hiddenStems.hour];
  hsData.forEach((hs, i) => {
    if (!hs) return;
    const items = hs.map(h => `${h.stem.kor}(${h.tenGod.name}/${h.type})`).join("·");
    lines.push(`    ${hsLabels[i]} : ${items}`);
  });

  if (r.stemRelations.length > 0) {
    lines.push("");
    lines.push("  [천간 관계]");
    for (const rel of r.stemRelations) {
      const tag = rel.category === "합" ? "◎" : "╳";
      lines.push(`    ${tag} ${rel.description}  (${rel.positions.join(", ")})`);
    }
  }

  if (r.branchRelations.length > 0) {
    lines.push("");
    lines.push("  [지지 관계]");
    for (const rel of r.branchRelations) {
      const tag = rel.category === "합" ? "◎" : rel.category === "충" ? "╳" : "◇";
      lines.push(`    ${tag} ${rel.description}  (${rel.positions.join(", ")})`);
    }
  }

  lines.push("");
  lines.push("  [대운]");
  for (const d of r.majorLuck) {
    lines.push(`    ${String(d.order).padStart(2)}운  ${d.startAge}~${d.endAge}세  ${formatPillar(d.pillar)}  ${d.tenGod.name}  [${d.twelveStage.stage}]`);
  }

  if (r.sinsal.length > 0) {
    lines.push("");
    lines.push("  [신살]");
    for (const s of r.sinsal) {
      const tag = s.type === "길신" ? "★" : "▲";
      lines.push(`    ${tag} ${s.name}(${s.han}) — ${s.foundIn.join(",")}  ${s.description}`);
    }
  }

  lines.push("");
  lines.push("  [일간 해석]");
  const di = r.interpretation.dayMaster;
  lines.push(`    ${r.dayMaster.kor}(${r.dayMaster.han}) = ${di.symbol}`);
  lines.push(`    ${di.image}`);
  lines.push(`    성격: ${di.personality}`);
  lines.push(`    강점: ${di.strength}`);
  lines.push(`    약점: ${di.weakness}`);

  lines.push("");
  lines.push("  [지지 해석]");
  const biLabels = ["년지","월지","일지","시지"];
  const biData = [r.interpretation.yearBranch, r.interpretation.monthBranch, r.interpretation.dayBranch, r.interpretation.hourBranch];
  biData.forEach((bi, i) => {
    if (!bi) return;
    lines.push(`    ${biLabels[i]}(${bi.animal}) : ${bi.personality} [${bi.keywords.join(",")}]`);
  });

  lines.push(sep);
  return lines.join("\n");
}