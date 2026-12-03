import { NextRequest, NextResponse } from "next/server";
import { chaptersForTier, resolveTier, isProductTier } from "@/lib/product-mapping";
import { generateChapters } from "@/lib/chapters-runtime";
import { buildSajuDataJson, buildCompatJson } from "@/lib/saju-json";
import type { SajuResult } from "@/engine/saju-engine";
import type { YongSinResult } from "@/engine/yong-sin-calculator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * POST /api/report — (레거시 호환 라우트)
 * 클라이언트가 기존 계약(sajuJson + tier)으로 호출하는 경우를 위해 유지한다.
 * 새 통합 라우트는 /api/saju/report 를 사용한다.
 */
function err(msg: string, status = 400) {
  return NextResponse.json({ error: msg }, { status });
}

export async function POST(req: NextRequest) {
  // 레거시 동기 생성 라우트 — 결제 게이트가 없고 Workers CPU 제한으로 어차피 완주 불가.
  // 무료 플랜 악용(토큰 소모·무결제 리포트) 방지를 위해 비활성화. 로컬 테스트 시에만 ENABLE_LEGACY_REPORT_API=1.
  if (process.env.ENABLE_LEGACY_REPORT_API !== "1") {
    return err("このエンドポイントは現在ご利用いただけません。", 403);
  }
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return err("OPENAI_API_KEY が設定されていません。sajujp-site/.env.local にキーを入れてください。", 503);
  }

  try {
    const body = await req.json();
    // productId 우선, 없으면 tier로 정규화 (매핑 불일치 원천 차단)
    const tier = resolveTier({ productId: body.productId, tier: body.tier });
    const saju = body.saju as SajuResult | undefined;
    const yongSin = body.yongSin as YongSinResult | undefined;
    const yearlyLuck = (body.yearlyLuck ?? []) as { year: number; stem: { han: string }; branch: { han: string }; tenGod: { name: string } }[];
    const gender: "남" | "여" = body.gender === "여" ? "여" : "남";
    const userName = typeof body.userName === "string" ? body.userName.trim().slice(0, 40) : "";
    const compat = body.compat as
      | { sajuA: SajuResult; sajuB: SajuResult; genderA: string; genderB: string; score?: number; grade?: string }
      | undefined;

    if (!isProductTier(tier)) return err("잘못된 tier 값입니다");
    if (!saju && !compat) return err("saju 데이터가 필요합니다");
    if (saju && (!saju.yearPillar || !saju.dayPillar)) {
      return err("saju 데이터가 올바르지 않습니다 (사주 계산을 먼저 수행하세요)");
    }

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

    // ── 상품 → 챕터 목록 (매핑 테이블 단일 출처) ──
    const chapters = chaptersForTier(tier);

    // ── 공용 생성기: 품질 검증 + 재시도 + 연속성 유지 ──
    const results = await generateChapters(
      apiKey,
      chapters,
      { sajuJsonText: JSON.stringify(sajuJson, null, 2), userName, tier }
    );

    return NextResponse.json({
      tier,
      chapters: results,
      generatedAt: new Date().toISOString(),
      sajuJson,
    });
  } catch (e: unknown) {
    const raw = e instanceof Error ? e.message : "GPT report error";
    // 고객에게는 일본어 안내만 노출. 기술 상세는 서버 로그에만 기록.
    let msg = "現在レポートを生成できない状態です。しばらくしてからもう一度お試しください。";
    if (raw.includes("429") || raw.toLowerCase().includes("no credits") || raw.includes("insufficient_quota")) {
      msg = "大変申し訳ございません。現在鑑定文の生成環境が混み合っております。時間をおいてもう一度お試しください。";
    } else if (raw.includes("401")) {
      msg = "大変申し訳ございません。鑑定システムの設定に問題があります。運営までお問い合わせください。";
    }
    console.error("[report] raw error:", raw);
    return err(msg, 502);
  }
}
