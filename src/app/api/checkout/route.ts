import { NextRequest, NextResponse } from "next/server";
import { PRODUCTS, findProduct, paddlePriceId } from "@/lib/catalog";
import { createOrder, generateOrderId } from "@/lib/orders";
import { isSellableProduct } from "@/lib/catalog";
import { hasPurchaseConsent } from "@/lib/consent";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function err(msg: string, status = 400) {
  return NextResponse.json({ error: msg }, { status });
}

export async function GET() {
  return NextResponse.json({
    products: PRODUCTS.map((p) => ({
      id: p.id, name: p.name, price: p.price, usd: p.usd, discount: p.discount, badge: p.badge,
    })),
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (!hasPurchaseConsent(body)) {
      return err("利用規約・個人情報処理方針・返金ポリシーへの同意と、18歳以上の確認が必要です。");
    }
    const product = findProduct(String(body.productId ?? ""));
    if (!product || !isSellableProduct(product.id)) return err("商品が見つかりません", 404);

    const orderId = generateOrderId();
    const priceId = paddlePriceId(product.id);
    const origin = new URL(req.url).origin;

    await createOrder({
      id: orderId,
      productId: product.id,
      method: "paddle",
      price: product.price,
      sajuInput: body.sajuInput ?? undefined,
    });

    // ── 실결제: Paddle Billing API로 transaction 생성 ──
    const apiKey = process.env.PADDLE_API_KEY;
    if (apiKey && !apiKey.startsWith("pdl_placeholder") && priceId && !priceId.startsWith("pri_placeholder")) {
      const res = await fetch("https://api.paddle.com/transactions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          items: [{ priceId, quantity: 1 }],
          custom_data: { orderId, productId: product.id },
          checkout: {
            settings: {
              displayMode: "overlay",
              locale: "ja",
              successUrl: `${origin}/payment/success?order=${orderId}`,
            },
          },
        }),
      });
      const data = (await res.json()) as { data?: { id: string; checkout?: { url?: string } }; error?: { detail?: string } };
      if (!res.ok || !data.data) {
        return err(`Paddle API error: ${data.error?.detail ?? res.status}`, 502);
      }
      return NextResponse.json({
        orderId,
        transactionId: data.data.id,
        checkoutUrl: data.data.checkout?.url,
        mode: "live",
      });
    }

    // ── sandbox/placeholder: 데모 결제 흐름 (success 페이지에서 모의 완료) ──
    // 단, 프로덕션 환경에서는 데모 결제를 절대 허용하지 않는다 (실결제 우회 방지).
    const isProd = process.env.VERCEL_ENV === "production" || process.env.NODE_ENV === "production";
    if (isProd) {
      return err("決済システムの設定が完了していません。運営までお問い合わせください。", 503);
    }
    return NextResponse.json({
      orderId,
      checkoutUrl: `/payment/demo?order=${orderId}&product=${product.id}`,
      mode: "demo",
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "결제 세션 생성 오류";
    return err(msg, 500);
  }
}
