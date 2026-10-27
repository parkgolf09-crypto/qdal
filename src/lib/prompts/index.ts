/**
 * index.ts — プランレジストリ + productId マッピングの単一ソース
 *
 * すべての API はこのファイル経由でプラン定義を取得する。
 * productId（catalog.ts の PRODUCTS id）→ planId の対応もここで完結する。
 */
import type { Chapter, PlanId } from "./types";
import { LIGHT_CHAPTERS } from "./light";
import { STANDARD_CHAPTERS } from "./standard";
import { PREMIUM_CHAPTERS_FINAL } from "./premium";
import { SYSTEM_ROLE_BASE, SYSTEM_ROLE_PERSONAL, OUTPUT_RULES_BASE, PRODUCT_CONTEXT } from "./shared";

/**
 * フルパッケージ用: プレミアムの24章を継承しつつ、
 *  - 分量目安を約1.5倍に拡張
 *  - 「最上位プランの掘り下げ指示」を各章に追加
 * これにより premium（¥13,800）と full（¥19,800）が同じ出力になる問題を防ぐ。
 */
function upscaleForFull(chapters: Chapter[]): Chapter[] {
  return chapters.map((c) => ({
    ...c,
    // 2026-09-15: 3桁区切り（2,400等）にも対応した分量スケール（1.5倍）
    wordCount: c.wordCount.replace(
      /([\d,]+)〜([\d,]+)文字/,
      (_, a: string, b: string) => `${Math.round(Number(a.replace(/,/g, "")) * 1.5)}〜${Math.round(Number(b.replace(/,/g, "")) * 1.5)}文字`
    ),
    // 販売カードの「歳運5年分」を実出力で満たすため、歳運章だけは対象範囲を広げる
    // （データブロックにもフルプランは対象年から5年分の歳運が入る）
    instruction: `${c.instruction}\n【フルパッケージ特有の上加筆要求】本プランは当サイト最上位の鑑定です。上記の分量目安を満たしたうえで、さらに別の観点から一段深い分析を加えてください。生活の具体例は2つ以上入れ、章末の行動提案は「短期（今月中）」「中期（1年以内）」の2段階で書いてください。${c.title.includes("歳運") ? `\n【フルパッケージ固有の歳運範囲】歳運データは対象年から5年分（対象年・+1年・+2年・+3年・+4年）提供されます。今年・来年の2年だけでなく5年すべての干支・十神・十二運星を引用し、各年のテーマと優先順位を年ごとに分けて書いてください。` : ""}`,
  }));
}

const FULL_CHAPTERS = upscaleForFull(PREMIUM_CHAPTERS_FINAL);
import { COMPAT_CHAPTERS } from "./compatibility";
import { BUSINESS_CHAPTERS } from "./business";
import { MONTHLY_CHAPTERS } from "./monthly";
import { YEARLY_CHAPTERS } from "./yearly";
import { CUSTOMER_QUESTIONS_BY_PLAN, CUSTOMER_QUESTIONS_BY_PRODUCT, customerQuestionPrompt, customerQuestionPromptForProduct } from "./question-coverage";

/**
 * 페이지 목표 산정 기준 — Premium 저장 PDF 실측값을 고정 기준으로 사용한다.
 * 134,085자 / 199페이지 = 673.79자/페이지.
 * 앞부분(표지·명식·목차·계산 해석) 약 2,500자를 제외하고 챕터 분량을 배정한다.
 * 이 값은 계산만 하며 GPT 테스트 호출을 하지 않는다.
 */
export const MEASURED_CHARS_PER_PAGE = 673.79;
export const PAGE_TARGETS_BY_PLAN = { light: 50, standard: 120, premium: 200, full: 300 } as const;
export const TOTAL_CHARS_BY_PLAN = {
  light: Math.round(PAGE_TARGETS_BY_PLAN.light * MEASURED_CHARS_PER_PAGE),
  standard: Math.round(PAGE_TARGETS_BY_PLAN.standard * MEASURED_CHARS_PER_PAGE),
  premium: Math.round(PAGE_TARGETS_BY_PLAN.premium * MEASURED_CHARS_PER_PAGE),
  full: Math.round(PAGE_TARGETS_BY_PLAN.full * MEASURED_CHARS_PER_PAGE),
} as const;
const FRONT_MATTER_CHARS = 2500;
const CHAPTER_TARGETS_BY_PLAN = {
  light: Math.round((TOTAL_CHARS_BY_PLAN.light - FRONT_MATTER_CHARS) / 20),
  standard: Math.round((TOTAL_CHARS_BY_PLAN.standard - FRONT_MATTER_CHARS) / 20),
  premium: Math.round((TOTAL_CHARS_BY_PLAN.premium - FRONT_MATTER_CHARS) / 30),
  full: Math.round((TOTAL_CHARS_BY_PLAN.full - FRONT_MATTER_CHARS) / 30),
} as const;

export interface PlanPrompt {
  id: PlanId;
  name: string;
  nameJa: string;
  description: string;
  systemRole: string;
  outputRules: string;
  context: string;
  chapters: Chapter[];
  /** チャプター1回あたりの最大トークン */
  maxTokensPerChapter: number;
  /** 저장된 PDF 실측 문자/페이지 비율에서 계산한 발행 목표 */
  targetPages?: number;
  targetTotalChars?: number;
  targetCharsPerChapter?: number;
  /**
   * 200ページ体制（2026-09-15）: プレミアムのみ true。
   * 各章を「分析パート」「実践パート」の2回のAPI呼び出しに分割して生成し、
   * 単一呼び出しの分量飽和（約1,700字/回）を回避して章あたり約4,000字を安定供給する。
   */
  twoPartChapters?: boolean;
  temperature: number;
  gptModel: string;
  /** 구매자가 실제로 묻는 질문의 커버리지 계약 */
  customerQuestions: string[];
  /** 랜딩 상품 카드별로 달라지는 질문 계약 */
  productQuestions: string[];
  /** plan が2人分のデータ（compat）を必要とするか */
  needsCompat: boolean;
  /** plan が月カレンダー／年カレンダーを必要とするか */
  needsMonthCalendar: boolean;
  needsYearCalendar: boolean;
}

/**
 * 月間運勢プラン専用の安全ガードレール。
 * - 運命の断定禁止（可能性・傾向表現）
 * - 未成年（18歳未満）には恋愛・異性表現を使わない（友情・表現力・創作中心）
 * - 疾病・事故・死亡・妊娠・投資収益・合格などを断定しない
 * - 日本語のみ（ハングル・簡体字・空カッコ・内部デバッグ用語の禁止）
 */
const MONTHLY_OUTPUT_RULES = `${OUTPUT_RULES_BASE}

## 月間運勢プラン固有のルール（厳守）

### 表現の原則
- 運命を断定しない。「〜しやすい時期です」「〜を意識するとよいでしょう」の可能性・傾向表現で書く
- 「必ず」「絶対に」「確実に」などの断定語は使わない
- 客の名前と年齢（10代・20代などの年代）を考慮した言葉遣いにする
- 疾病・事故・死亡・妊娠・投資収益・合格・落第などの具体的结果は書かない。
  体調やお金の話は「コンディション」「金銭の流れ」程度の表現に留める
- 成年に達していない客（18歳未満）の場合、恋愛・異性縁の章は
  「友情」「信頼関係」「表現力」「創作活動」の話題に置き換える。
  桃花殺・紅艶殺などの神殺も「人気・魅力・表現力」として前向きに説明する

### 言語の検査
- 出力は日本語のみ。ハングル・簡体字（中国語）・空の括弧「（）」・内部計算用語
  （ kor ・要素コード・デバッグ表記 ）が含まれていてはいけない
- 漢字には必要に応じて読みを添える：丙（ひのえ）・本質・性質・エネルギーの語彙を使い、
  翻訳機で「心」「病」などと誤変換される曖昧な表現を避ける`;

/** 개인화 해석 중심 플랜 — 「その方の物語」시스템 롤 적용 */
const PERSONAL_PLANS: PlanId[] = ["light", "standard", "premium", "full", "business"];

/** 랜딩 상품 카드와 GPT 발행 프롬프트가 서로 다른 상품을 섞지 않도록 하는 상품별 계약. */
const PRODUCT_PROMPT_IDENTITY: Record<string, string> = {
  "saju-light": `【商品カード固有契約：ライト四柱鑑定】\nこの商品は初心者向けの基本鑑定です。性質・人との距離・仕事の環境・お金の習慣を、難しい用語の羅列ではなく生活場面へ翻訳してください。商品質問には一つずつ直接答え、上位プランの大運・紫微斗数・相性分析を混ぜないでください。`,
  "saju-standard": `【商品カード固有契約：スタンダード四柱鑑定】\nこの商品は性格・恋愛・仕事・財運を用神と現在の流れまでつないで読む総合鑑定です。ライトの入門説明を繰り返さず、なぜその選択が合うのか、用神と生活条件を結びつけてください。`,
  "saju-premium": `【商品カード固有契約：プレミアム四柱鑑定】\nこの商品は大運・格局・神殺・合冲刑破害・紫微斗数を使う深層鑑定です。各章は一つの転換条件に絞り、同じ命式値を別章で辞書的に説明し直さず、人生の選択と時期の判断へ進めてください。`,
  "saju-full": `【商品カード固有契約：フルパッケージ四柱鑑定】\nこの商品はプレミアムの深層分析に、短期・中期・長期の人生設計を加えた最上位商品です。分析の繰り返しではなく、時期ごとの優先順位・役割・実行順序を独自に示してください。`,
  "saju-compat": `【商品カード固有契約：四柱相性鑑定】\nこの商品はAさんとBさんの二人分を比較する相性・再会鑑定です。全章でAさんとBさんの双方を扱い、気持ち・連絡速度・お金と役割・衝突後の修復・再会条件・境界のうち該当する領域だけを選んでください。片方の命式を一般論として説明したり、復縁・結婚を断定したりしないでください。`,
  "saju-wealth": `【商品カード固有契約：金運特化鑑定】\nこの商品は収入・支出・契約・副業・転職の判断材料に特化します。五行や財星を説明したら、金銭の流れ・責任・撤退条件へ必ず接続してください。投資利益や成功を保証せず、現実の確認項目を示してください。`,
  "saju-monthly": `【商品カード固有契約：月間運勢鑑定】\nこの商品は対象月の優先順位・決断・休息・対人対応を扱います。日付やカレンダーの実データがある場合だけ具体的な日を引用し、吉凶の羅列ではなく、その日に適した行動と確認事項を書いてください。`,
  "saju-yearly": `【商品カード固有契約：新年運勢鑑定】\nこの商品は一年を四半期と月の流れで読む年間設計です。対象年の実データにない月・年度を創作せず、始める・広げる・整理する時期と準備条件を分けてください。`,
};

function plan(
  id: PlanId,
  name: string,
  nameJa: string,
  description: string,
  chapters: Chapter[],
  opts: { model?: string; tokens?: number; targetPages?: number; targetTotalChars?: number; targetCharsPerChapter?: number; needsCompat?: boolean; needsMonthCalendar?: boolean; needsYearCalendar?: boolean; twoPartChapters?: boolean; productId?: string } = {}
): PlanPrompt {
  return {
    id,
    name,
    nameJa,
    description,
    /** 개인화 해석 플랜은「物語」모드 시스템 롤을, 계산표 설명 중심 플랜은 기본 롤을 사용 */
    systemRole: PERSONAL_PLANS.includes(id) ? SYSTEM_ROLE_PERSONAL : SYSTEM_ROLE_BASE,
    outputRules: id === "monthly" ? MONTHLY_OUTPUT_RULES : OUTPUT_RULES_BASE,
    context: `${PRODUCT_CONTEXT[id]}${opts.productId ? `\n\n${PRODUCT_PROMPT_IDENTITY[opts.productId] ?? ""}` : ""}${customerQuestionPrompt(id)}${opts.productId ? customerQuestionPromptForProduct(opts.productId) : ""}\n\n## 자연스러운 사람 중심 문체\n- 계산값을 먼저 말하고, 그 값이 고객의 실제 장면에서 어떻게 나타나는지 이어서 설명하세요.\n- 모든 장을 같은 결론 문장으로 끝내지 말고, 질문에 답하는 대화체와 구체적인 상황을 사용하세요.\n- 고객의 선택을 대신 결정하거나 재회·결혼·건강·재산 결과를 확정하지 마세요.`,
    chapters,
    customerQuestions: CUSTOMER_QUESTIONS_BY_PLAN[id],
    productQuestions: opts.productId ? (CUSTOMER_QUESTIONS_BY_PRODUCT[opts.productId] ?? []) : [],
    maxTokensPerChapter: opts.tokens ?? 2400,
    targetPages: opts.targetPages,
    targetTotalChars: opts.targetTotalChars,
    targetCharsPerChapter: opts.targetCharsPerChapter,
    twoPartChapters: opts.twoPartChapters ?? false,
    temperature: 0.7,
    gptModel: opts.model ?? "gpt-4o-mini",
    needsCompat: opts.needsCompat ?? false,
    needsMonthCalendar: opts.needsMonthCalendar ?? false,
    needsYearCalendar: opts.needsYearCalendar ?? false,
  };
}

export const PLANS: Record<PlanId, PlanPrompt> = {
  light: plan("light", "ライト四柱鑑定", "ライト四柱鑑定（20章構成）",
    "四柱推命の基本から性格・恋愛・仕事・金運・健康まで、20章で分かりやすく解説", LIGHT_CHAPTERS,
    { targetPages: PAGE_TARGETS_BY_PLAN.light, targetTotalChars: TOTAL_CHARS_BY_PLAN.light, targetCharsPerChapter: CHAPTER_TARGETS_BY_PLAN.light }),
  standard: plan("standard", "スタンダード四柱鑑定", "スタンダード四柱鑑定（20章構成）",
    "人生の主要テーマをバランスよく深く分析する総合鑑定", STANDARD_CHAPTERS,
    { tokens: 4200, targetPages: PAGE_TARGETS_BY_PLAN.standard, targetTotalChars: TOTAL_CHARS_BY_PLAN.standard, targetCharsPerChapter: CHAPTER_TARGETS_BY_PLAN.standard }),
  premium: plan("premium", "プレミアム四柱鑑定", "プレミアム四柱鑑定（30章構成・紫微斗数＋実践編付き・約200ページ）",
    "大運・神殺・格局・干支関係＋紫微斗数4章＋実践編2章を含む最高精度鑑定", PREMIUM_CHAPTERS_FINAL,
    // 2026-09-15: 200ページ体制 — 2分割生成（分析/実践）+ パートあたり上限
    { model: "gpt-4o", tokens: 3600, twoPartChapters: true, targetPages: PAGE_TARGETS_BY_PLAN.premium, targetTotalChars: TOTAL_CHARS_BY_PLAN.premium, targetCharsPerChapter: CHAPTER_TARGETS_BY_PLAN.premium }),
  full: plan("full", "フルパッケージ鑑定", "フルパッケージ鑑定（30章・最大構成・約300ページ）",
    "当サイトのすべての分析を含む最上位の完全鑑定", FULL_CHAPTERS,
    { model: "gpt-4o", tokens: 6400 }),
  compatibility: plan("compatibility", "相性鑑定", "相性鑑定（24章構成・再会編付き）",
    "2人の四柱原局を比較し、恋愛・結婚・衝突・再会まで具体的に読み解く専門鑑定", COMPAT_CHAPTERS,
    { model: "gpt-4o", tokens: 2600, needsCompat: true }),
  business: plan("business", "金運特化鑑定", "金運特化鑑定（20章構成）",
    "お金・ビジネス・投資・キャリアに特化した専門鑑定", BUSINESS_CHAPTERS, { tokens: 2600 }),
  monthly: plan("monthly", "月間運勢鑑定", "月間運勢鑑定（20章構成）",
    "指定月の運勢を日ベースで詳細分析", MONTHLY_CHAPTERS,
    { tokens: 2400, needsMonthCalendar: true }),
  yearly: plan("yearly", "新年運勢鑑定", "新年運勢鑑定（20章構成）",
    "対象年1年間の運勢を月別に詳細分析", YEARLY_CHAPTERS,
    { model: "gpt-4o", tokens: 2600, needsYearCalendar: true }),
};

/** catalog.ts の productId → planId（1:1。未知 ID は light に安全フォールバック） */
export const PRODUCT_PLAN: Record<string, PlanId> = {
  "saju-light": "light",
  "saju-standard": "standard",
  "saju-premium": "premium",
  "saju-full": "full",
  "saju-compat": "compatibility",
  "saju-wealth": "business",
  "saju-monthly": "monthly",
  "saju-yearly": "yearly",
};

export function planIdFromProduct(productId: string): PlanId {
  return PRODUCT_PLAN[productId] ?? "light";
}

export function getPlan(planId: PlanId, productId?: string): PlanPrompt {
  const base = PLANS[planId] ?? PLANS.light;
  // productId는 결제 상품 카드의 고유 계약을 GPT context에 주입하기 위한 런타임 선택값이다.
  // 정적 PLANS 객체를 변형하지 않고, 상품별 질문·제목 계약만 얕게 합친다.
  if (!productId || !PRODUCT_PROMPT_IDENTITY[productId]) return base;
  return {
    ...base,
    context: `${base.context}\n\n${PRODUCT_PROMPT_IDENTITY[productId]}${customerQuestionPromptForProduct(productId)}`,
    productQuestions: CUSTOMER_QUESTIONS_BY_PRODUCT[productId] ?? base.productQuestions,
  };
}

export * from "./types";
export { CUSTOMER_QUESTIONS_BY_PLAN, CUSTOMER_QUESTIONS_BY_PRODUCT, customerQuestionPrompt, customerQuestionPromptForProduct } from "./question-coverage";
export {
  SYSTEM_ROLE_BASE,
  OUTPUT_RULES_BASE,
  PRODUCT_CONTEXT,
  toSajuDataBlock,
  formatSajuDataForGPT,
  formatCompatDataForGPT,
  toCompatComparison,
  buildMonthCalendar,
  buildYearCalendar,
  actionVariantFor,
  ACTION_VARIANTS,
  normalizeSajuNotation,
  type YearlyLuckItem,
} from "./shared";
