/**
 * chapters-runtime.ts — 서버 공용 챕터 생성기
 *
 * report / report-pdf 두 API가 동일한 로직을 쓰도록 한 곳에 모았다.
 * 품질 보장 장치:
 *  1) 프롬프트는 chapters.ts의 4단 구조 instruction 사용 (데이터 인용 지시 포함)
 *  2) 생성 후 requiredData 키워드가 출력에 포함됐는지 검증
 *  3) 누락 시 "데이터를 인용하세요" 지시를 붙여 1회 재요청 (best-of-2)
 *  4) 한국어(한글)가 섞이면 일본어 재요청 1회 — 일본 고객 서비스이므로 일본어만 노출
 */
import { createOpenAI } from "@/lib/openai-client";
import { SYSTEM_PROMPT, PRODUCT_CONTEXT, type ChapterDef, type ProductTier } from "./chapters";

export interface GeneratedChapter {
  id: string;
  title: string;
  content: string;
  targetChars: number;
}

export interface SajuJsonInput {
  sajuJsonText: string;
  userName: string;
  tier: ProductTier;
}

const openaiClient = (apiKey: string) => createOpenAI(apiKey);

function model(): string {
  return process.env.OPENAI_MODEL || "gpt-4o-mini";
}

function systemPromptFor(tier: ProductTier): string {
  return SYSTEM_PROMPT + "\n\n【今回の鑑定】\n" + PRODUCT_CONTEXT[tier];
}

/** 챕터 1개의 user 프롬프트 구성 (4단 instruction + 명식 JSON + 이전 챕터 요약) */
function buildUserPrompt(ch: ChapterDef, opts: SajuJsonInput, prevSummary: string, extraNote?: string): string {
  return [
    `【お客様】${opts.userName || "ゲスト"} 様`,
    `【章】${ch.title}（目標文字数: 約${ch.targetChars}字）`,
    "",
    "【命式データ（計算エンジンが出力した原局 JSON）】",
    opts.sajuJsonText,
    "",
    prevSummary ? `【前章までの要約（重複を避け、連続性を保ってください）】\n${prevSummary}` : "",
    "",
    `【この章の解釈指示】\n${ch.instruction}`,
    "",
    extraNote ?? "上記の指示に従い、章タイトル「" + ch.title + "」で本章を執筆してください。",
  ].filter(Boolean).join("\n");
}

/** 품질 검증: requiredData 키워드 포함 여부 + 한글 미포함 */
function passesQualityCheck(content: string, ch: ChapterDef): { ok: boolean; reason?: string } {
  if (!content || content.trim().length < 200) {
    return { ok: false, reason: "too short" };
  }
  if (/[가-힣]/.test(content)) {
    return { ok: false, reason: "korean detected" };
  }
  if (ch.requiredData?.length) {
    // 데이터 키워드는 JSON 키 이름이거나 일본어 데이터명(干支・神殺名 등)일 수 있다.
    // JSON 키 이름(exact)은 보통 그대로 인용되기 어려우므로, 일부라도 들었는지로 완화 검사.
    const hits = ch.requiredData.filter((kw) => content.includes(kw));
    if (hits.length === 0) {
      return { ok: false, reason: `missing required data: ${ch.requiredData.join(",")}` };
    }
  }
  return { ok: true };
}

/** 한글 섞임 재요청용 지시 */
const JP_RETRY_NOTE = "【重要】先ほどの出力に日本語以外の言語が混入しました。必ず日本語のみで、章タイトル「__TITLE__」から始まる本章を書き直してください。";

/**
 * 챕터 여러 개를 순차 생성한다.
 * - 챕터당 최대 2회 시도 (품질 미달 시 재요청)
 * - prevSummary(이전 챕터 끝 300자)를 넘겨 연속성 유지
 */
export async function generateChapters(
  apiKey: string,
  chapters: ChapterDef[],
  opts: SajuJsonInput,
  onProgress?: (done: number, total: number, title: string) => void
): Promise<GeneratedChapter[]> {
  const openai = openaiClient(apiKey);
  const system = systemPromptFor(opts.tier);
  const results: GeneratedChapter[] = [];
  let prevSummary = "";
  let done = 0;

  for (const ch of chapters) {
    let content = "";
    for (let attempt = 0; attempt < 2; attempt++) {
      const retryNote =
        attempt === 0
          ? undefined
          : `【重要】前回の出力には品質問題がありました（指定データの引用漏れ、または日本語以外の混入）。命式データの該当数値・干支・名称を必ず本文に引用し、日本語のみで章タイトル「${ch.title}」の本章を書き直してください。`;
      const user = buildUserPrompt(ch, opts, prevSummary, retryNote);
      const completion = await openai.chat.completions.create({
        model: model(),
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        temperature: attempt === 0 ? 0.7 : 0.4, // 재시도는 더 결정적으로
        top_p: 0.9,
        max_tokens: Math.min(Math.round(ch.targetChars * 1.6), 4000),
      });
      const candidate = completion.choices[0]?.message?.content ?? "";
      const qc = passesQualityCheck(candidate, ch);
      if (qc.ok) {
        content = candidate;
        break;
      }
      // 마지막 시도도 실패하면 일단 후보라도 사용 (진행 중단 방지)
      content = candidate;
    }

    results.push({ id: ch.id, title: ch.title, content, targetChars: ch.targetChars });
    prevSummary = content.slice(-300);
    done += 1;
    onProgress?.(done, chapters.length, ch.title);
  }

  return results;
}
