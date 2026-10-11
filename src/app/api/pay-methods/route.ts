import { NextResponse } from "next/server";
import { stripeConfigured } from "@/lib/stripe";
import { paypalConfigured } from "@/lib/paypal";
import { tossConfigured, tossEasyPayProviders } from "@/lib/toss";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 클라이언트용: 활성 결제 프로바이더 정보 (키 없는 정보만 노출) */
export async function GET() {
  return NextResponse.json({
    stripe: stripeConfigured(),
    paypal: paypalConfigured(),
    komoju: true, // KOMOJU는 항상 기본 경로
    toss: tossConfigured(),
    tossEasyPayProviders: tossConfigured() ? tossEasyPayProviders() : [],
  });
}
