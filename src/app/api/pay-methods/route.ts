import { NextResponse } from "next/server";
import { stripeConfigured } from "@/lib/stripe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 클라이언트용: 활성 카드 프로바이더 정보 (키 없는 정보만 노출) */
export async function GET() {
  return NextResponse.json({
    stripe: stripeConfigured(),
    komoju: true, // KOMOJU는 항상 기본 경로
  });
}
