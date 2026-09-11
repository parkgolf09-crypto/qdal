import { NextRequest, NextResponse } from "next/server";
import { getKomojuSession, komojuConfigured } from "@/lib/komoju";
import { getOrder, markPaid } from "@/lib/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const { orderId, sessionId } = await req.json();
  if (typeof orderId !== "string" || typeof sessionId !== "string") {
    return NextResponse.json({ paid: false, error: "orderId/sessionId 필요" }, { status: 400 });
  }
  const order = getOrder(orderId);
  if (!order) return NextResponse.json({ paid: false, error: "주문 없음" }, { status: 404 });

  if (order.status === "paid") return NextResponse.json({ paid: true });

  if (!komojuConfigured()) {
    // 데모 모드: 즉시 완료 처리
    markPaid(orderId, "demo-komoju");
    return NextResponse.json({ paid: true, demo: true });
  }

  const session = await getKomojuSession(sessionId);
  if (session?.status === "complete" && session.payment?.status === "captured") {
    markPaid(orderId, sessionId);
    return NextResponse.json({ paid: true });
  }
  return NextResponse.json({ paid: false, status: session?.status });
}
