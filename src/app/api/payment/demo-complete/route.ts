import { NextRequest, NextResponse } from "next/server";
import { getOrder, markPaid } from "@/lib/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 데모 결제 완료 (Paddle/KOMOJU 키 없는 환경용 모의 결제).
 *
 * ⚠️ 보안: 이 엔드포인트는 orderId만으로 paid 전환이 가능하므로 프로덕션에서는
 * 반드시 차단한다 (실결제 없이 리포트를 무료로 받는 우회로가 된다).
 * 데모 흐름 자체가 프로덕션에서 생성되지 않지만(체크아웃 라우트가 503 반환),
 * 방어적으로 이중 차단한다.
 */
export async function POST(req: NextRequest) {
  const isProd = process.env.VERCEL_ENV === "production" || process.env.NODE_ENV === "production";
  if (isProd) {
    return NextResponse.json({ error: "デモ決済は利用できません" }, { status: 403 });
  }

  const { orderId } = await req.json();
  if (typeof orderId !== "string" || !orderId) {
    return NextResponse.json({ error: "orderId 필요" }, { status: 400 });
  }
  const order = await getOrder(orderId);
  if (!order) return NextResponse.json({ error: "주문 없음" }, { status: 404 });

  // 실결제 환경에서는 webhook이 paid 처리하므로, 여기서는 pending만 처리
  if (order.status === "pending") {
    await markPaid(orderId, "demo-txn");
    return NextResponse.json({ ok: true, status: "paid" });
  }
  return NextResponse.json({ ok: true, status: order.status });
}
