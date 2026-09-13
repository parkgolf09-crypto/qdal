import { NextRequest, NextResponse } from "next/server";
import { getKomojuSession, komojuConfigured, type KomojuSession } from "@/lib/komoju";
import { getOrder, markPaid } from "@/lib/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** KOMOJU 문서 기준: session.status는 pending | cancelled | complete (docs 표기 'completed'는 예시 오타 포함 — 둘 다 허용) */
function isSessionComplete(s: KomojuSession | null): boolean {
  if (!s) return false;
  const st = String(s.status ?? "").toLowerCase();
  return st === "complete" || st === "completed";
}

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
  if (isSessionComplete(session)) {
    // 편의점 결제(konbini)는 사용자가 매장에서 납부한 뒤 payment.status가 captured로 전환된다.
    // 세션 complete + payment.captured 조건이 맞을 때만 주문을 paid로 전환한다.
    const payStatus = String(session?.payment?.status ?? "").toLowerCase();
    if (payStatus === "" || payStatus === "captured") {
      markPaid(orderId, sessionId);
      return NextResponse.json({ paid: true });
    }
    // authorized (편의점 납부 대기) 상태 → 웹훅(payment.captured)에서 최종 전환
    return NextResponse.json({ paid: false, status: "authorized" });
  }
  return NextResponse.json({ paid: false, status: session?.status });
}
