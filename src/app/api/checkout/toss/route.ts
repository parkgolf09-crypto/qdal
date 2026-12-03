import { NextRequest, NextResponse } from "next/server";
import { findProduct, isSellableProduct } from "@/lib/catalog";
import { createOrder, generateOrderId } from "@/lib/orders";
import { tossClientKey, tossConfigured, tossEasyPayProviders } from "@/lib/toss";
import { hasPurchaseConsent } from "@/lib/consent";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    if (!tossConfigured()) {
      return NextResponse.json({ error: "Toss 결제 설정이 완료되지 않았습니다." }, { status: 503 });
    }
    const body = (await req.json()) as { productId?: unknown; sajuInput?: unknown; consent?: unknown };
    if (!hasPurchaseConsent(body)) {
      return NextResponse.json({ error: "利用規約・個人情報処理方針・返金ポリシーへの同意と、18歳以上の確認が必要です。" }, { status: 400 });
    }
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

    // 토스페이먼츠 일반결제 MID는 통화가 하나로 고정된다(1 MID = 1 통화).
    // 원화 MID는 KRW만 승인되므로 JPY를 보내면 결제창/승인 단계에서 실패한다.
    // 일본 고객용 JPY 결제는 다통화(외화결제) 별도 계약 + variantKey가 필요하므로,
    // 여기서는 원화 결제만 허용하고 외화 설정이 감지되면 명시적으로 막는다.
    const currency = process.env.TOSS_CURRENCY?.trim().toUpperCase() || "KRW";
    if (currency !== "KRW") {
      return NextResponse.json(
        { error: "Toss 외화 결제는 다통화 계약과 variantKey 설정이 필요합니다. 현재 설정으로는 원화(KRW) 결제만 지원합니다." },
        { status: 503 },
      );
    }

    const origin = new URL(req.url).origin;
    return NextResponse.json({
      orderId,
      amount: product.price,
      currency,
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
