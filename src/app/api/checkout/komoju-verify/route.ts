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
  const order = await getOrder(orderId);
  if (!order) return NextResponse.json({ paid: false, error: "주문 없음" }, { status: 404 });

  if (order.status === "paid") return NextResponse.json({ paid: true });

  if (!komojuConfigured()) {
    // 데모 모드: 즉시 완료 처리
    markPaid(orderId, "demo-komoju");
    return NextResponse.json({ paid: true, demo: true });
  }

  const session = await getKomojuSession(sessionId);
  const payStatus = String(session?.payment?.status ?? "").toLowerCase();

  // payment.captured가 최종 기준. 세션 complete여도 payment가 captured 전이면 대기.
  // (API pay 경로로 결제 시 session.status가 pending에 머물 수 있음 — 2026-09-13 테스트에서 확인)
  if (payStatus === "captured" || (isSessionComplete(session) && payStatus === "")) {
    markPaid(orderId, sessionId);
    return NextResponse.json({ paid: true });
  }
  // 편의점 결제(konbini) 등: 사용자가 매장에서 납부하면 payment.captured 웹훅이 최종 전환
  if (payStatus === "authorized") {
    return NextResponse.json({ paid: false, status: "authorized" });
  }
  return NextResponse.json({ paid: false, status: session?.status });
}
