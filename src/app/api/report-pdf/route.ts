import { NextRequest, NextResponse } from "next/server";
import { CHAPTERS, PRODUCT_CHAPTERS, PRODUCT_CONTEXT, SYSTEM_PROMPT, type ProductTier } from "@/lib/chapters";
import { buildSajuDataJson, buildCompatJson } from "@/lib/saju-json";
import { generateReportPdf } from "@/lib/report-pdf";
import { sendReportEmail } from "@/lib/mailer";
import { saveCustomerEmail, supabaseConfigured } from "@/lib/supabase";
import { findProduct, TEMPLATE } from "@/lib/catalog";
import type { SajuResult } from "@/engine/saju-engine";
import type { YongSinResult } from "@/engine/yong-sin-calculator";
import { join } from "node:path";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

function err(msg: string, status = 400) {
  return NextResponse.json({ error: msg }, { status });
}

export async function POST(req: NextRequest) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return err("OPENAI_API_KEY 미설정", 503);

  try {
    const body = await req.json();
    const tier = (typeof body.tier === "string" && body.tier in PRODUCT_CHAPTERS ? body.tier : "basic") as ProductTier;
    const saju = body.saju as SajuResult | undefined;
    const yongSin = body.yongSin as YongSinResult | undefined;
    const yearlyLuck = (body.yearlyLuck ?? []) as { year: number; stem: { han: string }; branch: { han: string }; tenGod: { name: string } }[];
    const gender: "남" | "여" = body.gender === "여" ? "여" : "남";
    const userName = typeof body.userName === "string" ? body.userName.trim().slice(0, 40) : "";
    const email = typeof body.email === "string" ? body.email.trim() : "";
    const orderId = typeof body.orderId === "string" ? body.orderId : "";
    const compat = body.compat as
      | { sajuA: SajuResult; sajuB: SajuResult; genderA: string; genderB: string; score?: number; grade?: string }
      | undefined;

    if (!saju && !compat) return err("saju 데이터가 필요합니다");
    if (!email) return err("이메일이 필요합니다 (해석지를 이메일로 발송합니다)");

    const product = findProduct(
      tier === "compat" ? "saju-compat" :
      tier === "wealth" ? "saju-wealth" :
      tier === "monthly" ? "saju-monthly" :
      tier === "yearly" ? "saju-yearly" :
      tier === "full" ? "saju-full" :
      tier === "premium" ? "saju-premium" :
      tier === "standard" ? "saju-standard" : "saju-light"
    );
    const productName = product?.name ?? "四柱推命鑑定";

    // ── 0) 이메일만 Supabase 자동 저장 (결제/리포트 성공 여부와 무관하게 수집) ──
    const emailSave = await saveCustomerEmail(email, `report:${tier}:${orderId}`);

    // ── 1) 챕터별 GPT 해석 ──
    const openai = new OpenAICompat(apiKey);
    const systemPrompt = SYSTEM_PROMPT + "\n\n【今回の鑑定】\n" + PRODUCT_CONTEXT[tier];

    let sajuJson: Record<string, unknown>;
    let pillarsText = "";
    let birthText = "";
    if (tier === "compat" && compat) {
      sajuJson = buildCompatJson(compat.sajuA, compat.sajuB, compat.genderA, compat.genderB) as unknown as Record<string, unknown>;
      if (compat.score) sajuJson.engine_score = { score: compat.score, grade: compat.grade ?? "" };
      const p = (s: SajuResult) => [s.yearPillar, s.monthPillar, s.dayPillar, s.hourPillar].map((x) => x ? `${x.stem.han}${x.branch.han}` : "----").join(" ");
      pillarsText = `A: ${p(compat.sajuA)}\nB: ${p(compat.sajuB)}`;
      birthText = `A: ${compat.sajuA.lunarDate.year}.${compat.sajuA.lunarDate.month}.${compat.sajuA.lunarDate.day} / B: ${compat.sajuB.lunarDate.year}.${compat.sajuB.lunarDate.month}.${compat.sajuB.lunarDate.day}`;
    } else if (saju && yongSin) {
      const sj = buildSajuDataJson(saju, yongSin, gender, yearlyLuck);
      sajuJson = sj as unknown as Record<string, unknown>;
      const line = (label: string, p: typeof saju.yearPillar) => `${label}: ${p.stem.han}${p.branch.han}　${p.stem.kor}${p.branch.kor}`;
      pillarsText = [
        line("年柱", saju.yearPillar),
        line("月柱", saju.monthPillar),
        line("日柱", saju.dayPillar),
        saju.hourPillar ? line("時柱", saju.hourPillar) : "時柱: （時間不明）",
        "",
        `日干: ${sj.day_master.element}／${sj.day_master.strength}`,
        `用神: ${sj.day_master.useful_god}　格局: ${sj.gyeokGuk}`,
        `五行: 木${saju.elementCount.목} 火${saju.elementCount.화} 土${saju.elementCount.토} 金${saju.elementCount.금} 水${saju.elementCount.수}`,
      ].join("\n");
      birthText = `${saju.lunarDate.year}年${saju.lunarDate.month}月${saju.lunarDate.day}日（旧暦）${gender === "남" ? "男性" : "女性"}`;
    } else {
      return err("saju/yongSin 데이터 필요");
    }
    const sajuJsonText = JSON.stringify(sajuJson, null, 2);

    const chapterIds = PRODUCT_CHAPTERS[tier];
    const chapters = chapterIds.map((id) => CHAPTERS[id]).filter(Boolean);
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
        `上記の指示に従い、章タイトル「${ch.title}」で本章を執筆してください。`,
      ].filter(Boolean).join("\n");

      const content = await openai.chapter(systemPrompt, userPrompt, Math.min(Math.round(ch.targetChars * 1.6), 4000));
      results.push({ id: ch.id, title: ch.title, content, targetChars: ch.targetChars });
      prevSummary = content.slice(-300);
    }

    // ── 2) PDF 생성 (표지 템플릿 자동 매칭 + 첫 장 이름) ──
    const templatePath = product ? join(process.cwd(), "public", TEMPLATE(product.template)) : "";
    const pdf = await generateReportPdf({
      userName,
      productName,
      templatePngPath: templatePath,
      chapters: results,
      pillarsText,
      birthText,
    });

    // ── 3) 이메일 발송 ──
    const mail = await sendReportEmail({ to: email, userName, productName, pdf });

    return NextResponse.json({
      ok: true,
      emailSaved: emailSave.saved,
      emailSaveReason: emailSave.reason,
      emailSent: mail.sent,
      emailReason: mail.reason,
      chapters: results.map((r) => ({ id: r.id, title: r.title, chars: r.content.length })),
      pdfBase64: Buffer.from(pdf).toString("base64"),
      pdfBytes: pdf.length,
    });
  } catch (e: unknown) {
    const raw = e instanceof Error ? e.message : "리포트 생성 오류";
    let msg = raw;
    if (raw.includes("429") || raw.toLowerCase().includes("no credits")) {
      msg = "OpenAI 크레딧 소진 (429). platform.openai.com에서 크레딧을 확인하세요.";
    } else if (raw.includes("401")) {
      msg = "OPENAI_API_KEY 무효 (401)";
    }
    return err(msg, 502);
  }
}

/** OpenAI 클라이언트 래퍼 (route와 report-pdf 양쪽에서 model 일관 유지) */
import OpenAI from "openai";
class OpenAICompat {
  private c: OpenAI;
  constructor(key: string) { this.c = new OpenAI({ apiKey: key }); }
  async chapter(system: string, user: string, maxTokens: number): Promise<string> {
    const r = await this.c.chat.completions.create({
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
      temperature: 0.7,
      top_p: 0.9,
      max_tokens: maxTokens,
    });
    return r.choices[0]?.message?.content ?? "";
  }
}
