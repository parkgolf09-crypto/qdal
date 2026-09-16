import { NextRequest, NextResponse } from "next/server";
import { waitUntil } from "@vercel/functions";
import { getOrder } from "@/lib/orders";
import { runReportIssuance, type ReportIssuanceOutcome } from "@/lib/report-pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * POST /api/report-issuance — 리포트 발행 시작 (백그라운드 생성)
 *
 * body: { productId, email, orderId, userName?, year?, month?, day?, hour?, gender?, saju? }
 *
 * 응답은 즉시 { started: true } — 실제 생성은 waitUntil로 백그라운드에서 계속되며
 * 고객이 탭을 닫아도 PDF 생성→이메일 발송이 완료된다.
 * (Vercel Functions의 waitUntil은 함수 응답 후에도 실행을 계속 보장한다)
 *
 * 진행 확인: GET /api/report-issuance?order=SJ-...
 * 결제 게이트(paid)·발행 1회 보장(claim)은 runReportIssuance 내부에서 동일 적용 — 우회 불가.
 */
export async function POST(req: NextRequest) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "OPENAI_API_KEY 미설정", status: 503 }, { status: 503 });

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
    return NextResponse.json({ error: "メールアドレスが必要です（解説レポートをメールで送信します）" }, { status: 400 });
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

  // 주문 존재 여부만 선검증(즉시 피드백) — 실제 paid 게이트·claim은 파이프라인 내부에서 재적용
  const order = await getOrder(orderId);
  if (!order) return NextResponse.json({ error: "주문을 찾을 수 없습니다" }, { status: 404 });
  if (order.status !== "paid") {
    return NextResponse.json(
      { error: "決済が完了していないため、レポートを発行できません。決済をお済みください。" },
      { status: 402 }
    );
  }

  const input = {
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
    background: true,
  };

  const startedAt = Date.now();
  waitUntil(
    runReportIssuance(input)
      .then((out: ReportIssuanceOutcome) => {
        if (out.ok) {
          console.log(
            `[report-issuance] bg completed ${orderId} in ${Math.round((Date.now() - startedAt) / 1000)}s ` +
              `chapters=${out.chapterCount} emailSent=${out.emailSent} orderSaved=${out.orderSaved}`
          );
        } else {
          console.error(`[report-issuance] bg failed ${orderId}: ${out.error.slice(0, 160)} (status=${out.status})`);
        }
      })
      .catch((e) => console.error(`[report-issuance] bg crashed ${orderId}:`, e instanceof Error ? e.message : e))
  );

  return NextResponse.json({ started: true, orderId });
}

/**
 * GET /api/report-issuance?order=SJ-... — 발행 상태 폴링 (deliver 페이지용)
 * 주문 메타데이터만 반환 — 사주 내용·개인정보 미포함.
 */
export async function GET(req: NextRequest) {
  const orderId = new URL(req.url).searchParams.get("order") ?? "";
  if (!orderId) return NextResponse.json({ error: "order 파라미터 필요" }, { status: 400 });

  const order = await getOrder(orderId);
  if (!order) return NextResponse.json({ error: "주문을 찾을 수 없습니다" }, { status: 404 });

  return NextResponse.json({
    orderId: order.id,
    status: order.status,
    issuedAt: order.issuedAt ?? null,
    productId: order.productId,
  });
}
