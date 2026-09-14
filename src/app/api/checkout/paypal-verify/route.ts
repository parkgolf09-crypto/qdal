import { NextRequest, NextResponse } from "next/server";
import { getPaypalOrder, capturePaypalOrder } from "@/lib/paypal";
import { getOrder, markPaid } from "@/lib/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/checkout/paypal-verify — PayPal 복귀 검증 (komoju-verify와 동일 역할)
 * body: { orderId, paypalOrderId }
 *
 * 보안: PayPal Orders API를 서버 간 조회/캡처(키 인증)해 COMPLETED일 때만
 * 주문을 paid로 전환한다. reference_id(=우리 orderId) 일치도 확인해
 * 다른 PayPal 주문 id로 타 주문을 결제 처리하는 것을 차단한다.
 * 미완료(PENDING/APPROVED 등)는 paid:false — 무료 리포트 우회 불가.
 */
export async function POST(req: NextRequest) {
  try {
    return await handle(req);
  } catch (e) {
    console.error("[paypal-verify]", e instanceof Error ? e.message : e);
    return NextResponse.json({ paid: false, error: "PayPal検証エラー" }, { status: 502 });
  }
}

async function handle(req: NextRequest) {
  const { orderId, paypalOrderId } = await req.json();
  if (typeof orderId !== "string" || typeof paypalOrderId !== "string") {
    return NextResponse.json({ paid: false, error: "orderId/paypalOrderId 필요" }, { status: 400 });
  }

  const order = await getOrder(orderId);
  if (!order) return NextResponse.json({ paid: false, error: "주문 없음" }, { status: 404 });

  if (order.status === "paid") return NextResponse.json({ paid: true });

  // PayPal 주문 상태 확인 (서버 간 — 클라이언트 주장은 신뢰하지 않음)
  let po = await getPaypalOrder(paypalOrderId);
  if (!po) return NextResponse.json({ paid: false, status: "not_found" }, { status: 404 });

  // 주문 바인딩: PayPal 주문의 reference_id/custom_id가 우리 orderId와 일치해야 함
  const bound =
    po.purchase_units?.[0]?.reference_id === orderId ||
    po.purchase_units?.[0]?.custom_id === orderId;
  if (!bound) {
    console.warn(`[paypal-verify] order binding mismatch: ${orderId} vs paypal ${po.id}`);
    return NextResponse.json({ paid: false, error: "order binding mismatch" }, { status: 400 });
  }

  // 아직 승인만 된 상태면 서버가 capture 진행 (고객은 approve까지 마친 상태)
  if (po.status === "APPROVED") {
    const captured = await capturePaypalOrder(paypalOrderId);
    if (!captured) {
      return NextResponse.json({ paid: false, status: "capture_failed" }, { status: 502 });
    }
    po = captured;
  }

  const pu = po.purchase_units?.[0];
  const capStatus = pu?.payments?.captures?.[0]?.status ?? "";
  if (po.status === "COMPLETED" || capStatus === "COMPLETED") {
    const ok = await markPaid(orderId, paypalOrderId);
    if (!ok) {
      return NextResponse.json(
        { paid: false, error: "주문 상태 갱신 실패 — 운영에 문의하세요" },
        { status: 500 }
      );
    }
    return NextResponse.json({ paid: true });
  }

  if (po.status === "DECLINED" || po.status === "VOIDED") {
    return NextResponse.json({ paid: false, status: po.status });
  }
  return NextResponse.json({ paid: false, status: po.status });
}
