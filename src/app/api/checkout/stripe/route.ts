import { NextRequest, NextResponse } from "next/server";
import { createStripeCheckoutSession, stripeConfigured } from "@/lib/stripe";
import { findProduct, isSellableProduct } from "@/lib/catalog";
import { createOrder, generateOrderId } from "@/lib/orders";
import { hasPurchaseConsent } from "@/lib/consent";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (!hasPurchaseConsent(body)) {
      return NextResponse.json({ error: "利用規約・個人情報処理方針・返金ポリシーへの同意と、18歳以上の確認が必要です。" }, { status: 400 });
    }
    const product = findProduct(String(body.productId ?? ""));
    if (!product || !isSellableProduct(product.id))
      return NextResponse.json({ error: "商品が見つかりません" }, { status: 404 });

    const email = typeof body.email === "string" ? body.email.trim() : "";
    const origin = new URL(req.url).origin;

    // Stripe 미설정이면 주문을 만들지 않고 KOMOJU로 위임 (고아 주문 방지)
    if (!stripeConfigured()) {
      const fb = await fetch(`${origin}/api/checkout/komoju`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: product.id, email, sajuInput: body.sajuInput ?? undefined, consent: body.consent }),
      });
      const fd = (await fb.json()) as Record<string, unknown>;
      return NextResponse.json(fd, { status: fb.status });
    }

    const orderId = generateOrderId();

    await createOrder({
      id: orderId,
      productId: product.id,
      method: "stripe",
      price: product.price,
      sajuInput: body.sajuInput ?? undefined,
    });

    if (email) {
      const { saveCustomerEmail } = await import("@/lib/supabase");
      await saveCustomerEmail(email, `stripe:${product.id}`);
    }

    // ── 실결제: Stripe Checkout Session 생성 ──
    {
      const res = await createStripeCheckoutSession({
        amountJpy: product.price,
        productName: product.name,
        orderId,
        successUrl: `${origin}/payment/stripe-return?order=${orderId}`,
        cancelUrl: `${origin}/payment/stripe-return?order=${orderId}&cancelled=1`,
        customerEmail: email || undefined,
      });
      if (!res.ok) return NextResponse.json({ error: res.error }, { status: 502 });
      return NextResponse.json({
        orderId,
        provider: "stripe",
        sessionId: res.session.id,
        checkoutUrl: res.session.url,
        mode: "live",
      });
    }
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Stripe セッションエラー" },
      { status: 500 }
    );
  }
}
