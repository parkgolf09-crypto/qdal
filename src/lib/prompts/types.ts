// ================================================================
// 사주 프롬프트 시스템 타입 정의 (일본어 전용 서비스)
// ================================================================

/** 상품 플랜 ID (product-mapping.ts의 8개 상품과 1:1 대응) */
export type PlanId =
  | "light"
  | "standard"
  | "premium"
  | "full"
  | "compatibility"
  | "business"
  | "monthly"
  | "yearly";

/** 챕터 1개 정의 — 4단 구조 instruction + 품질 검증용 필수 인용 데이터 */
export interface Chapter {
  id: string;
  title: string;
  /** 4단 구조: ①데이터 인용 지시 → ②해석 관점 → ③구성 → ④품질 기준 */
  instruction: string;
  /** 분량 목표 (일본어 문자 수 표기, 사람이 읽는 안내용) */
  wordCount: string;
  /** 이 챕터가 반드시 명식 데이터에서 인용해야 할 일본어 키워드 (QC 재시도용) */
  requiredEvidence: string[];
  /** 출력 형식 지시 (표/리스트/스코어 등) */
  outputFormat: string[];
  /** 이 챕터에서 하지 말아야 할 것 */
  forbidden: string[];
}

/** 월간 플랜용: 특정 월의 하루별 간지 캘린더 */
export interface MonthDayEntry {
  date: string; // "9/1" 형식
  pillar: string; // 日柱の干支 (예: 甲子)
  tenGod: string; // 일간 대비 십성 (일본어)
  star: string; // 十二運星 (일본어)
}

/** 연간 플랜용: 특정 연도의 월별 간지 */
export interface YearMonthEntry {
  month: number;
  pillar: string; // 月柱の干支
  tenGod: string; // 일간 대비 십성
}

/** 원국 → GPT 전달용 데이터 블록 (모든 값은 일본어로 변환 완료) */
export interface SajuDataBlock {
  birthInfo: {
    year: number;
    month: number;
    day: number;
    hour: string; // "14時（未の刻）" 또는 "時間不明"
    gender: string; // 男性 / 女性
    lunarDate: string; // "1990年5月15日（旧暦）"
    age: number; // 만 나이 (GPT가 이름·연령대에 맞는 말투 조절용)
    ageGroup: string; // "30代" 등
    isMinor: boolean; // 18세 미만 → 연애·이성 표현 금지 규칙의 판단 근거
  };
  pillars: {
    year: PillarView;
    month: PillarView;
    day: PillarView;
    hour: PillarView | null;
  };
  dayMaster: {
    stem: string; // 甲（こう／きのえ）
    element: string; // 木（もく）
    yinYang: string; // 陽（よう）
    season: string; // 生まれ季節
    strength: string; // 身強 / 身弱 / 中和 등
    strengthScore: number;
    strengthRatio: number;
    strengthEvidences: string[];
  };
  tenGods: {
    yearStem: string;
    monthStem: string;
    hourStem: string | null;
    summary: string;
  };
  twelveStages: { year: string; month: string; day: string; hour: string | null };
  nayin: { year: string; month: string; day: string; hour: string | null };
  elementBalance: {
    distribution: { element: string; count: number }[];
    strengths: { element: string; status: string; score: number }[];
    strongest: string;
    weakest: string;
  };
  hiddenStems: {
    year: string[];
    month: string[];
    day: string[];
    hour: string[] | null;
  };
  relations: {
    stemRelations: string[];
    branchRelations: string[];
  };
  sinsal: { name: string; type: string; position: string; description: string }[];
  gyeokGuk: { name: string; category: string; description: string; career: string } | null;
  yongSin: {
    element: string;
    method: string;
    reason: string;
    presence: string;
    heeSin: string[];
    giSin: string[];
    confidence: number;
    guide: { direction: string; colors: string[]; numbers: string[]; careers: string[] };
  } | null;
  majorLuck: {
    order: number;
    ageRange: string;
    yearRange: string;
    pillar: string;
    tenGod: string;
    twelveStage: string;
    isCurrent?: boolean;
  }[];
  yearlyLuck: { year: number; pillar: string; tenGod: string; twelveStage: string }[];
  voidBranches: string[];
  /** 월간 플랜 전용 */
  monthCalendar?: { targetYear: number; targetMonth: number; monthPillar: string; days: MonthDayEntry[] };
  /** 연간 플랜 전용 */
  yearCalendar?: { targetYear: number; yearPillar: string; months: YearMonthEntry[] };
  /** 프리미엄 플랜 전용: 자미두수 (출생 시간이 있을 때만 계산됨) — 2026-09-15 추가 */
  ziwei?: {
    available: boolean;
    /** 시간 미상 등으로 계산 불가时の理由 (일본어) */
    unavailableReason?: string;
    lunarDate: string; // "1990年5月15日（旧暦）"
    directionLabel: string; // 陽男・陰男 등
    lifePalace: { branch: string; ganzhi: string }; // 명궁 위치·간지
    bodyPalace: { branch: string };
    fiveElementJu: string; // 水二局 등 (읽기 가나 포함)
    ziweiStar: string; // 자미성 안착 궁의 지지
    /** 12궁 배치 — 주성이 있는 궁만 (일본어 판독 포함) */
    palaces: { palace: string; branch: string; isLife: boolean; stars: string[] }[];
    /** 생년사화 — 생년간 → [화록, 화권, 화과, 화기] 각 주성명 */
    siHua: { riku: string; ken: string; ka: string; ki: string };
    /** 대한 (상위 6개) */
    majorLuck: { ageRange: string; palace: string; stars: string[] }[];
  };
}

export interface PillarView {
  stem: string; // 甲（きのえ）
  branch: string; // 子（ね）
  tenGod: string; // 正財（せいざい） ※日柱は「日主（にっしゅ）」
  twelveStage: string;
  nayin: string;
}

/** 궁합 플랜용 데이터 블록 */
export interface CompatDataBlock {
  person1: SajuDataBlock & { label: string };
  person2: SajuDataBlock & { label: string };
  comparison: {
    dayStemRelation: string;
    dayBranchRelation: string;
    stemRelations: string[];
    branchRelations: string[];
    elementComplement: string;
    tenGodRelation: string;
  };
  engine: {
    score: number;
    ratio: number;
    grade: string;
    strengths: string[];
    weaknesses: string[];
    advice: string;
  } | null;
}

/** 챕터 실행 결과 */
export interface ChapterResult {
  chapterId: string;
  chapterTitle: string;
  content: string;
  tokensUsed: number;
}

/** 전체 리포트 결과 */
export interface ReportResult {
  planId: PlanId;
  planName: string;
  chapters: ChapterResult[];
  totalTokensUsed: number;
  /** 비용 계산용 입·출력 토큰 분리 (2026-09) */
  inputTokens: number;
  outputTokens: number;
  totalPages: number;
  generatedAt: string;
  /**
   * 발행은 허용했지만 남은 문체 지적 (2026-10-12).
   * 사실·정합성 오류가 아니면 리포트를 중단하지 않고 경고만 기록한다.
   */
  warnings?: string[];
  /** 슬라이스 모드: 이번 호출에서 생성된 챕터 범위와 다음 슬라이스 상태 */
  sliceResult?: ReportSliceResult;
}

/** 분할 생성 입력 상태 — 클라이언트가 다음 슬라이스 요청에 그대로 돌려보낸다 */
export interface ReportSliceState {
  /** 다음에 생성할 챕터 인덱스 (0-based) */
  startIndex: number;
  /** 직전 배치의 요약 — 챕터 간 연속성 유지용 */
  priorSummary: string;
  /** 「明日から」사용 횟수 누적 (전체 리포트 3회 제한) */
  ashitaKaraUsed: number;
  /** 이번 호출에서 생성할 최대 챕터 수 */
  maxChapters: number;
}

/** 분할 생성 결과 상태 */
export interface ReportSliceResult {
  /** 다음에 생성할 챕터 인덱스 */
  startIndex: number;
  /** 전체 챕터 생성 완료 여부 */
  done: boolean;
  priorSummary: string;
  ashitaKaraUsed: number;
}

/** gpt-service 입력 */
export interface GenerateReportInput {
  apiKey: string;
  planId: PlanId;
  /** 랜딩 상품 카드의 개별 질문 묶음 선택용 productId */
  productId?: string;
  data: SajuDataBlock | CompatDataBlock;
  userName?: string;
  onProgress?: (done: number, total: number, title: string) => void;
  /** 분할 생성 모드 — 지정 시 startIndex부터 maxChapters개만 생성하고 sliceResult 반환 */
  slice?: ReportSliceState;
}
