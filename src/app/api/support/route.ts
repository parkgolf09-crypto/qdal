import { NextRequest, NextResponse } from "next/server";
import { sendAdminNotice, sendPlainEmail, adminNotifyRecipients } from "@/lib/mailer";
import { logCustomerEntry } from "@/lib/customer-log";
import { COMPANY } from "@/lib/legal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CATEGORIES: Record<string, string> = {
  refund: "返金申請",
  delivery: "レポート未着・再送",
  account: "注文内容の確認",
  other: "その他のお問い合わせ",
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * 고객센터 문의 접수 — 운영자에게만 알림 메일을 보내고,
 * 고객에게는 접수 확인 메일을 보낸다. 환불·취소는 자동 처리하지 않는다
 * (운영자가 내용 확인 후 개별 대응 — /refunds 정책 준수).
 */
export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid request" }, { status: 400 });
  }

  const name = String(body.name ?? "").trim().slice(0, 80);
  const email = String(body.email ?? "").trim().toLowerCase().slice(0, 200);
  const orderId = String(body.orderId ?? "").trim().slice(0, 60);
  const category = String(body.category ?? "other");
  const message = String(body.message ?? "").trim().slice(0, 4000);
  const hp = String(body.website ?? "").trim(); // 허니팟 — 봇이면 조용히 성공 처리

  if (hp) return NextResponse.json({ ok: true });
  if (!name || !EMAIL_RE.test(email) || !message) {
    return NextResponse.json({ error: "氏名・メールアドレス・お問い合わせ内容を入力してください。" }, { status: 400 });
  }
  if (message.length < 10) {
    return NextResponse.json({ error: "お問い合わせ内容をもう少し詳しくご記入ください。" }, { status: 400 });
  }
  if (!(category in CATEGORIES)) {
    return NextResponse.json({ error: "カテゴリを選択してください。" }, { status: 400 });
  }

  const catLabel = CATEGORIES[category];
  const subject = `【${COMPANY.serviceName}】お問い合わせ: ${catLabel}${orderId ? `（注文番号 ${orderId}）` : ""}`;

  // 1) 운영자 알림 — replyTo를 고객 이메일로 두어 바로 답장 가능하게 한다
  const admin = await sendAdminNotice({
    subject,
    replyTo: email,
    lines: [
      `種別: ${catLabel}`,
      `氏名: ${name}`,
      `メール: ${email}`,
      orderId ? `注文番号: ${orderId}` : "注文番号: （未記入）",
      "",
      "── お問い合わせ内容 ──",
      message,
      "",
      "── 受付情報 ──",
      `受信: ${new Date().toISOString()}`,
      "※ 返金・キャンセルは自動処理されません。内容を確認のうえ個別にご対応ください。",
    ],
  });

  // 2) 고객 접수 확인 메일 (발송 실패해도 접수 자체는 유효 — 운영자 알림이 핵심)
  const ack = await sendPlainEmail({
    to: email,
    subject: `【${COMPANY.serviceName}】お問い合わせを受け付けました`,
    replyTo: adminNotifyRecipients()[0],
    text: [
      `${name} 様`,
      "",
      "お問い合わせいただきありがとうございます。以下の内容で受け付けました。",
      "",
      `種別: ${catLabel}`,
      orderId ? `注文番号: ${orderId}` : "",
      "",
      "── お問い合わせ内容 ──",
      message,
      "",
      "営業日5日以内を目安に、unmeisaju@gmail.com よりご返信いたします。",
      "返金・キャンセルの可否は内容を確認のうえ個別にご案内いたします（返金ポリシー: /refunds）。",
      "",
      COMPANY.serviceName,
    ]
      .filter((l) => l !== "")
      .join("\n"),
  });

  await logCustomerEntry({
    at: new Date().toISOString(),
    email,
    source: `support:${category}`,
    orderId: orderId || undefined,
    emailSent: ack.sent,
    emailPath: ack.via ?? null,
    adminNotified: admin.sent,
    reason: admin.sent ? null : admin.reason ?? null,
  });

  return NextResponse.json({ ok: true, notified: admin.sent });
}
