import { NextRequest, NextResponse } from "next/server";
import { getOrder } from "@/lib/orders";
import { runReportIssuance } from "@/lib/report-pipeline";
import { isValidYmd } from "@/lib/date-validation";
import type { ReportSliceState } from "@/lib/prompts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * POST /api/report-step — 분할 리포트 생성의 한 슬라이스 (Workers CPU 제한 대응)
 *
 * body: report-issuance와 동일 + slice: { startIndex, priorSummary, ashitaKaraUsed }
 * 서버가 슬라이스 크기를 정한다 (기본 4장 — 요청당 CPU를 무료 플랜 안에 유지).
 *
 * 응답: { ok, chaptersFull: [이번 슬라이스 챕터], sliceResult: { startIndex, done, priorSummary, ashitaKaraUsed } }
 * done=false면 클라이언트가 sliceResult를 다음 요청에 그대로 실어 보낸다.
 * PDF·이메일·claim은 /api/report-finish에서만 실행 — 이 엔드포인트는 GPT만 쓴다.
 */
const SLICE_CHAPTERS = 4;

export async function POST(req: NextRequest) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "大変申し訳ございません。現在レポートを作成できない状態です。運営までお問い合わせください。" },
      { status: 503 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "잘못된 요청 본문" }, { status: 400 });
  }

  const productId = typeof body.productId === "string" ? body.productId : "";
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const orderId = typeof body.orderId === "string" ? body.orderId : "";
  const userName = typeof body.userName === "string" ? body.userName : "";

  if (!productId || !orderId) return NextResponse.json({ error: "productId/orderId 필요" }, { status: 400 });
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "メールアドレスが必要です" }, { status: 400 });
  }

  const order = await getOrder(orderId);
  if (!order) return NextResponse.json({ error: "주문을 찾을 수 없습니다" }, { status: 404 });
  if (order.status !== "paid") {
    return NextResponse.json(
      { error: "決済が完了していないため、レポートを発行できません。決済をお済みください。" },
      { status: 402 }
    );
  }

  const rawSlice = (body.slice ?? {}) as Record<string, unknown>;
  const chapterSlice: ReportSliceState = {
    startIndex: Math.max(0, Math.floor(Number(rawSlice.startIndex) || 0)),
    priorSummary: typeof rawSlice.priorSummary === "string" ? rawSlice.priorSummary : "",
    ashitaKaraUsed: Math.max(0, Math.floor(Number(rawSlice.ashitaKaraUsed) || 0)),
    maxChapters: SLICE_CHAPTERS,
  };

  const year = body.year === undefined || body.year === null || body.year === "" ? null : Number(body.year);
  const month = body.month === undefined || body.month === null || body.month === "" ? null : Number(body.month);
  const day = body.day === undefined || body.day === null || body.day === "" ? null : Number(body.day);
  const hour = body.hour === null || body.hour === undefined || body.hour === "" ? null : Number(body.hour);
  const gender = body.gender === "여" ? ("여" as const) : ("남" as const);
  if (year !== null && month !== null && day !== null && !isValidYmd(year, month, day)) {
    return NextResponse.json({ error: "生年月日が正しくありません" }, { status: 400 });
  }
  const personB =
    body.personB && typeof body.personB === "object"
      ? (body.personB as { year: number; month: number; day: number; hour: number | null; gender: "남" | "여"; userName?: string })
      : null;

  const outcome = await runReportIssuance({
    apiKey,
    productId,
    email,
    orderId,
    userName,
    year,
    month,
    day,
    hour,
    gender,
    personB,
    targetYear: body.targetYear ? Number(body.targetYear) : null,
    targetMonth: body.targetMonth ? Number(body.targetMonth) : null,
    saju: (body.saju ?? null) as Parameters<typeof runReportIssuance>[0]["saju"],
    chapterSlice,
    sliceOnly: true,
  });

  if (!outcome.ok) {
    return NextResponse.json({ error: outcome.error }, { status: outcome.status });
  }
  return NextResponse.json({
    ok: true,
    orderId,
    chapters: outcome.chaptersFull ?? [],
    sliceResult: outcome.sliceResult ?? null,
    sliceTokens: outcome.sliceTokens ?? null,
  });
}
