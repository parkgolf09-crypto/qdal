import { NextRequest, NextResponse } from "next/server";
import { runReportIssuance } from "@/lib/report-pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * POST /api/report-pdf — 결제 후 리포트 즉시 발행(동기) 라우트
 *
 * 본체는 src/lib/report-pipeline.ts (공유 엔진)로 이관되었다.
 * 이 라우트는 동기(화면 즉시 열람) 경로만 담당하며,
 * 백그라운드 발행은 /api/report-issuance (waitUntil)가 담당한다.
 *
 * body: { productId, year, month, day, hour|null, gender, userName, email, orderId, ... }
 * 또는 (레거시 호환): { productId, saju, gender, ... }
 */
export async function POST(req: NextRequest) {
  const apiKey = process.env.OPENAI_API_KEY;
  // 고객 화면에 노출되는 문구이므로 일본어로 안내한다(기술 상세는 서버 로그에만).
  if (!apiKey) {
    console.error("[report-pdf] OPENAI_API_KEY 미설정 — 발행 불가");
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

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json(
      { error: "メールアドレスが必要です（解説レポートをメールで送信します）" },
      { status: 400 }
    );
  }
  if (!orderId) {
    const IS_PROD = process.env.VERCEL_ENV === "production" || process.env.NODE_ENV === "production";
    return NextResponse.json(
      {
        error: IS_PROD
          ? "ご注文情報が確認できません。決済完了ページからもう一度お試しください。"
          : "orderId 필요（결제 후 발행 대상）",
      },
      { status: 403 }
    );
  }

  const outcome = await runReportIssuance({
    apiKey,
    productId,
    email,
    orderId,
    userName,
    year: body.year === undefined || body.year === null || body.year === "" ? null : Number(body.year),
    month: body.month === undefined || body.month === null || body.month === "" ? null : Number(body.month),
    day: body.day === undefined || body.day === null || body.day === "" ? null : Number(body.day),
    hour: body.hour === null || body.hour === undefined || body.hour === "" ? null : Number(body.hour),
    gender: body.gender === "여" ? "여" : "남",
    personB:
      body.personB && typeof body.personB === "object"
        ? (body.personB as { year: number; month: number; day: number; hour: number | null; gender: "남" | "여"; userName?: string })
        : null,
    targetYear: body.targetYear ? Number(body.targetYear) : null,
    targetMonth: body.targetMonth ? Number(body.targetMonth) : null,
    saju: (body.saju ?? null) as Parameters<typeof runReportIssuance>[0]["saju"],
    background: false,
  });

  if (!outcome.ok) {
    return NextResponse.json(
      { error: outcome.error, ...(outcome.emailFailReason ? { emailFailReason: outcome.emailFailReason } : {}) },
      { status: outcome.status }
    );
  }

  const isProduction = process.env.VERCEL_ENV === "production" || process.env.NODE_ENV === "production";
  return NextResponse.json({
    ok: true,
    planId: outcome.planId,
    planName: outcome.planName,
    chapterCount: outcome.chapterCount,
    emailSaved: outcome.emailSaved,
    emailSent: outcome.emailSent,
    orderSaved: outcome.orderSaved,
    engineVersion: outcome.engineVersion,
    // 운영 고객 응답에는 PDF 본문/개인정보를 절대 반환하지 않는다.
    // 단, 메일 발송이 실패한 경우에는 화면에서 바로 저장할 수 있어야 한다 —
    // (메일이 유일한 전달 수단이라 실패하면 결제 고객이 아무것도 못 받는다)
    // 결제 완료 주문 + 같은 브라우저 세션에서만 도달하는 응답이므로 이때만 예외로 돌려준다.
    ...(isProduction && outcome.emailSent ? {} : {
      emailSaveReason: outcome.emailSaveReason,
      emailReason: outcome.emailReason,
      orderSaveReason: outcome.orderSaveReason,
      chapters: outcome.chapters,
      chaptersFull: outcome.chaptersFull,
      pdfBase64: outcome.pdfBase64,
    }),
  });
}
