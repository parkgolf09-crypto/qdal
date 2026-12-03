/**
 * gpt-service.ts — プラン定義に基づく章別順次生成エンジン
 *
 * 品質保証の仕組み:
 *  1) プランの systemRole + outputRules + context をシステムプロンプトとして使用
 *  2) 各章は 4段構造 instruction（データ引用指示含む）+ 命式データ + 前章要約で生成
 *  3) 生成後に requiredEvidence キーワードの引用を検証 → 不足なら1回再生成（best-of-2）
 *  4) 韓国語（ハングル）混入を検出 → 日本語のみでの再生成1回
 *  5) 前章の末尾要約を渡し、重複を避けつつ章間の連続性を担保
 *  6) プランごとにモデル（mini/4o）・温度・max_tokens を切り替え
 */
import OpenAI from "openai";
import { createOpenAI } from "@/lib/openai-client";
import type { ChapterResult, GenerateReportInput, PlanId, ReportResult, SajuDataBlock, CompatDataBlock } from "./prompts";
import { getPlan, formatSajuDataForGPT, formatCompatDataForGPT, actionVariantFor, normalizeSajuNotation, customerQuestionPromptForProduct } from "./prompts";

/** QC: 韓国語混入チェック */
function hasKorean(text: string): boolean {
  return /[가-힣]/.test(text);
}

/** QC: 中国語（簡体字）専用文字の混入 — 日本語では使われない代表字のみ
 *  （用・発・現・説・運など日本の新字体として使う字は除外） */
const SIMPLIFIED_ONLY = /[运说观关证驾银买卖]/;
function hasSimplifiedChinese(text: string): boolean {
  return SIMPLIFIED_ONLY.test(text);
}

const DEBUG_ARTIFACT_RES: RegExp[] = [
  /（\s*）|\(\s*\)/,
  /\b(undefined|null|NaN|kor|han|branchIndex|stemIndex)\b/,
  /[�□]/,
  /[\u4e2d\u6587][\u4e2d\u6587]?DEBUG/,
  /스크린샤|캡처\s*도구|클립보드에\s*복사됨|hardt\s*도구|E2E(?:テスト|테스트)/i,
  /ブレtnアム|30金構成|ブランチアム/,
];

/** QC: 空の括弧・内部デバッグ用語の混入 */
function hasDebugArtifacts(text: string): boolean {
  return DEBUG_ARTIFACT_RES.some((re) => re.test(text));
}

/** 디버그 잔재 위치 발췌 — 서버 로그 진단용 (고객에게는 노출되지 않음) */
function debugArtifactExcerpt(text: string): string {
  for (const re of DEBUG_ARTIFACT_RES) {
    const m = re.exec(text);
    if (m) {
      const i = m.index;
      return `…${text.slice(Math.max(0, i - 30), i + 40).replace(/\n/g, " ")}…`;
    }
  }
  return "";
}

/**
 * 디버그 잔재 자동 제거 — 재시도 3회를 다 써도 남은 "기계적으로 지울 수 있는" 잔재
 * (빈 괄호, 필드명 토큰)를 발행 전에 정리한다. 한국어·간체자 등 내용 훼손 오류는
 * 여기서 못 지우므로 blockingDefects가 그대로 잡아낸다.
 */
function sanitizeDebugArtifacts(text: string): string {
  let out = text;
  for (const re of DEBUG_ARTIFACT_RES) {
    out = out.replace(new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g"), "");
  }
  return out
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** 文字 3-gram 집합 — 문장 유사도 판정용 */
function sentenceShingles(key: string): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i + 3 <= key.length; i++) out.add(key.slice(i, i + 3));
  return out;
}

function shingleSimilarity(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

/**
 * QC: 同一文（12字以上）と「ほぼ同じ文」の重複検出 — 章内共通。
 * 실측: 완전 동일 문장은 드물지만 조사·어미만 바꾼 문장이 섞여 "같은 말 반복"으로 읽혔다.
 * 문자 3-gram 자카드 0.85 이상이면 중복으로 보고 재작성을 요청한다.
 */
function duplicatedSentences(text: string): string[] {
  const sentences = text.split(/[。！？\n]/).map((s) => s.trim()).filter((s) => s.length >= 12);
  const seen = new Map<string, string>();
  const dupes = new Set<string>();
  const kept: Array<Set<string>> = [];
  for (const sentence of sentences) {
    // 챕터 번호·마크다운만 다른 문장을 같은 문장으로 판정해 반복을 차단한다.
    const key = sentence
      .replace(/第[一二三四五六七八九十百0-9]+章/g, "第章")
      .replace(/第[一二三四五六七八九十百0-9]+回/g, "第回")
      .replace(/[|#*`\\s]/g, "")
      .trim();
    if (seen.has(key)) {
      dupes.add(seen.get(key) ?? sentence);
      continue;
    }
    seen.set(key, sentence);
    if (key.length >= 18 && sentence.length <= 140) {
      const sh = sentenceShingles(key);
      if (kept.some((prev) => shingleSimilarity(sh, prev) >= 0.85)) {
        dupes.add(sentence);
        continue;
      }
      kept.push(sh);
    }
  }
  return [...dupes];
}

/** QC: 「心当たりはありませんか」等の定型フレーズが全レポートで規定回数を超えるか */
function overusedPhrase(text: string, phrase: string, max = 1): number {
  return (text.split(phrase).length - 1) > max ? (text.split(phrase).length - 1) : 0;
}

/** QC: 章末の行動提案が「明日から」で始まる回数 — 全レポートで3回まで (2026-09-15) */
function countAshitaKara(text: string): number {
  return (text.match(/明日から/g) ?? []).length;
}

/**
 * QC: 忌神（用神を剋す五行）を増やさせる逆効果の助言を検出する。
 *
 * 実生成で「金が最も少ない五行 → 金色・白色・西の方角で補いましょう」という、
 * 用神（木）の取り入れ方と正反対の開運助言が出た。データ側で禁止を明記しても
 * GPTが従わなかったため、該当章を書き直させる（2026-10-27）。
 */
function unfavorableElementAdvice(text: string, giSin: string[]): string[] {
  const verbs = "(補う|補い|取り入れ|取り入れる|増やす|増やし|引き寄せ|身につけ|高める)";
  const hits: string[] = [];
  for (const raw of giSin) {
    const el = String(raw ?? "").replace(/[（(].*$/u, "").trim();
    if (!el) continue;
    // 金運・水分・土地・木曜のように別の語の一部である場合は助言とみなさない。
    const re = new RegExp(`${el}(?!運|分|曜|地|造)[^。\\n]{0,24}${verbs}`, "g");
    if (re.test(text)) hits.push(`${el}を補う助言`);
  }
  return hits;
}

/**
 * QC(차단) — 발행을 중단해야 하는 "사실·무결성" 오류만 담는다.
 * 고객에게 잘못된 내용/깨진 텍스트를 보내지 않기 위한 최소선.
 */
function blockingDefects(text: string): string[] {
  const d: string[] = [];
  if (hasKorean(text)) d.push("ハングルの混入");
  if (hasSimplifiedChinese(text)) d.push("中国語簡体字の混入");
  if (hasDebugArtifacts(text)) d.push("空の括弧・内部用語の混入");
  return d;
}

/**
 * QC(비차단) — 문체 지적. 재생성으로 개선을 시도하되,
 * 남아도 유료 리포트를 실패시키지 않고 경고로만 기록한다.
 * (수정 전에는 でしょう 1회 초과 같은 문체 지적 하나로 리포트 전체가 502 실패했다)
 */
function styleDefects(text: string): string[] {
  const d: string[] = [];
  if (/固定された性格の証明ではなく|本文に示された|として照らし合わせます/.test(text)) d.push("メタ説明の混入");
  if ((text.match(/かもしれません/g) ?? []).length > 2) d.push("推測表現の過多");
  if ((text.match(/でしょう/g) ?? []).length > 3) d.push("でしょうの過多");
  if ((text.match(/傾向があります/g) ?? []).length > 2) d.push("同一結句の過多");
  return d;
}

/** QC: 総合 — 재생성 판단용 (차단+문체 전체) */
function outputDefects(text: string): string[] {
  return [...blockingDefects(text), ...styleDefects(text)];
}

/** QC: 必須データ引用チェック — 同義語マップ適用（ラベル違いを誤検知しない） */
const EVIDENCE_SYNONYMS: Record<string, string[]> = {
  四柱原局: ["命式", "四柱", "四柱原局"],
  // 캘린더 키워드는 본문에서 '9月1日'·'9月' 같은 실제 날짜 인용으로 대체되는 것이 자연스러우므로
  // 월·일 날짜 표기가 있으면 캘린더 데이터를 인용한 것으로 인정한다.
  日運カレンダー: ["日運", "カレンダー", "日々の干支", "今日の干支", "月"],
  月運カレンダー: ["月運", "カレンダー", "月ごとの", "月"],
  地支関係: ["地支", "支合", "冲", "半会"],
  "地支の関係": ["地支", "支合", "冲", "半会", "刑", "破", "害"],
  // 中点区切りキーワードは本文では個別の関係名（六合・自刑など）で引用されるため分割判定する
  "合・冲・刑・破・害": ["六合", "支合", "半会", "方合", "冲", "刑", "破", "害"],
  "天干の関係": ["天干", "干合", "合", "冲"],
  格局: ["格", "偏官格", "正官格", "食神格", "傷官格", "偏印格", "正印格", "偏財格", "正財格", "比肩格"],
  大運: ["大運", "十年", "10年", "歳"],
  開運ガイド: ["開運", "行動", "アドバイス", "過ごし方", "おすすめ"],
  神殺: ["天徳", "月徳", "華蓋", "桃花", "紅艶", "羊刃", "神殺", "星"],
  日主: ["日干", "あなた自身", "日主"],
  最強: ["最も強", "いちばん強", "一番強", "最も多", "いちばん多", "一番多", "最大", "最も多い"],
  最弱: ["最も弱", "いちばん弱", "一番弱", "最も少", "いちばん少", "一番少", "最少", "最も少ない"],
  陰陽: ["陽干", "陰干", "陰陽", "陽の", "陰の", "陰"],
  月干: ["月柱", "月干", "月の干"],
  長生: ["長生", "十二運星", "十二運"],
  帝旺: ["帝旺", "十二運星", "十二運"],
  凶星: ["凶星", "桃花", "紅艶", "羊刃", "孤辰", "寡宿", "喪門"],
  十二運星: ["十二運星", "十二運", "長生", "沐浴", "冠帯", "建禄", "帝旺", "衰", "病", "死", "墓", "絶", "胎", "養"],
  yearly_luck: ["歳運", "今年の干支", "今年", "年運"],
  年干: ["年柱", "年干"],
  十神: ["傷官", "食神", "偏財", "正財", "七殺", "正官", "偏印", "印綬", "比肩", "劫財"],
  吉星: ["天徳", "月徳", "文昌", "華蓋", "天乙貴人", "吉星"],
  五行補完: ["五行", "補完", "補い"],
  エンジン総合判定: ["総合スコア", "相性度", "総合判定", "相性"],
};

export function evidenceFound(content: string, kw: string): boolean {
  if (content.includes(kw)) return true;
  const variants = EVIDENCE_SYNONYMS[kw];
  return variants ? variants.some((v) => content.includes(v)) : false;
}

function missingEvidence(content: string, required: string[]): string[] {
  return required.filter((kw) => !evidenceFound(content, kw));
}

/**
 * 동적 증거 요구 (2026-09-15) — "실제 판정값 강제 인용"
 *
 * 기존 requiredEvidence는 "格局" "大運" "吉星" 같은 일반어만 요구해서,
 * GPT가 데이터와 다른 판정(偏財格→偏官格, 실제 대운 乙亥→가짜 乙酉 등)을 써도 QC를 통과했다.
 * 이 함수는 챕터 주제에 맞는 "엔진의 실제 값"을 뽑아 증거 목록에 합친다:
 *   格局 챕터 → 실제 격국명(예: 偏財格) · 大運 챕터 → 실제 대운 기둥(예: 乙亥·丙子·丁丑)
 *   神殺 챕터 → 실제 신살명(예: 天乙貴人·桃花殺) · 用神 챕터 → 실제 용신 오행(예: 土)
 * 이 값이 본문에 없으면 재생성(리트라이)이 발동된다.
 */
export function dynamicEvidence(chapterTitle: string, data: unknown): string[] {
  const d = data as SajuDataBlock | null;
  if (!d || typeof d !== "object" || !("pillars" in d)) return []; // 궁합 블록 등은 기존 규칙 유지
  const req: string[] = [];
  const push = (v: string | null | undefined) => {
    if (v && v.trim() && !req.includes(v.trim())) req.push(v.trim());
  };

  if (chapterTitle.includes("格局")) {
    push(d.gyeokGuk?.name ?? null);
    push(d.pillars.month ? `${d.pillars.month.stem}${d.pillars.month.branch}` : null); // 판정 근거 월주
  }
  if (chapterTitle.includes("大運") || chapterTitle.includes("人生マップ")) {
    for (const m of d.majorLuck.slice(0, 3)) push(m.pillar); // 제1~3대운 실제 기둥
  }
  if (chapterTitle.includes("歳運") || chapterTitle.includes("年運")) {
    for (const y of (d.yearlyLuck ?? []).slice(0, 2)) push(y.pillar);
  }
  if (chapterTitle.includes("神殺")) {
    for (const s of d.sinsal.slice(0, 5)) push(s.name); // 실제 신살명 (최대 5개)
  }
  if (chapterTitle.includes("用神")) {
    push(d.yongSin?.element ?? null);
  }
  if (chapterTitle.includes("空亡")) {
    for (const v of d.voidBranches ?? []) push(v);
  }
  if (chapterTitle.includes("十二運星")) {
    push(d.twelveStages?.day ?? null);
  }
  return req;
}

/**
 * QC: 章としての最小分量 — 200ページ体制に合わせて引き上げ。
 * 第2試行の再書き直し要求（retryNote）は分量不足の主原因として機能するため、
 * 下限を plan の目安下限の約85%に置く（軽い不足は許容し、極端な不足だけやり直させる）。
 */
function tooShort(content: string, min = 350): boolean {
  return content.trim().length < min;
}

/** plan별의 최소 분량（目安下限の約80%）— 챕터가 자체 분량을 선언하지 않을 때의 폴백 */
const MIN_CHARS_BY_PLAN: Record<string, number> = {
  light: 1100, standard: 3000,
  premium: 3200, // 30章・目安4,400字の約73%（实测最小3,537字）
  full: 4200, compatibility: 500, business: 500, monthly: 500, yearly: 500,
};

/**
 * 2026-10-12: 챕터별 최소 분량은 "챕터가 스스로 선언한 분량"을 기준으로 한다.
 * 수정 전에는 라이트 4장처럼 지시문이 "500〜600文字"인데 plan 공통 최소가 1,100자가
 * 적용되어 구조적으로 통과할 수 없었다 (모든 재시도가 "分量不足"으로 실패).
 */
function chapterMinChars(chapter: { wordCount: string }): number {
  const m = chapter.wordCount.match(/(\d{3,4})/);
  const declared = m ? Number(m[1]) : 0;
  if (!declared) return 300;
  // 선언 하한의 75% — 목표보다 기준이 높아지는 것을 막는다.
  return Math.max(300, Math.min(declared, Math.round(declared * 0.75)));
}

/**
 * 2026-09-15: ページ数ティア（ライト約50頁/スタンダード約120頁/プレミアム約200頁）の
 * 章あたり目標文字数。複数パート生成の発動判定（target×0.72 / ×0.95）に使用する。
 * 实測: 単一呼出は約1,700字で飽和 → 目標がそれを超えるプランのみパート2/3が補う。
 */
const TARGET_CHARS_BY_PLAN: Record<string, number> = {
  light: 1400, standard: 3300, premium: 4400,
  full: 6400, compatibility: 700, business: 700, monthly: 700, yearly: 700,
};

/**
 * レート制限(429)・一時的エラー(5xx)の指数バックオフ再試行。
 * OpenAI SDKの自動再試行に加え、Retry-Afterヘッダー対応と最大4回の待機を提供する。
 * TPM制限が小さいアカウント（tier1: gpt-4o 30k TPM等）でもレポート生成が完走する。
 */
async function createWithBackoff(
  openai: OpenAI,
  params: Parameters<OpenAI["chat"]["completions"]["create"]>[0],
  maxAttempts = 4
): Promise<OpenAI.Chat.Completions.ChatCompletion> {
  let lastErr: unknown;
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const res = await openai.chat.completions.create(params);
      if (Symbol.asyncIterator in (res as object)) throw new Error("streaming 응답은 지원하지 않습니다");
      return res as OpenAI.Chat.Completions.ChatCompletion;
    } catch (e) {
      lastErr = e;
      const msg = e instanceof Error ? e.message : String(e);
      const status = (e as { status?: number }).status ?? (msg.includes("429") ? 429 : 0);
      const retryable = status === 429 || status === 500 || status === 502 || status === 503;
      if (!retryable || i === maxAttempts - 1) throw e;
      // Retry-After 헤더가 있으면 존중, 없으면 3·6·12초 지수 백오프
      const retryAfter = Number((e as { headers?: Record<string, string> }).headers?.["retry-after"]);
      const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 3000 * 2 ** i;
      console.warn(`[gpt-service] ${status} 일시 오류 — ${Math.round(wait / 1000)}초 후 재시도 (${i + 1}/${maxAttempts})`);
      await new Promise((r) => setTimeout(r, wait));
    }
  }
  throw lastErr;
}

function summaryOf(content: string, chars = 300): string {
  const clean = content.replace(/\s+/g, " ").trim();
  return clean.length <= chars ? clean : clean.slice(-chars);
}

/** 1章の user プロンプトを構築 */
function buildUserPrompt(opts: {
  userName: string;
  chapterIndex: number;
  totalChapters: number;
  chapterBlock: string;
  dataText: string;
  prevSummary: string;
  retryNote?: string;
  /** true면 명식 데이터는 system 메시지(고정 prefix)에 이미 들어 있다 — user에는 넣지 않는다. */
  dataInSystem?: boolean;
}): string {
  // 데이터 블록에서 연령 정보를 읽어 말투 조절·미성년 규칙의 근거로 GPT에 전달
  const info = (opts.dataText.match(/"birthInfo":\s*{[\s\S]*?}/)?.[0] ?? "");
  const ageMatch = info.match(/"age":\s*(\d+)/);
  const groupMatch = info.match(/"ageGroup":\s*"([^"]+)"/);
  const minorMatch = info.match(/"isMinor":\s*(true|false)/);
  const isMinor = minorMatch?.[1] === "true";
  const customerLine =
    `【お客様】${opts.userName || "ゲスト"} 様${groupMatch ? `（${groupMatch[1]}）` : ""}` +
    (isMinor
      ? "\n※お客様は18歳未満です。恋愛・異性縁の話題は「友情・信頼・表現力・創作活動」の話題に置き換えてください。"
      : "");
  // 2026-11-30: 명식 데이터를 system 메시지 맨 앞(고정 prefix)으로 옮겼다.
  // OpenAI 자동 프롬프트 캐시는 "모든 요청에서 동일한 앞부분"에만 걸리므로,
  // 챕터마다 바뀌는 user 메시지에 데이터를 두면 30장×3파트 전부 캐시 미스가 되고
  // 입력 토큰(프리미엄 실측 87만)을 그대로 지불하게 된다. 부모 호출은 dataInSystem=true.
  const parts: string[] = [
    customerLine,
    `【進捗】第${opts.chapterIndex + 1}章／全${opts.totalChapters}章${ageMatch ? `（対象年齢：${ageMatch[1]}歳）` : ""}`,
    "",
  ];
  if (!opts.dataInSystem) {
    parts.push("【命式データ（計算エンジンの出力・唯一の事実）】", opts.dataText, "");
  }
  parts.push(opts.chapterBlock);
  if (opts.prevSummary) {
    parts.push("", `【前章までの要約（この内容の繰り返しを避け、連続性を保ってください）】\n${opts.prevSummary}`);
  }
  parts.push(
    "",
    opts.retryNote ??
      `上記の指示に従って本章を執筆してください。本文は章タイトル「」を除き、いきなり本文から始めてください。`
  );
  return parts.join("\n");
}

/**
 * プラン全体のレポートを生成する。
 * 進捗コールバック onProgress で UI 側に進捗を渡せる。
 */
export async function generateFullReport(input: GenerateReportInput): Promise<ReportResult> {
  const { apiKey, planId, data, userName = "", onProgress } = input;
  const planDef = getPlan(planId, input.productId);
  const openai = createOpenAI(apiKey);
  // productId 전용 질문·상품 계약은 getPlan()의 context에 이미 포함되어 있다.
  // 여기서 다시 붙이지 않아 GPT 입력 토큰을 불필요하게 중복 사용하지 않는다.
  const baseSystemPrompt = `${planDef.systemRole}\n\n${planDef.outputRules}\n\n${planDef.context}`;

  const isCompat = planDef.needsCompat;
  // 2026-09-15: 데이터 블록 표기 정규화 — 간체자·납음 이표기가 데이터에 있으면
  // GPT가 그대로 인용하기 전에 일본어 표기로 통일 (1차 방어선, sanitizeForPDF가 2차)
  const dataText = normalizeSajuNotation(
    isCompat
      ? formatCompatDataForGPT(data as CompatDataBlock)
      : formatSajuDataForGPT(data as SajuDataBlock)
  );
  // 2026-11-30: 고정 prefix(시스템 + 명식 데이터)를 모든 챕터·모든 재시도에서 동일하게 유지한다.
  // 계산 엔진의 "공식 판정값"을 여기에 한 번만 넣고, 챕터별 user 메시지는 질문·지시만 담는다.
  // → (1) 같은 값을 모델이 다시 계산하지 않아 토큰이 줄고 (2) 프롬프트 캐시가 걸린다.
  const systemPrompt = `${baseSystemPrompt}\n\n【命式データ（計算エンジンの出力・唯一の事実。この値は改変禁止）】\n${dataText}`;

  // 忌神（用神を剋す五行）— これを補わせる逆向きの開運助言を章単位で検出する。
  const unfavorableElements: string[] = isCompat
    ? []
    : ((data as SajuDataBlock).yongSin?.giSin ?? []);

  // 챕터 결과 슬롯 — 병렬 생성 후 원래 순서로 모은다.
  const slots: (ChapterResult | null)[] = new Array(planDef.chapters.length).fill(null);
  const warnings: string[] = [];
  let totalTokens = 0;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  // 分할生成: 이전 슬라이스의 요약·카운터를 이어받는다 (없으면 처음부터)
  const slice = input.slice;
  const sliceStart = slice?.startIndex ?? 0;
  const sliceEnd = slice ? Math.min(planDef.chapters.length, sliceStart + slice.maxChapters) : planDef.chapters.length;
  let prevSummary = "";
  // 全レポートでの「明日から」使用回数カウンタ — 3回を超えたら以後の章で禁止する (2026-09-15)
  let ashitaKaraUsed = slice?.ashitaKaraUsed ?? 0;

  /**
   * 챕터 1장 생성기 — 기존 순차 루프 본문을 그대로 옮겼다.
   * priorSummary: 직전 배치의 요약(연속성 유지용). 배치 내에서는 빈 문자열이다.
   */
  const generateOne = async (i: number, priorSummary: string): Promise<ChapterResult> => {
    const chapter = planDef.chapters[i];
    // 2026-09-15: 일반어 요구 + "실제 판정값" 요구를 합친 최종 증거 목록
    // (격국명·대운 기둥·신살명 등 엔진의 실제 값 — 미인용 시 재생성)
    const requiredAll = [...chapter.requiredEvidence, ...dynamicEvidence(chapter.title, data)];
    const dynamicAdded = requiredAll.filter((k) => !chapter.requiredEvidence.includes(k));
    const minChars = chapterMinChars(chapter);
    let content = "";

    // 2026-10-12: 재시도 3회 — 유료 리포트가 문체·분량 지적 하나로 실패하지 않도록 개선 여력을 늘린다.
    for (let attempt = 0; attempt < 3; attempt++) {
      let retryNote: string | undefined;
      if (attempt > 0) {
        const missing = missingEvidence(content, requiredAll);
        const reasons: string[] = [];
        if (missing.length) reasons.push(`必須データ「${missing.join("・")}」の引用漏れ（データと異なる値を書いていれば修正）`);
        for (const defect of outputDefects(content)) reasons.push(defect);
        if (tooShort(content, minChars)) reasons.push("分量不足");
        const dupes = duplicatedSentences(content);
        if (dupes.length) reasons.push(`同一文の重複（${dupes.slice(0, 2).join("・")}等）`);
        const reverseAdvice = unfavorableElementAdvice(content, unfavorableElements);
        if (reverseAdvice.length) {
          reasons.push(`忌神（${unfavorableElements.join("・")}）を増やす逆効果の開運助言（${reverseAdvice.join("・")}）`);
        }
        retryNote = normalizeSajuNotation(`【重要】前回の出力には品質問題がありました（${reasons.join("、") || "品質基準未達"}）。
命式データの該当する干支・十神・数値・名称を本文に必ず引用し、日本語のみで、分量の目安（${chapter.wordCount}）を満たすように本章を書き直してください。
同じ文を2回書かないこと。各段落に計算根拠1つと生活の具体例1つを入れ、章の最後に読者が次に取るべき行動を1つ書いてください。
「固定された性格の証明ではなく」「本文に示された」「〜として照らし合わせます」を使わず、計算値から生活上の意味へ直接つないでください。
同じ結論を言い換えて繰り返さず、この章の質問に最初の段落で答えてください。${unfavorableElements.length ? `
【開運助言の制限】補う対象は用神・喜神だけです。忌神（${unfavorableElements.join("・")}）を増やす助言（その五行の色・方角・食べ物・習慣を勧めること）は絶対に書かないでください。忌神が「最も少ない五行」でも、欠けている＝補うと解釈せず、「用神を剋す五行なので増やさず整える対象」と説明してください。` : ""}`);
      }

      // 章末行動提案の文型を章ごとに強制変換 — 「明日から」の濫用を構造的に防ぐ (2026-09-15)
      let variant = actionVariantFor(i);
      if (variant.includes("明日から")) {
        // 規定回数に達していたら「明日から」系の指定は別表現に差し替え
        variant = ashitaKaraUsed >= 3 ? actionVariantFor(i + 1) : variant;
      }
      const ashitaNote =
        ashitaKaraUsed >= 3
          ? "\n- ※「明日から」は全レポートで規定回数に達したため、この章では使用禁止。別の導入で行動提案を書くこと"
          : "";
      const user = buildUserPrompt({
        userName,
        chapterIndex: i,
        totalChapters: planDef.chapters.length,
        chapterBlock: `## ${chapter.title}\n（分量の目安: ${chapter.wordCount}）\n\n${chapter.instruction}
${requiredAll.length ? `\n【この章で必ず本文に引用すべきデータ】\n${chapter.requiredEvidence.map((e) => `- ${e}`).join("\n")}\n${dynamicAdded.length ? dynamicAdded.map((e) => `- ★エンジン判定値（この値と一致させてください・改変禁止）: ${e}`).join("\n") : ""}` : ""}
${chapter.outputFormat.length ? `\n【出力形式】\n${chapter.outputFormat.map((f) => `- ${f}`).join("\n")}` : ""}
${chapter.forbidden.length ? `\n【この章で避けるべきこと】\n${chapter.forbidden.map((f) => `- ${f}`).join("\n")}${ashitaNote}` : ashitaNote ? `\n【この章で避けるべきこと】${ashitaNote}` : ""}
${variant ? `\n【この章の行動提案の形】${variant}` : ""}`,
        dataText,
        prevSummary: priorSummary,
        retryNote,
        dataInSystem: true,
      });

      const completion = await createWithBackoff(openai, {
        model: planDef.gptModel,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: user },
        ],
        temperature: attempt === 0 ? planDef.temperature : Math.max(0.3, planDef.temperature - 0.4),
        top_p: 0.9,
        max_tokens: planDef.maxTokensPerChapter,
      });

      totalTokens += completion.usage?.total_tokens ?? 0;
      totalInputTokens += completion.usage?.prompt_tokens ?? 0;
      totalOutputTokens += completion.usage?.completion_tokens ?? 0;
      content = completion.choices[0]?.message?.content?.trim() ?? "";

      // ── 2026-09-15: ページ数ティア — 「実践パート」を第2呼び出しで追加 ──
      // 単一呼び出しは約1,700字で飽和するため、分析パートとは独立の指示（場面描写＋行動）で
      // 追加生成し連結する。planの目標文字数の72%に届かない場合のみ発動（コスト抑制）。
      const targetChars = planDef.targetCharsPerChapter ?? TARGET_CHARS_BY_PLAN[planDef.id] ?? 1400;
      if (planDef.twoPartChapters && content.length < Math.round(targetChars * 0.72)) {
        const part2Note = `${content.slice(-600)}
【上記は本章の分析パートです。続けて「実践パート」を書いてください】
- 小見出し「■この分析を日常で使う」から始める
- 分析パートで触れた干支・十神の気を、朝の準備・仕事の進め方・休日の過ごし方・人付き合いの4つの場面に落とし込む（各場面120字以上、データ引用を含める）
- 「今週から始める3つの小さな一歩」を番号付きで（各行動に章の分析との根拠を1文ずつ）
- 最後に分析パートと重複しない新しい視点のまとめを4行
- 合計1,200〜1,600字。箇条書きは半分まで`;
        const user2 = buildUserPrompt({
          userName,
          chapterIndex: i,
          totalChapters: planDef.chapters.length,
          chapterBlock: `## ${chapter.title}（実践パート）\n（分量の目安: 1,200〜1,600文字）`,
          dataText,
          prevSummary: "",
          retryNote: part2Note,
          dataInSystem: true,
        });
        try {
          const completion2 = await createWithBackoff(openai, {
            model: planDef.gptModel,
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: user2 },
            ],
            temperature: planDef.temperature,
            top_p: 0.9,
            max_tokens: planDef.maxTokensPerChapter,
          });
          totalTokens += completion2.usage?.total_tokens ?? 0;
          totalInputTokens += completion2.usage?.prompt_tokens ?? 0;
          totalOutputTokens += completion2.usage?.completion_tokens ?? 0;
          const part2 = completion2.choices[0]?.message?.content?.trim() ?? "";
          if (part2.length >= 400) content = `${content}\n\n${part2}`;
        } catch {
          // 実践パートが失敗しても分析パートで章を成立させる
        }
      }

      // ── 2026-09-15: ページ数ティア — 第3パート「深掘りQ&A」 ──
      // 目標の95%に届かない章のみ追加生成（コスト最適化）。
      if (planDef.twoPartChapters && content.length < Math.round(targetChars * 0.95)) {
        const part3Note = `${content.slice(-500)}
【上記は本章の「分析パート」「実践パート」です。続けて「深掘りQ&Aパート」を書いてください】
- 小見出し「■よくある疑問と回答」から始める
- この章のテーマについて読者が抱きやすい疑問を4つ取り上げ、Q（疑問）/A（回答）形式で書く
- 各回答は200〜300字。必ず命式データの干支・十神を1つ以上引用し、前のパートと重複しない切り口で答える
- 「Q: 〜について / A: 〜」の形式を厳守（QとAを別段落に）
- 合計1,000〜1,400字`;
        const user3 = buildUserPrompt({
          userName,
          chapterIndex: i,
          totalChapters: planDef.chapters.length,
          chapterBlock: `## ${chapter.title}（深掘りQ&Aパート）\n（分量の目安: 1,000〜1,400文字）`,
          dataText,
          prevSummary: "",
          retryNote: part3Note,
          dataInSystem: true,
        });
        try {
          const completion3 = await createWithBackoff(openai, {
            model: planDef.gptModel,
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: user3 },
            ],
            temperature: planDef.temperature,
            top_p: 0.9,
            max_tokens: planDef.maxTokensPerChapter,
          });
          totalTokens += completion3.usage?.total_tokens ?? 0;
          totalInputTokens += completion3.usage?.prompt_tokens ?? 0;
          totalOutputTokens += completion3.usage?.completion_tokens ?? 0;
          const part3 = completion3.choices[0]?.message?.content?.trim() ?? "";
          if (part3.length >= 350) content = `${content}\n\n${part3}`;
        } catch {
          // 深掘りパートが失敗しても既存パートで章を成立させる
        }
      }

      // 200ページ体制: 結合後にマークダウン見出し記号を除去（■小見出しは残す）
      content = content.replace(/^#{1,6}\s+/gm, "").replace(/^#{1,6}/gm, "").trim();

      // QC合格なら即採用（ハングル・簡体字・空括弧・デバッグ用語・引用漏れ・分量不足・文重複を検査）
      // 2026-09-15: 引用検査が requiredAll (実エンジン判定値 포함)로 확장 — 격국·대운·신살 위조 차단
      // 2026-10-12: 재시도는 "무결성" 문제에만 발동한다.
      // 문체 지적·중복 문장·정형구는 재시도 없이 경고로만 기록한다 —
      // 이들은 발행을 막지 않는데도 재시도를 유발해 생성 시간을 몇 배로 늘렸고
      // (라이트 20장 = 456초), Vercel 함수 제한(300초)을 넘기는 원인이었다.
      // 중복 문장은 발행 파이프라인의 중복 제거 단계가 정리한다.
      const defects = blockingDefects(content);
      const evidenceOk = missingEvidence(content, requiredAll).length === 0;
      const lengthOk = !tooShort(content, minChars);
      if (defects.length === 0 && evidenceOk && lengthOk) break;
    }
    // 재시도를 다 써도 남은 기계적 잔재(빈 괄호·필드명)는 여기서 정리한다.
    // 내용 훼손(한글·간체자)은 sanitize가 못 지우므로 blockingDefects가 그대로 차단한다.
    content = sanitizeDebugArtifacts(content);
    const finalBlocking = blockingDefects(content);
    const finalStyle = styleDefects(content);
    const finalMissing = missingEvidence(content, requiredAll);
    const finalAcceptedText = slots.filter((r): r is ChapterResult => r !== null).map((r) => r.content).join("\n");
    const finalCrossDupes = duplicatedSentences(content + "\n" + finalAcceptedText).filter(
      (s) => content.includes(s) && finalAcceptedText.includes(s)
    );
    const finalPhraseOveruse = overusedPhrase(content, "心当たりはありませんか", 1);
    const finalAshitaBudgetOk = ashitaKaraUsed + countAshitaKara(content) <= 3;
    // 2026-10-12: 발행 중단은 "잘못된 내용·손상된 텍스트"에만 한정한다.
    // 문체 지적·중복 문장·정형구는 재생성으로 개선을 시도하고,
    // 남아도 경고만 남기고 발행한다 (중복 문장은 발행 파이프라인의 중복 제거 단계가 정리).
    if (!content.trim() || content.trim().length < 300 || finalBlocking.length > 0) {
      throw new Error(`CHAPTER_QUALITY_INVALID: ${chapter.title} — ${[
        ...finalBlocking,
        content.trim().length < 300 ? "本文が極端に短い" : "",
        finalBlocking.includes("空の括弧・内部用語の混入") ? `발췌: ${debugArtifactExcerpt(content)}` : "",
      ].filter(Boolean).join("、")}`);
    }
    for (const w of [
      ...(finalMissing.length ? [`必須データ未引用（${finalMissing.join("・")}）`] : []),
      ...(tooShort(content, minChars) ? [`分量が目安未満（${content.length}字 / 基準${minChars}字）`] : []),
      ...finalStyle,
      ...(finalCrossDupes.length ? [`이전 챕터와 중복 문장 ${finalCrossDupes.length}건 (중복 제거 단계에서 정리)`] : []),
      ...(finalPhraseOveruse ? ["定型フレーズ過多"] : []),
      ...(!finalAshitaBudgetOk ? ["行動提案の定型回数超過"] : []),
    ]) {
      warnings.push(`${chapter.title}: ${w}`);
    }
    // 採用した章の「明日から」を使用回数に加算
    ashitaKaraUsed += countAshitaKara(content);

    return {
      chapterId: chapter.id,
      chapterTitle: chapter.title,
      content,
      tokensUsed: 0, // 個別集約は上部で合算済み
    };
  };

  // ── 2026-10-12: 챕터 병렬 생성 ──
  // 순차 생성은 챕터당 약 14초가 걸려 라이트(20장)만 280초 — Vercel 함수 한도(300초)에 걸렸다.
  // REPORT_CONCURRENCY(기본 3)로 배치 생성하면 전체 시간이 약 1/3로 줄어든다.
  // 배치 단위로 직전 배치의 요약을 넘겨 연속성을 유지하고, 장 간 중복은
  // 발행 파이프라인의 중복 제거 단계가 정리한다.
  const CONCURRENCY = Math.min(Math.max(Number(process.env.REPORT_CONCURRENCY ?? 3) || 3, 1), 5);
  console.log(`[gpt-service] plan=${planId} chapters=${planDef.chapters.length} concurrency=${CONCURRENCY}`);

  if (CONCURRENCY <= 1) {
    let prior = slice?.priorSummary ?? "";
    for (let i = sliceStart; i < sliceEnd; i++) {
      const r = await generateOne(i, prior);
      slots[i] = r;
      prior = summaryOf(r.content);
      onProgress?.(i + 1, planDef.chapters.length, planDef.chapters[i].title);
    }
  } else {
    let prior = slice?.priorSummary ?? "";
    for (let start = sliceStart; start < sliceEnd; start += CONCURRENCY) {
      const end = Math.min(start + CONCURRENCY, sliceEnd);
      const idxs = Array.from({ length: end - start }, (_, k) => start + k);
      const batch = await Promise.all(idxs.map((i) => generateOne(i, prior)));
      batch.forEach((r, k) => {
        slots[idxs[k]] = r;
      });
      prior = summaryOf(batch[batch.length - 1].content);
      onProgress?.(end, planDef.chapters.length, planDef.chapters[end - 1].title);
    }
  }

  const results = slots.filter((r): r is ChapterResult => r !== null);
  const sliceDone = sliceEnd >= planDef.chapters.length;

  return {
    planId,
    planName: planDef.nameJa,
    chapters: results,
    totalTokensUsed: totalTokens,
    inputTokens: totalInputTokens,
    outputTokens: totalOutputTokens,
    totalPages: results.length,
    generatedAt: new Date().toISOString(),
    warnings,
    sliceResult: slice
      ? {
          startIndex: sliceEnd,
          done: sliceDone,
          priorSummary: results.length ? summaryOf(results[results.length - 1].content) : (slice?.priorSummary ?? ""),
          ashitaKaraUsed,
        }
      : undefined,
  };
}

/** 単一チャプターのみ生成（結果ページの要約解説などに使用可能） */
export async function generateSingleChapter(
  apiKey: string,
  planId: PlanId,
  chapterIndex: number,
  data: SajuDataBlock | CompatDataBlock,
  userName = ""
): Promise<ChapterResult> {
  const planDef = getPlan(planId);
  const openai = createOpenAI(apiKey);
  const systemPrompt = `${planDef.systemRole}\n\n${planDef.outputRules}\n\n${planDef.context}`;
  const chapter = planDef.chapters[Math.min(chapterIndex, planDef.chapters.length - 1)];

  const dataText = planDef.needsCompat
    ? formatCompatDataForGPT(data as CompatDataBlock)
    : formatSajuDataForGPT(data as SajuDataBlock);

  const user = buildUserPrompt({
    userName,
    chapterIndex,
    totalChapters: planDef.chapters.length,
    chapterBlock: `## ${chapter.title}\n（分量の目安: ${chapter.wordCount}）\n\n${chapter.instruction}`,
    dataText,
    prevSummary: "",
  });

  const completion = await openai.chat.completions.create({
    model: planDef.gptModel,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: user },
    ],
    temperature: planDef.temperature,
    top_p: 0.9,
    max_tokens: planDef.maxTokensPerChapter,
  });

  return {
    chapterId: chapter.id,
    chapterTitle: chapter.title,
    content: completion.choices[0]?.message?.content?.trim() ?? "",
    tokensUsed: completion.usage?.total_tokens ?? 0,
  };
}
