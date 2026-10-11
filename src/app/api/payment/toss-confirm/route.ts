import { NextRequest, NextResponse } from "next/server";
import { findProduct } from "@/lib/catalog";
import { getOrder, markPaid } from "@/lib/orders";
import { confirmTossPayment } from "@/lib/toss";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { paymentKey?: unknown; orderId?: unknown; amount?: unknown };
    const paymentKey = typeof body.paymentKey === "string" ? body.paymentKey.trim() : "";
    const orderId = typeof body.orderId === "string" ? body.orderId.trim() : "";
    const amount = Number(body.amount);
    if (!paymentKey || !orderId || !Number.isSafeInteger(amount) || amount <= 0) {
      return NextResponse.json({ error: "결제 승인 정보가 올바르지 않습니다." }, { status: 400 });
    }

    const order = await getOrder(orderId);
    if (!order) return NextResponse.json({ error: "주문을 찾을 수 없습니다." }, { status: 404 });
    const product = findProduct(order.productId);
    if (!product || product.price !== order.price || amount !== order.price) {
      return NextResponse.json({ error: "결제 금액 검증에 실패했습니다." }, { status: 400 });
    }
    if (order.method !== "toss") return NextResponse.json({ error: "Toss 주문이 아닙니다." }, { status: 400 });
    if (order.status === "paid") return NextResponse.json({ ok: true, orderId, alreadyPaid: true });

    const confirmed = await confirmTossPayment({ paymentKey, orderId, amount: order.price });
    if (!confirmed.ok) return NextResponse.json({ error: confirmed.error }, { status: confirmed.status });

    const saved = await markPaid(orderId, confirmed.paymentKey);
    if (!saved) return NextResponse.json({ error: "결제는 승인됐지만 주문 저장에 실패했습니다. 운영자에게 문의해 주세요." }, { status: 502 });
    return NextResponse.json({ ok: true, orderId });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "결제 승인에 실패했습니다." }, { status: 500 });
  }
}
