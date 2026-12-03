/**
 * saju-shared.ts
 * 사주 시스템 공통 타입 + 상수 (3개 파일 통합)
 */

// ================================================================
// 타입 정의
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

// ================================================================
// 천간 · 지지 상수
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
  { index: 1,  han: "丑", kor: "축", element: "토", yinYang: "음", hiddenStems: [5, 9, 7] }, // 표준 지장간: 本氣 己·中氣 癸·餘氣 辛 (saju-engine.ts와 동일하게 유지)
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

// ================================================================
// 오행 관계
// ================================================================

export const PRODUCES: Record<Element, Element> = {
  목: "화", 화: "토", 토: "금", 금: "수", 수: "목",
};

export const CONTROLS: Record<Element, Element> = {
  목: "토", 토: "수", 수: "화", 화: "금", 금: "목",
};

export const ELEMENT_HAN: Record<Element, string> = {
  목: "木", 화: "火", 토: "土", 금: "金", 수: "水",
};

// ================================================================
// 계절 가중치
// ================================================================

export const SEASON_WEIGHT: Record<Element, Record<Element, number>> = {
  목: { 목: 30, 화: 15, 토: 5,  금: 10, 수: 20 },
  화: { 목: 10, 화: 30, 토: 20, 금: 5,  수: 15 },
  토: { 목: 5,  화: 15, 토: 30, 금: 20, 수: 10 },
  금: { 목: 20, 화: 5,  토: 15, 금: 30, 수: 10 },
  수: { 목: 15, 화: 10, 토: 5,  금: 20, 수: 30 },
};

// ================================================================
// 십성 참조 데이터 (통합)
// ================================================================

export const TEN_GOD_INFO: Record<string, {
  han: string;
  category: string;
  description: string;
  keywords: string[];
}> = {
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

// ================================================================
// 12운성 참조 데이터 (통합)
// ================================================================

export const TWELVE_STAGE_DATA: {
  name: string;
  han: string;
  energy: string;
  description: string;
  keywords: string[];
}[] = [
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

// ================================================================
// 장생 위치 · 지장간 타입
// ================================================================

export const SAENG_POSITION: number[] = [11, 6, 2, 9, 2, 9, 5, 0, 8, 3];

export const GEONROK_POS: number[] = [2, 3, 5, 6, 5, 6, 8, 9, 11, 0];
export const JEWANG_POS: number[] =  [3, 4, 6, 7, 6, 7, 9, 10, 0, 1];

export const HIDDEN_STEM_TYPES: ("본기" | "중기" | "여기")[][] = [
  // ※ BRANCHES.hiddenStems는 [本氣, 中氣, 餘氣] 순서로 정규화됨 (丑·辰·未·戌 포함).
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

// ================================================================
// 지지 관계 상수
// ================================================================

export const LUHE_PAIRS: [number, number][] = [
  [0, 1], [2, 11], [3, 10], [4, 9], [5, 8], [6, 7],
];

export const LIUCHONG_PAIRS: [number, number][] = [
  [0, 6], [1, 7], [2, 8], [3, 9], [4, 10], [5, 11],
];

export const LIUPA_PAIRS: [number, number][] = [
  [0, 9], [1, 4], [2, 11], [3, 6], [5, 8], [7, 10],
];

export const LIUHAI_PAIRS: [number, number][] = [
  [0, 7], [1, 6], [2, 5], [3, 4], [8, 11], [9, 10],
];

export const SANXING_GROUPS: number[][] = [
  [2, 5, 8],   // 寅巳申
  [1, 10, 7],  // 丑戌未
];

export const ZIXING_PAIRS: [number, number][] = [[0, 3]];
export const ZIXING_SELF: number[] = [4, 6, 9, 11];

// ================================================================
// 천간 합·충 상수
// ================================================================

export const STEM_COMBOS: {
  pair: [number, number];
  resultElement: Element;
  label: string;
}[] = [
  { pair: [0, 5], resultElement: "토", label: "갑기합토(甲己合土)" },
  { pair: [1, 6], resultElement: "금", label: "을경합금(乙庚合金)" },
  { pair: [2, 7], resultElement: "수", label: "병신합수(丙辛合水)" },
  { pair: [3, 8], resultElement: "목", label: "정임합목(丁壬合木)" },
  { pair: [4, 9], resultElement: "화", label: "무계합화(戊癸合火)" },
];

export const STEM_CONFLICTS: [number, number][] = [
  [0, 6], // 갑경충
  [1, 7], // 을신충
  [2, 8], // 병임충
  [3, 9], // 정계충
];

// ================================================================
// 신살 테이블
// ================================================================

export const CHEONEUL_TABLE: number[][] = [
  [1, 7], [0, 8], [11, 9], [11, 9], [1, 7],
  [0, 8], [1, 7], [2, 6], [3, 5], [3, 5],
];

export const MUNCHANG_TABLE: number[] = [5, 6, 8, 9, 8, 9, 11, 0, 2, 3];
export const YANGIN_TABLE: number[] = [3, 2, 6, 5, 6, 5, 9, 8, 0, 11];
// 금여록 — 일간 기준(건록 앞 두 번째 지지). saju-engine.ts와 동일 표.
export const GEUMYEO_TABLE: number[] = [4, 5, 7, 8, 7, 8, 10, 11, 1, 2];
// 홍염살 — 일간 기준 표준표. saju-engine.ts와 동일.
export const HONGEOM_TABLE: number[] = [6, 6, 2, 7, 4, 4, 10, 9, 0, 8];

// ================================================================
// 납음오행 (수정된 데이터)
// ================================================================

export const NAYIN_ELEMENTS: Element[] = [
  "금","금","화","화","목","목","토","토","금","금",
  "화","화","수","수","토","토","금","금","목","목",
  "수","수","토","토","화","화","목","목","수","수",
  "금","금","화","화","목","목","토","토","금","금",
  "화","화","수","수","토","토","금","금","목","목",
  "수","수","토","토","화","화","목","목","수","수",
];

/** 수정된 납음 라벨 (60갑자 표준 순서 — saju-engine과 동일) */
export const NAYIN_LABELS: string[] = [
  "해중금","해중금","로중화","로중화","대림목","대림목","로방토","로방토","검봉금","검봉금",
  "산두화","산두화","감하수","감하수","성두토","성두토","백랍금","백랍금","양류목","양류목",
  "천하수","천하수","옥상토","옥상토","벽력화","벽력화","송백목","송백목","장류수","장류수",
  "사석금","사석금","산하화","산하화","평지목","평지목","벽상토","벽상토","금박금","금박금",
  "복등화","복등화","천하수","천하수","대역토","대역토","채환금","채환금","상자목","상자목",
  "대계수","대계수","사중토","사중토","천상화","천상화","석류목","석류목","대해수","대해수",
];

export const NAYIN_HANJA: string[] = [
  "海中金","海中金","爐中火","爐中火","大林木","大林木","路傍土","路傍土","劍鋒金","劍鋒金",
  "山頭火","山頭火","澗下水","澗下水","城頭土","城頭土","白蠟金","白蠟金","楊柳木","楊柳木",
  "泉中水","泉中水","屋上土","屋上土","霹靂火","霹靂火","松柏木","松柏木","長流水","長流水",
  "砂中金","砂中金","山下火","山下火","平地木","平地木","壁上土","壁上土","金箔金","金箔金",
  "覆燈火","覆燈火","天河水","天河水","大驛土","大驛土","釵釧金","釵釧金","桑柘木","桑柘木",
  "大溪水","大溪水","沙中土","沙中土","天上火","天上火","石榴木","石榴木","大海水","大海水",
];

// ================================================================
// 격국 참조 데이터
// ================================================================

export const GYEOKGUK_DATA: Record<string, {
  han: string;
  category: string;
  description: string;
  career: string;
  personality: string;
}> = {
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
// 천간 해석 데이터
// ================================================================

export const STEM_INTERPRETATIONS: Record<string, {
  symbol: string;
  image: string;
  personality: string;
  strength: string;
  weakness: string;
}> = {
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

// ================================================================
// 지지 해석 데이터
// ================================================================

export const BRANCH_INTERPRETATIONS: Record<string, {
  animal: string;
  season: string;
  time: string;
  direction: string;
  personality: string;
  keywords: string[];
}> = {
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

// ================================================================
// 유틸리티 함수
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

export function getTwelveStage(dayMasterIdx: number, branchIdx: number): TwelveStageInfo {
  const saengPos = SAENG_POSITION[dayMasterIdx];
  const isYang = STEMS[dayMasterIdx].yinYang === "양";

  const stageIdx = isYang
    ? ((branchIdx - saengPos) % 12 + 12) % 12
    : ((saengPos - branchIdx) % 12 + 12) % 12;

  const data = TWELVE_STAGE_DATA[stageIdx];
  return {
    stage: data.name,
    han: data.han,
    energy: data.energy,
    description: data.description,
    keywords: data.keywords,
  };
}

export function samhapGroup(branch: number): number {
  const map: Record<number, number> = {
    2: 0, 6: 0, 10: 0,  // 인오술 → 화
    0: 1, 4: 1, 8: 1,   // 자진신 → 수
    5: 2, 9: 2, 1: 2,   // 사유축 → 금
    11: 3, 3: 3, 7: 3,  // 해묘미 → 목
  };
  return map[branch];
}