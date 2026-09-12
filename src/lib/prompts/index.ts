/**
 * index.ts — プランレジストリ + productId マッピングの単一ソース
 *
 * すべての API はこのファイル経由でプラン定義を取得する。
 * productId（catalog.ts の PRODUCTS id）→ planId の対応もここで完結する。
 */
import type { Chapter, PlanId } from "./types";
import { SYSTEM_ROLE_BASE, OUTPUT_RULES_BASE, PRODUCT_CONTEXT } from "./shared";
import { LIGHT_CHAPTERS } from "./light";
import { STANDARD_CHAPTERS } from "./standard";
import { PREMIUM_CHAPTERS } from "./premium";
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
  temperature: number;
  gptModel: string;
  /** plan が2人分のデータ（compat）を必要とするか */
  needsCompat: boolean;
  /** plan が月カレンダー／年カレンダーを必要とするか */
  needsMonthCalendar: boolean;
  needsYearCalendar: boolean;
}

function plan(
  id: PlanId,
  name: string,
  nameJa: string,
  description: string,
  chapters: Chapter[],
  opts: { model?: string; tokens?: number; needsCompat?: boolean; needsMonthCalendar?: boolean; needsYearCalendar?: boolean } = {}
): PlanPrompt {
  return {
    id,
    name,
    nameJa,
    description,
    systemRole: SYSTEM_ROLE_BASE,
    outputRules: OUTPUT_RULES_BASE,
    context: PRODUCT_CONTEXT[id],
    chapters,
    maxTokensPerChapter: opts.tokens ?? 2400,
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
  premium: plan("premium", "プレミアム四柱鑑定", "プレミアム四柱鑑定（24章構成）",
    "大運・神殺・格局・干支関係を含む全データを活用した最高精度鑑定", PREMIUM_CHAPTERS,
    { model: "gpt-4o", tokens: 3200 }),
  full: plan("full", "フルパッケージ鑑定", "フルパッケージ鑑定（24章・最大構成）",
    "当サイトのすべての分析を含む最上位の完全鑑定", PREMIUM_CHAPTERS,
    { model: "gpt-4o", tokens: 3800 }),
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
  type YearlyLuckItem,
} from "./shared";
