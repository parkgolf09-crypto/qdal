import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE, verifySessionToken } from "@/lib/admin-auth";
import { readCustomerLog, customerLogPath } from "@/lib/customer-log";
import { supabaseConfigured } from "@/lib/supabase";
import { adminNotifyRecipients, mailReplyTo, mailerConfigured, resendConfigured, smtpConfigured } from "@/lib/mailer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/admin/customers — 고객 이메일 발송 이력 (관리자 전용)
 * 비로그인 401. 응답은 no-store (개인정보 캐시 금지).
 */
export async function GET(req: NextRequest) {
  const token = req.cookies.get(ADMIN_COOKIE)?.value;
  if (!verifySessionToken(token)) {
    return NextResponse.json({ error: "認証が必要です" }, { status: 401 });
  }
  const entries = await readCustomerLog(500);
  const unique = new Set(entries.map((e) => e.email)).size;
  return NextResponse.json(
    {
      ok: true,
      count: entries.length,
      uniqueEmails: unique,
      entries,
      storage: {
        localLog: customerLogPath(),
        localPersistent: false,
        supabaseConfigured: supabaseConfigured(),
      },
      mail: {
        configured: mailerConfigured(),
        resend: resendConfigured(),
        smtp: smtpConfigured(),
        from: process.env.MAIL_FROM || "onboarding@resend.dev",
        notifyTo: adminNotifyRecipients(),
        replyTo: mailReplyTo() ?? null,
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
