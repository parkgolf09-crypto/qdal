import { NextRequest, NextResponse } from "next/server";
import { verifyPaypalWebhook } from "@/lib/paypal";
import { markPaid } from "@/lib/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/webhook/paypal — PAYMENT.CAPTURE.COMPLETED 백업 경로
 *
 * 보안: PayPal verify-webhook-signature API로 서명 검증 (fail-closed —
 * PAYPAL_WEBHOOK_ID 미설정·검증 실패 모두 400). verify-webhook-signature는
 * 원본 바디가 필요하므로 req.text()로 읽은 뒤 파싱한다.
 *
 * 멱등성: markPaid는 상태 갱신(PATCH)이므로 반복 수신에도 행이 늘어나지 않고,
 * 이미 paid인 주문에 재적용해도 무해. capture의 custom_id(=우리 orderId)로 바인딩.
 */
export async function POST(req: NextRequest) {
  const raw = await req.text();

  let event: unknown;
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "invalid payload" }, { status: 400 });
  }

  const ok = await verifyPaypalWebhook(req.headers, event);
  if (!ok) {
    return NextResponse.json({ error: "signature verification failed" }, { status: 400 });
  }

  try {
    const ev = event as {
      event_type?: string;
      resource?: {
        custom_id?: string;
        supplementary_data?: { related_ids?: { order_id?: string } };
        status?: string;
      };
    };

    const orderId = ev.resource?.custom_id;
    const completed =
      ev.event_type === "PAYMENT.CAPTURE.COMPLETED" &&
      (ev.resource?.status === "COMPLETED" || !ev.resource?.status);

    if (completed && orderId) {
      // transaction id: PayPal capture에는 order id가 별도 — related_ids에 있으면 사용
      const paypalOrderId = ev.resource?.supplementary_data?.related_ids?.order_id;
      await markPaid(orderId, paypalOrderId);
    }
    return NextResponse.json({ received: true });
  } catch {
    return NextResponse.json({ error: "processing error" }, { status: 500 });
  }
}
