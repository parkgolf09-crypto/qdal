import { NextResponse } from "next/server";
import { mailerConfigured } from "@/lib/mailer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/mail-status — 이메일 발송 경로 설정 여부 (boolean만 노출, 값/키 절대 미노출)
 * 진단용: RESEND_API_KEY 또는 SMTP_* 가 서버에 설정돼 있는지 확인.
 */
export async function GET() {
  return NextResponse.json({ mailConfigured: mailerConfigured() });
}
