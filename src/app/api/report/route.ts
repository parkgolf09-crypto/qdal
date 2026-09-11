import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { CHAPTERS, PRODUCT_CHAPTERS, PRODUCT_CONTEXT, SYSTEM_PROMPT, type ProductTier } from "@/lib/chapters";
import { buildSajuDataJson, buildCompatJson, type SajuDataJson } from "@/lib/saju-json";
import type { SajuResult } from "@/engine/saju-engine";
import type { YongSinResult } from "@/engine/yong-sin-calculator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

function err(msg: string, status = 400) {
  return NextResponse.json({ error: msg }, { status });
}

export async function POST(req: NextRequest) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return err("OPENAI_API_KEY が設定されていません。sajujp-site/.env.local にキーを入れてください。", 503);
  }

  try {
    const body = await req.json();
    const tier = (typeof body.tier === "string" && body.tier in PRODUCT_CHAPTERS ? body.tier : "basic") as ProductTier;
    const saju = body.saju as SajuResult | undefined;
    const yongSin = body.yongSin as YongSinResult | undefined;
    const yearlyLuck = (body.yearlyLuck ?? []) as { year: number; stem: { han: string }; branch: { han: string }; tenGod: { name: string } }[];
    const gender: "남" | "여" = body.gender === "여" ? "여" : "남";
    const userName = typeof body.userName === "string" ? body.userName.trim().slice(0, 40) : "";
    const compat = body.compat as
      | { sajuA: SajuResult; sajuB: SajuResult; genderA: string; genderB: string; score?: number; grade?: string }
      | undefined;

    if (!saju && !compat) return err("saju 데이터가 필요합니다");
    if (saju && (!saju.yearPillar || !saju.dayPillar)) {
      return err("saju 데이터가 올바르지 않습니다 (사주 계산을 먼저 수행하세요)");
    }

    const openai = new OpenAI({ apiKey });

    // ── 상품 컨텍스트 (시스템 프롬프트에 상품 성격 주입) ──
    const systemPrompt = SYSTEM_PROMPT + "\n\n【今回の鑑定】\n" + PRODUCT_CONTEXT[tier];

    // ── 원국 JSON 구성 ──
    let sajuJson: Record<string, unknown>;
    if (tier === "compat" && compat) {
      sajuJson = buildCompatJson(compat.sajuA, compat.sajuB, compat.genderA, compat.genderB);
      if (compat.score) sajuJson.engine_score = { score: compat.score, grade: compat.grade ?? "" };
    } else if (saju && yongSin) {
      sajuJson = buildSajuDataJson(saju, yongSin, gender, yearlyLuck) as unknown as Record<string, unknown>;
    } else {
      return err("saju/yongSin 데이터가 필요합니다");
    }
    const sajuJsonText = JSON.stringify(sajuJson, null, 2);

    // ── 상품 → 챕터 목록 ──
    const chapterIds = PRODUCT_CHAPTERS[tier];
    const chapters = chapterIds.map((id) => CHAPTERS[id]).filter(Boolean);

    // ── 순차 호출 (연속성: 이전 챕터 요약 전달) ──
    const results: { id: string; title: string; content: string; targetChars: number }[] = [];
    let prevSummary = "";

    for (const ch of chapters) {
      const userPrompt = [
        `【お客様】${userName || "ゲスト"} 様`,
        `【章】${ch.title}（目標文字数: 約${ch.targetChars}字）`,
        "",
        "【命式データ（計算エンジンが出力した原局 JSON）】",
        sajuJsonText,
        "",
        prevSummary ? `【前章までの要約（重複を避け、連続性を保ってください）】\n${prevSummary}` : "",
        "",
        `【この章の解釈指示】\n${ch.instruction}`,
        "",
        "上記の指示に従い、章タイトル「" + ch.title + "」で本章を執筆してください。",
      ].filter(Boolean).join("\n");

      const completion = await openai.chat.completions.create({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.7,
        top_p: 0.9,
        max_tokens: Math.min(Math.round(ch.targetChars * 1.6), 4000),
      });

      const content = completion.choices[0]?.message?.content ?? "";
      results.push({ id: ch.id, title: ch.title, content, targetChars: ch.targetChars });

      // 연속성 유지: 마지막 300자를 다음 챕터에 전달
      prevSummary = content.slice(-300);
    }

    return NextResponse.json({
      tier,
      chapters: results,
      generatedAt: new Date().toISOString(),
      sajuJson,
    });
  } catch (e: unknown) {
    const raw = e instanceof Error ? e.message : "GPT 해석 오류";
    let msg = raw;
    if (raw.includes("429") || raw.toLowerCase().includes("no credits")) {
      msg = "OpenAI 크레딧이 소진되었습니다. platform.openai.com에서 결제 수단/크레딧을 확인하세요. (429)";
    } else if (raw.includes("401")) {
      msg = "OPENAI_API_KEY가 유효하지 않습니다. .env.local 또는 시스템 환경변수를 확인하세요. (401)";
    }
    return err(msg, 502);
  }
}
