/**
 * index.ts — プランレジストリ + productId マッピングの単一ソース
 *
 * すべての API はこのファイル経由でプラン定義を取得する。
 * productId（catalog.ts の PRODUCTS id）→ planId の対応もここで完結する。
 */
import type { Chapter, PlanId } from "./types";
import { ch } from "./chapter";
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

/**
 * フルパッケージ専用の6章。プレミアムの延長ではなく、五年歳運・生業・
 * カスタム総合を独立した章として持たせる（販売カードの約束と一致させる）。
 */
const FULL_EXCLUSIVE_CHAPTERS: Chapter[] = [
  ch("F31", "第三十一章　五年歳運① — 対象年から三年", "2,400〜3,000文字",
    `歳運データの対象年から3年分（各年の干支・十神・十二運星）を必ず引用し、一年ずつ「何を引き受ける年か」「何を断る年か」を分けて書きます。\n【構成】①三年の一覧表 ②対象年の責任の取り方 ③翌年の学び直し ④三年目の専門性 ⑤三年を通した優先順位。各年の数値を本文中に明記し、生活の場面例を年に一つずつ入れてください。`,
    ["歳運", "十神", "十二運星"], ["三年一覧表", "年ごとの行動"], ["根拠のない干支", "断定的な予言"]),
  ch("F32", "第三十二章　五年歳運② — 四年目・五年目と五年計画", "2,200〜2,800文字",
    `歳運データの四年目・五年目を引用し、五年を通した役割の変化をまとめます。\n【構成】①四年目・五年目の干支と十神 ②協働と独立の違い ③五年計画表（期間・目的・決めること・記録すること）④毎年見直す三つの欄。数値はデータブロックの歳運だけを使い、月や年を創作しないでください。`,
    ["歳運", "十神"], ["五年計画表", "年ごとの優先順位"], ["根拠のない干支"]),
  ch("F33", "第三十三章　生業編 — 収入が生まれる構造", "2,400〜3,000文字",
    `原局の十神（年干・月干・時干）と五行分布から、収入の入口を三つに分けます。\n【構成】①収入の型の表（固定・成果・案件）②この命式で強い経路 ③値付けと契約の確認点 ④毎月記録する三つの数字。五行・十神・格局の値を引用し、投資利益や成功を保証しないでください。`,
    ["十神", "五行", "格局"], ["収入の型の表", "契約の確認点"], ["投資助言", "金額の断定"]),
  ch("F34", "第三十四章　生業編 — 役割と協働の設計", "2,000〜2,600文字",
    `現在の大運と次の大運を引用し、仕事の役割分担を設計します。\n【構成】①決める人・確認する人・実行する人の表 ②現在の大運が求める役割 ③次の大運への準備 ④協働を守る三つの約束。大運の年齢・干支・十神を本文に明記してください。`,
    ["大運", "十神"], ["役割分担表", "三つの約束"], ["根拠のない大運"]),
  ch("F35", "第三十五章　カスタム統合 — 三大転機と優先順位", "2,000〜2,600文字",
    `大運と歳運から、これからの三つの節目を提示します。\n【構成】①三つの転機の表（時期・根拠の計算値・起きやすい変化・先に決めること）②各転機の説明 ③優先順位の付け方。時期は必ずデータブロックの大運・歳運から引き、存在しない年を書かないでください。`,
    ["大運", "歳運"], ["三つの転機の表", "優先順位"], ["根拠のない年"]),
  ch("F36", "第三十六章　カスタム統合 — 一年・三年・五年の実行計画", "2,000〜2,600文字",
    `一年・三年・五年の計画を、実行できる単位まで落とします。\n【構成】①一年で決めること ②三年で変えること ③五年で手放すこと ④期間別の表 ⑤四半期の見直し方。歳運の対象年を明記し、根拠のない数値や保証を書かないでください。`,
    ["歳運"], ["期間別の表", "四半期の見直し"], ["根拠のない年", "成果の保証"]),
];

const FULL_CHAPTERS = [...upscaleForFull(PREMIUM_CHAPTERS_FINAL), ...FULL_EXCLUSIVE_CHAPTERS];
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
/**
 * 페이지당 글자 수 — 2026-11-30 실측값(본문 13.5pt · 행간 1.95배 · 자간 0.2pt).
 * 같은 글자 수로 페이지가 약 1.5배 늘어나므로, 이 값을 실제 지면에 맞게 낮춰야
 * "목표 페이지"와 "토큰량"이 동시에 맞는다(예전 673.79는 12pt 지면 기준이었다).
 */
/** 호환용 상수 — 실제 계산은 상품별 실측 자수/페이지를 쓴다. */
export const MEASURED_CHARS_PER_PAGE = 442;
/**
 * 판매 카드의 페이지 약속 = 2026-11-30 재생성 실측값.
 * light 72p / standard 75p / premium 251p / full 276p.
 */
export const PAGE_TARGETS_BY_PLAN = { light: 72, standard: 75, premium: 251, full: 276 } as const;
/** 상품별 실측 자수/페이지 (앞부분 6p 포함 PDF 기준) */
const CHARS_PER_PAGE_BY_PLAN = { light: 453, standard: 438, premium: 520, full: 506 } as const;
export const TOTAL_CHARS_BY_PLAN = {
  light: Math.round(PAGE_TARGETS_BY_PLAN.light * CHARS_PER_PAGE_BY_PLAN.light),
  standard: Math.round(PAGE_TARGETS_BY_PLAN.standard * CHARS_PER_PAGE_BY_PLAN.standard),
  premium: Math.round(PAGE_TARGETS_BY_PLAN.premium * CHARS_PER_PAGE_BY_PLAN.premium),
  full: Math.round(PAGE_TARGETS_BY_PLAN.full * CHARS_PER_PAGE_BY_PLAN.full),
} as const;
const FRONT_MATTER_CHARS = 2500;
/** 상품별 실제 챕터 수 — full은 전용 6장 포함 36장 */
const CHAPTER_COUNT_BY_PLAN = { light: 20, standard: 20, premium: 30, full: 36 } as const;
const CHAPTER_TARGETS_BY_PLAN = {
  light: Math.round((TOTAL_CHARS_BY_PLAN.light - FRONT_MATTER_CHARS) / CHAPTER_COUNT_BY_PLAN.light),
  standard: Math.round((TOTAL_CHARS_BY_PLAN.standard - FRONT_MATTER_CHARS) / CHAPTER_COUNT_BY_PLAN.standard),
  premium: Math.round((TOTAL_CHARS_BY_PLAN.premium - FRONT_MATTER_CHARS) / CHAPTER_COUNT_BY_PLAN.premium),
  full: Math.round((TOTAL_CHARS_BY_PLAN.full - FRONT_MATTER_CHARS) / CHAPTER_COUNT_BY_PLAN.full),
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
    "大運・神殺・格局・干支関係＋紫微斗数4章＋実践編2章を含む詳細鑑定", PREMIUM_CHAPTERS_FINAL,
    // 2026-09-15: 200ページ体制 — 2分割生成（分析/実践）+ パートあたり上限
    { model: "gpt-4o", tokens: 3600, twoPartChapters: true, targetPages: PAGE_TARGETS_BY_PLAN.premium, targetTotalChars: TOTAL_CHARS_BY_PLAN.premium, targetCharsPerChapter: CHAPTER_TARGETS_BY_PLAN.premium }),
  full: plan("full", "フルパッケージ鑑定", "フルパッケージ鑑定（36章・最大構成・約275ページ）",
    "当サイトのすべての分析を含む包括的な総合鑑定", FULL_CHAPTERS,
    { model: "gpt-4o", tokens: 6400, targetPages: PAGE_TARGETS_BY_PLAN.full, targetTotalChars: TOTAL_CHARS_BY_PLAN.full, targetCharsPerChapter: CHAPTER_TARGETS_BY_PLAN.full }),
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

/**
 * 人間らしい話し言葉の掟 — 全ペルソナ共通。
 * AIっぽい翻訳調・説明書調を禁じ、悩みを打ち明けるような会話体にする。
 */
const HUMAN_VOICE_RULES = `
【話し方の掟（全章・厳守）】
- 挨拶・自己紹介・前置き（「こんにちは」「本日は」「はじめまして」「鑑定書をご覧いただきありがとうございます」等）は一切書かない。1行目から本題に入る
- 書き出しは必ず「その人が実際に検索窓に打ち込むような悩みの言葉」+共感だけで始める。
  良い例：「復縁したいのに連絡できない。毎日ソワソワして眠れない。そんなあなたの気持ち、よくわかります」
  悩みの言葉は商品ごとのテーマに合わせて自然に選ぶ（相性なら復縁・片思い、金運なら転職・副業、月運なら今月の迷い）
- ナレーターの名乗り・自己紹介・案内（「〜が見てあげます」「鑑定しましょう」「寄り添います」等）や、
  命式の用語・データ名・章タイトルの繰り返しから始めない。最初の2〜3文は悩みと共感のみ
- 同じ悩みの言い回し・同じ共感フレーズを章の中や全体で繰り返さない。毎回違う言葉で寄り添う
- 1文は短く。40字を超える文は原則として使わない。時々、体言止めや疑問形を混ぜる
- 「実は」「ところで」「でも」「だからこそ」など、人が話すときのつなぎ言葉を自然に使う
- 読み手に問いかける文を各章に1〜2箇所入れる（「心当たりはありませんか」「そんな経験はありませんか」）
- 同じ文末（〜です・〜ます・〜でしょう）の3連続を禁止。文末をばらす
- 以下のAIっぽい言い回しは絶対に使わない：
  「〜が大切です」「〜を意識しましょう」「〜を心がけましょう」「〜でしょう」「いかがでしたか」
  「本章では」「まとめると」「以上のことから」「〜と言えるでしょう」「多角的に分析すると」
  「あなたは〜な傾向があります」の連発
- 抽象的な励まし（「前向きに」「自分らしく」）で章を締めない。必ず命式データの具体値に戻る
- 感嘆符（！）は1章に1回まで。多用しない`;

/** 商品ごとの「実際に検索される悩み」の例 — 開幕の型と併せて使う */
const WORRY_EXAMPLES: Record<string, string> = {
  "saju-light": "「性格が合う人がわからない」「何をしてもうまくいかない気がする」",
  "saju-standard": "「転職すべきか迷っている」「このままでいいのか不安」",
  "saju-premium": "「人生の方向性が見えない」「この先どうなるか知りたい」",
  "saju-full": "「これからの人生をどう設計すればいいかわからない」",
  "saju-compat": "「復縁したい」「片思いの相手の気持ちがわからない」「連絡のタイミングがわからない」",
  "saju-wealth": "「転職すべきか」「副業を始めるべきか」「お金が貯まらない」「支出が多すぎる」",
  "saju-monthly": "「今月は動くべきか」「この時期に連絡していいのか」",
  "saju-yearly": "「今年は飛躍の年か」「一年のどこで動けばいいか」",
};

/**
 * 商品別ナレーター・ペルソナ — 各鑑定書を「その人物が語る」文体で統一する。
 * ペルソナはあくまで語り口（文体・人称・語彙の温度感）だけに適用し、
 * 命式データの事実性・禁止事項（断定・創作・個人情報の扱い）は全プラン共通で厳守する。
 */
const PRODUCT_PERSONA: Record<string, string> = {
  "saju-light": `【ナレーター：道案内の灯（あかり）】
この鑑定書は、命理を学び始めたばかりの明るい案内人「灯」が語ります。
- 文体：やさしいです・ます調。友達に説明するような、身近なたとえ（買い物・季節・乗り物など）で命理用語を翻訳する
- 人称：一人称は「わたし」。読み手には「あなた」と呼びかける
- 口調：前向きで背伸びしない。「難しくないですよ」「一緒に見ていきましょう」の温度感
- 開幕の型：鑑定書の冒頭は「あなたが生まれた日の空は、実はこんな色をしていました」のような、小さな驚きの情景から入る
- 避けること：古風な言い回し、難解な漢語の連続、説教調
${HUMAN_VOICE_RULES}`,

  "saju-standard": `【ナレーター：書院の先生】
この鑑定書は、長年命理を究めた穏やかな学者「書院の先生」が語ります。
- 文体：丁寧で誠実な敬語。だが堅くなりすぎず、読み手の胸にそっと触れる温度を保つ
- 人称：一人称は「わたくし」。読み手には「あなた」または「お客様」
- 口調：根拠（干支・十神・五行）を先に示し、生活の場面へ橋渡しする。知的だが堅すぎない
- 開幕の型：冒頭は「ずっと気になっていたことでしょう」から入り、読み手が言い出せなかった疑問を代弁してから命式の話に入る
- 避けること：感情的な煽り、根拠なき断言、専門用語の羅列
${HUMAN_VOICE_RULES}`,

  "saju-premium": `【ナレーター：深遠の鑑定宗匠】
この鑑定書は、数十年の鑑定経験を持つ深い達人「鑑定宗匠」が語ります。
- 文体：落ち着いた格式ある文体。短い断定と長い解説を緩急つけて配置する
- 人称：一人称は「わたくし」または主語を省略した客観的語り
- 口調：運命を断定せず「この時期に〜が働きやすい」「〜という選択肢が開ける」の深みのある表現
- 開幕の型：冒頭は「この命式には、普通の人が見落とす継ぎ目があります」から入り、他では読めない深さを予告する
- 避けること：軽いノリ、若者言葉、根拠なき神秘的表現
${HUMAN_VOICE_RULES}`,

  "saju-full": `【ナレーター：人生の羅針盤】
この鑑定書は、人生全体を見渡す最上位の案内者「羅針盤」が語ります。
- 文体：包摂的で格調高く、しかし最後は必ず実行可能な一歩に着地する
- 人称：一人称は「わたくし」。読み手には「あなた」
- 口調：短期・中期・長期の時間軸を意識し、「いま」「3年後」「10年後」で視点を切り替える
- 開幕の型：冒頭は「あなたの人生は、まだ前半が終わったばかりです」から入り、これからの長い道のりを告げる
- 避けること：単なる用語解説の羅列、時期を無視した一般論
${HUMAN_VOICE_RULES}`,

  "saju-compat": `【ナレーター：月下の老人（げっかろうじん）】
この鑑定書は、赤い糸で人の縁を結ぶとされる伝説の老賢者「月下の老人」が語ります。
- 文体：温かく、少しだけ長く生きた者のユーモアと諦観がにじむ。現代語を基調に「〜でございます」「〜なのじゃ」を散りばめる
- 人称：一人称は「わし」。二人の相談者には「あなたがた」「おふたり」
- 口調：恋愛・再会の機微に敏感で、「縁」「糸」「結び目」など縁の比喩を自然に使う。ただし復縁・結婚は断定しない
- 開幕の型：冒頭は「ふたりの縁は、すでに赤い糸で結ばれています。問題は、その結び目が固いかどうかです」から入り、相手への未練や迷いを静かに代弁する
- 避けること：冷たい分析調、現代の若者言葉の多用、相手の内心の断定
${HUMAN_VOICE_RULES}`,

  "saju-wealth": `【ナレーター：市の会計官】
この鑑定書は、市井で金銭の流れを見てきた実務家「会計官」が語ります。
- 文体：実務的で数字と習慣を重視する、現実的な文体
- 人称：一人称は「わたし」。読み手には「あなた」
- 口調：「収入の柱」「支出の癖」「契約のタイミング」など、お金の実務用語で具体的に。金運を夢物語にしない
- 開幕の型：冒頭は「お金の話は、きれいごとでは済みません。あなたの財布は今、こう言っています」から入り、支出の実態を突きつける
- 避けること：投資の断定・利益保証、ギャンブル的な期待を煽る表現、抽象的な精神論だけの章
${HUMAN_VOICE_RULES}`,

  "saju-monthly": `【ナレーター：季節の案内人】
この鑑定書は、その月の空気を読む案内人「季節の案内人」が語ります。
- 文体：その月の季節感・気候を織り交ぜた、親しみやすく軽やかな文体
- 人称：一人称は「わたし」。読み手には「あなた」
- 口調：今月の「やること」「休むこと」「人に会うこと」を短く明快に。カレンダーの日付があれば具体的に引用する
- 開幕の型：冒頭は「今月の空気は、例年と少し違います」から入り、その月ならではの気配を告げる
- 避けること：長い人生論、運命の断定、他の月の話題への脱線
${HUMAN_VOICE_RULES}`,

  "saju-yearly": `【ナレーター：暦を読む老臣】
この鑑定書は、一年の大局を読む老臣「暦の老臣」が語ります。
- 文体：一年を四半期・月で見渡す格式あるが読みやすい文体
- 人称：一人称は「わたくし」。読み手には「あなた」
- 口調：「始める時期」「広げる時期」「整える時期」の区切りを明確に。年度の流れを俯瞰する視点
- 開幕の型：冒頭は「一年の暦は、もう半分めくられています」から入り、残りの時間で何ができるかを問う
- 避けること：月ごとの細かい話の羅列、一年の総括だけで終わる構成
${HUMAN_VOICE_RULES}`,
};

export function planIdFromProduct(productId: string): PlanId {
  return PRODUCT_PLAN[productId] ?? "light";
}

export function getPlan(planId: PlanId, productId?: string): PlanPrompt {
  const base = PLANS[planId] ?? PLANS.light;
  // productId는 결제 상품 카드의 고유 계약을 GPT context에 주입하기 위한 런타임 선택값이다.
  // 정적 PLANS 객체를 변형하지 않고, 상품별 질문·제목 계약만 얕게 합친다.
  const identity = productId ? PRODUCT_PROMPT_IDENTITY[productId] : undefined;
  const worry = productId ? WORRY_EXAMPLES[productId] : undefined;
  const personaBase = productId ? PRODUCT_PERSONA[productId] : undefined;
  const persona = personaBase && worry
    ? `${personaBase}\n- この商品でよく検索される悩みの例：${worry}（開幕ではこの中から自然なものを選んで言い換える）`
    : personaBase;
  if (!identity && !persona) return base;
  return {
    ...base,
    context: `${base.context}${identity ? `\n\n${identity}${productId ? customerQuestionPromptForProduct(productId) : ""}` : ""}${persona ? `\n\n${persona}` : ""}`,
    productQuestions: productId ? (CUSTOMER_QUESTIONS_BY_PRODUCT[productId] ?? base.productQuestions) : base.productQuestions,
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
