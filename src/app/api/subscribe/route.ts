import { NextRequest, NextResponse } from "next/server";
import { saveCustomerEmail, supabaseConfigured } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { email, source } = await req.json();
    if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return NextResponse.json({ error: "有効なメールアドレスを入力してください" }, { status: 400 });
    }
    const result = await saveCustomerEmail(email, typeof source === "string" ? source : "subscribe");
    if (!result.saved && result.reason?.startsWith("Supabase 미설정")) {
      return NextResponse.json({
        ok: true,
        saved: false,
        message: "Supabase 미설정 — 이메일은 저장되지 않았습니다. .env.local 설정 후 자동 저장됩니다.",
      });
    }
    return NextResponse.json({ ok: true, saved: result.saved, reason: result.reason });
  } catch {
    return NextResponse.json({ error: "처리 오류" }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({ supabaseConfigured: supabaseConfigured() });
}
