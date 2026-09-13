import { NextRequest, NextResponse } from "next/server";
import { getStripeSession, stripeConfigured } from "@/lib/stripe";
import { getOrder, markPaid } from "@/lib/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const { orderId, sessionId } = await req.json();
  if (typeof orderId !== "string" || typeof sessionId !== "string") {
    return NextResponse.json({ paid: false, error: "orderId/sessionId 필요" }, { status: 400 });
  }
  const order = await getOrder(orderId);
  if (!order) return NextResponse.json({ paid: false, error: "주문 없음" }, { status: 404 });

  if (order.status === "paid") return NextResponse.json({ paid: true });

  if (!stripeConfigured()) {
    // 데모 모드 (프로덕션에서는 호출되지 않음 — Stripe 미설정 시 KOMOJU 경로를 사용)
    return NextResponse.json({ paid: false, error: "Stripe 미설정" }, { status: 503 });
  }

  const session = await getStripeSession(sessionId);
  const payStatus = String(session?.payment_status ?? "").toLowerCase();
  if (payStatus === "paid") {
    markPaid(orderId, sessionId);
    return NextResponse.json({ paid: true });
  }
  return NextResponse.json({ paid: false, status: payStatus || session?.status });
}
