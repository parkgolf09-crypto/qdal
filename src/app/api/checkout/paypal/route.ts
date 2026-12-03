import { NextRequest, NextResponse } from "next/server";
import {
  createPaypalOrder,
  paypalConfigured,
  paypalApproveUrl,
} from "@/lib/paypal";
import { findProduct, isSellableProduct } from "@/lib/catalog";
import { createOrder, generateOrderId } from "@/lib/orders";
import { saveCustomerEmail } from "@/lib/supabase";
import { hasPurchaseConsent } from "@/lib/consent";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/checkout/paypal — PayPal 주문 생성 → approve URL로 리다이렉트
 * body: { productId, email? }
 *
 * PayPal 경로 활성 조건: PAYPAL_CLIENT_ID/PAYPAL_SECRET 설정.
 * 미설정이면 KOMOJU 경로로 폴백 (기존 동작 유지).
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (!hasPurchaseConsent(body)) {
      return NextResponse.json({ error: "利用規約・個人情報処理方針・返金ポリシーへの同意と、18歳以上の確認が必要です。" }, { status: 400 });
    }
    const product = findProduct(String(body.productId ?? ""));
    if (!product || !isSellableProduct(product.id))
      return NextResponse.json({ error: "商品が見つかりません" }, { status: 404 });

    // PayPal 미설정 → KOMOJU 폴백 (같은 요청으로 KOMOJU 세션 생성)
    if (!paypalConfigured()) {
      const origin = new URL(req.url).origin;
      const fb = await fetch(`${origin}/api/checkout/komoju`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const fd = await fb.json();
      return NextResponse.json(fd, { status: fb.status });
    }

    const email = typeof body.email === "string" ? body.email.trim() : "";
    const orderId = generateOrderId();

    // 주문 생성 — Supabase 필수 (프로덕션에서는 실패 시 여기서 중단됨)
    await createOrder({
      id: orderId,
      productId: product.id,
      method: "paypal",
      price: product.price,
      sajuInput: body.sajuInput ?? undefined,
    });

    if (email) await saveCustomerEmail(email, `paypal:${product.id}`);

    const origin = new URL(req.url).origin;
    const res = await createPaypalOrder({
      amountJpy: product.price,
      productName: `${product.name}（四柱推命鑑定レポート）`,
      orderId,
      returnUrl: `${origin}/payment/paypal-return?order=${orderId}&product=${product.id}`,
      cancelUrl: `${origin}/payment/paypal-return?order=${orderId}&cancelled=1&product=${product.id}`,
      brandName: "四柱推命◆ほしよみ堂の占い",
    });
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 502 });
    }
    const approve = paypalApproveUrl(res.order);
    if (!approve) {
      return NextResponse.json({ error: "PayPal approve URL missing" }, { status: 502 });
    }
    return NextResponse.json({
      orderId,
      provider: "paypal",
      sessionId: res.order.id,
      checkoutUrl: approve,
      mode: process.env.PAYPAL_ENV === "live" ? "live" : "sandbox",
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "PayPal注文エラー";
    // 주문 저장소(프로덕션: Supabase) 장애는 그대로 실패 처리 — 무료 주문 생성 금지
    const status = msg === "ORDER_STORAGE_UNAVAILABLE" ? 503 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
