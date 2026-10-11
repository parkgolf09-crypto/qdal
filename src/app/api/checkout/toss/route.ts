import { NextRequest, NextResponse } from "next/server";
import { findProduct, isSellableProduct } from "@/lib/catalog";
import { createOrder, generateOrderId } from "@/lib/orders";
import { tossClientKey, tossConfigured, tossEasyPayProviders } from "@/lib/toss";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    if (!tossConfigured()) {
      return NextResponse.json({ error: "Toss 결제 설정이 완료되지 않았습니다." }, { status: 503 });
    }
    const body = (await req.json()) as { productId?: unknown; sajuInput?: unknown };
    const product = findProduct(String(body.productId ?? ""));
    if (!product || !isSellableProduct(product.id)) {
      return NextResponse.json({ error: "商品が見つかりません" }, { status: 404 });
    }

    const orderId = generateOrderId();
    await createOrder({
      id: orderId,
      productId: product.id,
      method: "toss",
      price: product.price,
      sajuInput: body.sajuInput as never,
    });

    const origin = new URL(req.url).origin;
    return NextResponse.json({
      orderId,
      amount: product.price,
      currency: process.env.TOSS_CURRENCY?.trim() || "JPY",
      orderName: product.name,
      clientKey: tossClientKey(),
      locale: "ja",
      // 여러 provider를 동시에 활성화하면 Toss 결제창이 가맹점에서 허용된 수단을 표시합니다.
      // provider를 서버에서 임의로 강제하지 않아 잘못된 코드로 인한 결제창 오류를 피합니다.
      easyPayProviders: tossEasyPayProviders(),
      successUrl: `${origin}/payment/toss-return`,
      failUrl: `${origin}/payment/toss-return`,
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Toss 결제 세션 생성에 실패했습니다" }, { status: 500 });
  }
}
