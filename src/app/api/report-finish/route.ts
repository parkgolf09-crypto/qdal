import { NextRequest, NextResponse } from "next/server";
import { getOrder } from "@/lib/orders";
import { runReportIssuance } from "@/lib/report-pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * POST /api/report-finish — 분할 생성된 챕터의 마무리 (스키마 검증→PDF→claim→이메일)
 *
 * body: report-issuance와 동일 + chapters: [{chapterId, chapterTitle, content}],
 *       tokenTotals: {input, output, total}
 *
 * GPT 생성을 하지 않으므로 CPU 부담이 작다 — PDF 렌더링 + 이메일 발송만 수행.
 * 결제 게이트(paid)·발행 1회 보장(claim)·스키마 게이트는 runReportIssuance 내부에서 동일 적용.
 */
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
  const chapters = Array.isArray(body.chapters) ? body.chapters : null;

  if (!productId || !orderId) return NextResponse.json({ error: "productId/orderId 필요" }, { status: 400 });
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "メールアドレスが必要です" }, { status: 400 });
  }
  if (!chapters || chapters.length === 0) {
    return NextResponse.json({ error: "생성된 챕터가 없습니다" }, { status: 400 });
  }
  // 챕터 내용은 서버 스키마 게이트가 다시 검증한다 — 여기서는 형태만 확인
  const cleanChapters = chapters
    .filter(
      (c): c is { chapterId: string; chapterTitle: string; content: string } =>
        !!c && typeof c === "object" &&
        typeof (c as { chapterId?: unknown }).chapterId === "string" &&
        typeof (c as { chapterTitle?: unknown }).chapterTitle === "string" &&
        typeof (c as { content?: unknown }).content === "string"
    )
    .map((c) => ({ ...c, tokensUsed: 0 }));
  if (cleanChapters.length === 0) {
    return NextResponse.json({ error: "유효한 챕터가 없습니다" }, { status: 400 });
  }

  const order = await getOrder(orderId);
  if (!order) return NextResponse.json({ error: "주문을 찾을 수 없습니다" }, { status: 404 });
  if (order.status !== "paid") {
    return NextResponse.json(
      { error: "決済が完了していないため、レポートを発行できません。決済をお済みください。" },
      { status: 402 }
    );
  }

  const year = body.year === undefined || body.year === null || body.year === "" ? null : Number(body.year);
  const month = body.month === undefined || body.month === null || body.month === "" ? null : Number(body.month);
  const day = body.day === undefined || body.day === null || body.day === "" ? null : Number(body.day);
  const hour = body.hour === null || body.hour === undefined || body.hour === "" ? null : Number(body.hour);
  const gender = body.gender === "여" ? ("여" as const) : ("남" as const);
  const personB =
    body.personB && typeof body.personB === "object"
      ? (body.personB as { year: number; month: number; day: number; hour: number | null; gender: "남" | "여"; userName?: string })
      : null;
  const tt = (body.tokenTotals ?? {}) as Record<string, unknown>;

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
    precomputedChapters: cleanChapters,
    tokenTotals: {
      input: Number(tt.input) || 0,
      output: Number(tt.output) || 0,
      total: Number(tt.total) || 0,
    },
  });

  if (!outcome.ok) {
    return NextResponse.json({ error: outcome.error, emailFailReason: outcome.emailFailReason }, { status: outcome.status });
  }
  return NextResponse.json({
    ok: true,
    orderId,
    chapters: outcome.chapters,
    chaptersFull: outcome.chaptersFull,
    pdfBase64: outcome.pdfBase64,
    emailSent: outcome.emailSent,
    emailReason: outcome.emailReason,
  });
}
