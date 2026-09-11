import { NextRequest, NextResponse } from "next/server";
import { getOrder, markPaid } from "@/lib/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const { orderId } = await req.json();
  if (typeof orderId !== "string" || !orderId) {
    return NextResponse.json({ error: "orderId 필요" }, { status: 400 });
  }
  const order = getOrder(orderId);
  if (!order) return NextResponse.json({ error: "주문 없음" }, { status: 404 });

  // 실결제 환경에서는 webhook이 paid 처리하므로, 여기서는 pending만 처리
  if (order.status === "pending") {
    markPaid(orderId, "demo-txn");
  }
  return NextResponse.json({ ok: true, status: order.status });
}
