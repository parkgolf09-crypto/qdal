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
      /(\d{1,2},)?(\d{3})〜(\d{1,2},)?(\d{3,4})文字/,
      (_, ga: string | undefined, a: string, gb: string | undefined, b: string) =>
        `${ga ?? ""}${Math.round(Number((ga ?? "").replace(",", "") + a) * 1.5).toLocaleString("ja-JP")}〜${gb ?? ""}${Math.round(Number((gb ?? "").replace(",", "") + b) * 1.5).toLocaleString("ja-JP")}文字`
    ),
    instruction: `${c.instruction}\n【フルパッケージ特有の上加筆要求】本プランは当サイト最上位の鑑定です。上記の分量目安を満たしたうえで、さらに別の観点から一段深い分析を加えてください。生活の具体例は2つ以上入れ、章末の行動提案は「短期（今月中）」「中期（1年以内）」の2段階で書いてください。`,
  }));
}

const FULL_CHAPTERS = upscaleForFull(PREMIUM_CHAPTERS_FINAL);
import { COMPAT_CHAPTERS } from "./compatibility";
import { BUSINESS_CHAPTERS } from "./business";
import { MONTHLY_CHAPTERS } from "./monthly";
import { YEARLY_CHAPTERS } from "./yearly";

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
  /**
   * 200ページ体制（2026-09-15）: プレミアムのみ true。
   * 各章を「分析パート」「実践パート」の2回のAPI呼び出しに分割して生成し、
   * 単一呼び出しの分量飽和（約1,700字/回）を回避して章あたり約4,000字を安定供給する。
   */
  twoPartChapters?: boolean;
  temperature: number;
  gptModel: string;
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

function plan(
  id: PlanId,
  name: string,
  nameJa: string,
  description: string,
  chapters: Chapter[],
  opts: { model?: string; tokens?: number; needsCompat?: boolean; needsMonthCalendar?: boolean; needsYearCalendar?: boolean; twoPartChapters?: boolean } = {}
): PlanPrompt {
  return {
    id,
    name,
    nameJa,
    description,
    /** 개인화 해석 플랜은「物語」모드 시스템 롤을, 계산표 설명 중심 플랜은 기본 롤을 사용 */
    systemRole: PERSONAL_PLANS.includes(id) ? SYSTEM_ROLE_PERSONAL : SYSTEM_ROLE_BASE,
    outputRules: id === "monthly" ? MONTHLY_OUTPUT_RULES : OUTPUT_RULES_BASE,
    context: PRODUCT_CONTEXT[id],
    chapters,
    maxTokensPerChapter: opts.tokens ?? 2400,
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
    "四柱推命の基本から性格・恋愛・仕事・金運・健康まで、20章で分かりやすく解説", LIGHT_CHAPTERS),
  standard: plan("standard", "スタンダード四柱鑑定", "スタンダード四柱鑑定（20章構成）",
    "人生の主要テーマをバランスよく深く分析する総合鑑定", STANDARD_CHAPTERS, { tokens: 2600 }),
  premium: plan("premium", "プレミアム四柱鑑定", "プレミアム四柱鑑定（30章構成・紫微斗数＋実践編付き・約200ページ）",
    "大運・神殺・格局・干支関係＋紫微斗数4章＋実践編2章を含む最高精度鑑定", PREMIUM_CHAPTERS_FINAL,
    // 2026-09-15: 200ページ体制 — 2分割生成（分析/実践）+ パートあたり上限
    { model: "gpt-4o", tokens: 3600, twoPartChapters: true }),
  full: plan("full", "フルパッケージ鑑定", "フルパッケージ鑑定（30章・最大構成・約300ページ）",
    "当サイトのすべての分析を含む最上位の完全鑑定", FULL_CHAPTERS,
    { model: "gpt-4o", tokens: 6400 }),
  compatibility: plan("compatibility", "相性鑑定", "相性鑑定（20章構成）",
    "2人の四柱原局を比較分析する専門鑑定", COMPAT_CHAPTERS,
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

export function getPlan(planId: PlanId): PlanPrompt {
  return PLANS[planId] ?? PLANS.light;
}

export * from "./types";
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
