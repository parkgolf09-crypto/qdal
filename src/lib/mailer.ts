import nodemailer from "nodemailer";

/**
 * 이메일 발송 — 두 가지 경로 지원
 * 1) RESEND_API_KEY가 있으면 Resend HTTP API 사용 (Vercel 등 서버리스에서 안정 동작)
 * 2) 없으면 SMTP (Gmail 앱 비밀번호 등) 사용
 */
export async function sendReportEmail(opts: {
  to: string;
  userName: string;
  productName: string;
  pdf: Uint8Array;
}): Promise<{ sent: boolean; reason?: string }> {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const from = process.env.MAIL_FROM || "onboarding@resend.dev";
  const fromHeader = `"四柱推命◆ほしよみ堂の占い" <${from}>`;
  const subject = `【四柱推命◆ほしよみ堂の占い】${opts.productName} 鑑定レポート`;
  const text = [
    `${opts.userName || "お客様"} 様`,
    "",
    `ご購入いただいた「${opts.productName}」の鑑定レポートを添付しております。`,
    "ごゆっくりご覧ください。",
    "",
    "四柱推命◆ほしよみ堂の占い",
  ].join("\n");

  // ── 1) Resend (권장: 서버리스) ──
  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey && !resendKey.includes("YOUR_")) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromHeader,
          to: [opts.to],
          subject,
          text,
          attachments: [
            {
              filename: `saju-report-${date}.pdf`,
              content: Buffer.from(opts.pdf).toString("base64"),
            },
          ],
        }),
      });
      if (res.ok) return { sent: true };
      const body = await res.text();
      return { sent: false, reason: `resend ${res.status}: ${body.slice(0, 160)}` };
    } catch (e) {
      return { sent: false, reason: e instanceof Error ? e.message : "resend error" };
    }
  }

  // ── 2) SMTP (Gmail 앱 비밀번호 등) ──
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) {
    return {
      sent: false,
      reason:
        "메일 미설정: RESEND_API_KEY 또는 SMTP_HOST/SMTP_USER/SMTP_PASS를 .env.local에 추가하세요. PDF는 화면에서 바로 저장할 수 있습니다.",
    };
  }

  const transporter = nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: { user, pass },
  });

  await transporter.sendMail({
    from: fromHeader,
    to: opts.to,
    subject,
    text,
    attachments: [
      {
        filename: `saju-report-${date}.pdf`,
        content: Buffer.from(opts.pdf),
        contentType: "application/pdf",
      },
    ],
  });

  return { sent: true };
}
