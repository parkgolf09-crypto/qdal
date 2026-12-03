import { NextRequest, NextResponse } from "next/server";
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
 * 응답은 즉시 { started: true } — 실제 생성은 동기 실행 또는 폴링으로 처리.
 * (Cloudflare Workers 호환성을 위해 @vercel/functions waitUntil 제거)
 *
 * 진행 확인: GET /api/report-issuance?order=SJ-...
 * 결제 게이트(paid)·발행 1회 보장(claim)은 runReportIssuance 내부에서 동일 적용 — 우회 불가.
 */
export async function POST(req: NextRequest) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    console.error("[report-issuance] OPENAI_API_KEY 미설정 — 발행 불가");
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

  const issuanceTask = runReportIssuance(input).then((out: ReportIssuanceOutcome) => {
    if (out.ok) {
      console.log(
        `[report-issuance] completed ${orderId} in chapters=${out.chapterCount} emailSent=${out.emailSent}`
      );
    } else {
      console.error(`[report-issuance] failed ${orderId}: ${out.error.slice(0, 160)}`);
    }
  }).catch((e) => console.error(`[report-issuance] crashed:`, e instanceof Error ? e.message : e));

  // Cloudflare Workers에서는 응답 반환 후 isolate가 종료돼 백그라운드 Promise가 죽는다.
  // ctx.waitUntil로 실행 컨텍스트를 붙잡아 둬야 리포트 생성(GPT+PDF, 수 분)이 완료된다.
  // Vercel/Node에서는 waitUntil이 없으므로 그냥 두면 된다(프로세스가 살아있음).
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const { ctx } = getCloudflareContext();
    ctx.waitUntil(issuanceTask);
  } catch {
    /* Workers 컨텍스트가 아니면(Vercel/Node) 백그라운드 실행이 그대로 유지된다 */
  }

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
