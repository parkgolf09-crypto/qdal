import { NextResponse } from "next/server";
import { stripeConfigured } from "@/lib/stripe";
import { paypalConfigured } from "@/lib/paypal";
import { komojuLive } from "@/lib/komoju";
import { tossConfigured, tossEasyPayProviders } from "@/lib/toss";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 클라이언트용: 활성 결제 프로바이더 정보 (키 없는 정보만 노출) */
export async function GET() {
  return NextResponse.json({
    stripe: stripeConfigured(),
    paypal: paypalConfigured(),
    komoju: komojuLive(), // sk_test(테스트 모드) 키로는 고객에게 결제창을 열지 않는다
    toss: tossConfigured(),
    tossEasyPayProviders: tossConfigured() ? tossEasyPayProviders() : [],
    // 감정문 생성 가능 여부 — 키가 없으면 판매(결제)부터 막는다. 돈만 받고 리포트를 못 주는 상황 방지.
    report: Boolean(process.env.OPENAI_API_KEY),
    // TTS 가능 여부 — VOICEVOX 엔진(직접) 또는 Oracle 프록시가 설정돼 있을 때만 true.
    // 미설정이면 deliver 페이지의 「音声で聞く」버튼을 숨겨 503 실패를 예방한다.
    tts: Boolean(process.env.VOICEVOX_ENGINE_URL || process.env.VOICEVOX_PROXY_URL),
  });
}
