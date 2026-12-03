import { NextResponse } from "next/server";
import {
  komojuConfigured,
  listKomojuPaymentMethods,
} from "@/lib/komoju";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * KOMOJU 계정 상태 진단:
 *   GET /api/komoju-status
 *
 * 응답 예:
 *   { "configured": true, "paypay": false, "active": ["konbini","bank_transfer","pay_easy","paidy"], ... }
 *
 * - configured=false → KOMOJU_SECRET_KEY 미설정 (환경변수부터)
 * - paypay=false     → 계정에 PayPay 미승인 (KOMOJU 심사/활성화 필요)
 * - 401/403          → 키 불량
 */
export async function GET() {
  if (!komojuConfigured()) {
    return NextResponse.json(
      {
        configured: false,
        paypay: false,
        hint: "KOMOJU_SECRET_KEY 미설정 — .env.local / Vercel 환경변수에 키를 넣으세요",
      },
      { status: 200 }
    );
  }

  const res = await listKomojuPaymentMethods();

  if (!res.ok) {
    return NextResponse.json(
      { configured: true, paypay: false, error: res.error, hint: "API 키 확인 필요 (401이면 키 불량)" },
      { status: 502 }
    );
  }

  const active = res.active;
  return NextResponse.json({
    configured: true,
    paypay: active.includes("paypay"),
    credit_card: active.includes("credit_card"),
    konbini: active.includes("konbini"),
    bank_transfer: active.includes("bank_transfer"),
    pay_easy: active.includes("pay_easy"),
    paidy: active.includes("paidy"),
    active,
  });
}
