import { NextRequest, NextResponse } from "next/server";
import { createKomojuSession, komojuLive } from "@/lib/komoju";
import { findProduct, isSellableProduct } from "@/lib/catalog";
import { createOrder, generateOrderId } from "@/lib/orders";
import { saveCustomerEmail } from "@/lib/supabase";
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
    const orderId = generateOrderId();

    await createOrder({
      id: orderId,
      productId: product.id,
      method: "komoju",
      price: product.price,
      sajuInput: body.sajuInput ?? undefined,
    });

    // 이메일 입력 즉시 저장 (결제 전이라도 수집)
    if (email) await saveCustomerEmail(email, `komoju:${product.id}`);

    const origin = new URL(req.url).origin;

    // ── 실결제: KOMOJU session 생성 (컨비니·은행송금·Pay-easy·Paidy) ──
    // sk_test 키(테스트 모드)로는 고객 결제를 열지 않는다 — live 키 전용.
    if (komojuLive()) {
      const res = await createKomojuSession({
        amount: product.price,
        returnUrls: {
          success: `${origin}/payment/komoju-return?order=${orderId}&product=${product.id}`,
          cancel: `${origin}/payment/komoju-return?order=${orderId}&cancelled=1&product=${product.id}`,
        },
        customerEmail: email || undefined,
        externalOrderNum: orderId,
        // KOMOJU_PAYMENT_TYPES 미설정 시 컨비니·은행송금·Pay-easy·Paidy (lib 기본값 사용)
        paymentTypes: process.env.KOMOJU_PAYMENT_TYPES?.split(",").map((s) => s.trim()).filter(Boolean),
      });
      if (!res.ok) {
        return NextResponse.json({ error: res.error }, { status: 502 });
      }
      return NextResponse.json({
        orderId,
        provider: "komoju",
        sessionId: res.session.id,
        checkoutUrl: res.session.session_url,
        mode: "live",
      });
    }

    // ── 데모: KOMOJU 키 없으면 데모 결제로 (프로덕션에서는 차단) ──
    const isProd = process.env.VERCEL_ENV === "production" || process.env.NODE_ENV === "production";
    if (isProd) {
      return NextResponse.json(
        { error: "決済システムの設定が完了していません。運営までお問い合わせください。" },
        { status: 503 }
      );
    }
    return NextResponse.json({
      orderId,
      provider: "komoju",
      checkoutUrl: `/payment/demo?order=${orderId}&product=${product.id}`,
      mode: "demo",
    });
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "KOMOJU 세션 오류" },
      { status: 500 }
    );
  }
}
