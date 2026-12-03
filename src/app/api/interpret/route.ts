import { NextRequest, NextResponse } from "next/server";
import { createOpenAI } from "@/lib/openai-client";
import { OPENAI_MODEL } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function err(msg: string, status = 400) {
  return NextResponse.json({ error: msg }, { status });
}

const LEVEL_TEXT: Record<string, string> = {
  free: "無料ライト — 四柱の基本構造と日干の性格を、やさしい日本語で要約（500字程度）",
  standard: "スタンダード — 四柱・十星・用神・五行を総合し、恋愛/仕事/金運の観点で詳解（1000字程度）",
  premium: "プレミアム — 大運・歳運・神殺・格局まで含めた詳細解説と、実践的な行動指針（2000字程度）",
};

export async function POST(req: NextRequest) {
  // 무료 해석 엔드포인트 — 현재 프론트에서 호출하지 않는 dead code이며,
  // 결제 없이 GPT 토큰을 소모할 수 있는 유일한 무인증 경로라 비활성화한다.
  // (해석문은 결제 후 /api/report-step → /api/report-finish 에서만 생성)
  if (process.env.ENABLE_FREE_INTERPRET !== "1") {
    return err("この機能は現在ご利用いただけません。", 403);
  }
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return err(
      "OPENAI_API_KEY が設定されていません。sajujp-site/.env.local にキーを入れてください。",
      503
    );
  }

  try {
    const body = await req.json();
    const sajuData = body.sajuData;
    const level = typeof body.level === "string" && LEVEL_TEXT[body.level] ? body.level : "free";
    const product = typeof body.product === "string" ? body.product : "";
    if (!sajuData || typeof sajuData !== "object") return err("sajuData が必要です");

    const s = sajuData as {
      manseryeokText?: string;
      advancedText?: string;
      saju?: unknown;
      yongSin?: { summary?: string; finalSelection?: { element?: string; tenGod?: string } };
    };

    const openai = createOpenAI(apiKey);
    const systemPrompt =
      "あなたは韓国伝統・四柱推命の専門鑑定士です。与えられた命式データを正確に解釈し、" +
      "希望に満ちた実用的なアドバイスを日本語で提供してください。断定しすぎず、" +
      "参考情報である旨も最後に一言添えてください。マークダウンは使わず、改行のみで整形してください。";

    const userPrompt = [
      `鑑定商品: ${product || "四柱推命鑑定"}`,
      `解説レベル: ${LEVEL_TEXT[level]}`,
      "",
      "▼ 万歳力 計算結果 ▼",
      s.manseryeokText ?? "(なし)",
      "",
      s.advancedText ? "▼ 深度分析（納音・天干関係・格局）▼\n" + s.advancedText : "",
      s.yongSin?.summary ? `▼ 用神 要約 ▼\n${s.yongSin.summary}` : "",
      "",
      "この命式の総合鑑定文を書いてください。",
    ]
      .filter(Boolean)
      .join("\n");

    const completion = await openai.chat.completions.create({
      model: OPENAI_MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.7,
      max_tokens: level === "premium" ? 2500 : level === "standard" ? 1400 : 700,
    });

    const interpretation = completion.choices[0]?.message?.content ?? "";
    return NextResponse.json({ interpretation, model: OPENAI_MODEL });
  } catch (e: unknown) {
    const raw = e instanceof Error ? e.message : "GPT interpret error";
    // 고객에게는 일본어 안내만 노출. 기술 상세는 서버 로그에만 기록.
    let msg = "現在解説を生成できない状態です。しばらくしてからもう一度お試しください。";
    if (raw.includes("429") || raw.toLowerCase().includes("no credits") || raw.includes("insufficient_quota")) {
      msg = "大変申し訳ございません。現在鑑定文の生成環境が混み合っております。時間をおいてもう一度お試しください。";
    } else if (raw.includes("401")) {
      msg = "大変申し訳ございません。鑑定システムの設定に問題があります。運営までお問い合わせください。";
    }
    console.error("[interpret] raw error:", raw);
    return err(msg, 502);
  }
}
