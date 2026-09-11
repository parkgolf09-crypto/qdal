import nodemailer from "nodemailer";

export async function sendReportEmail(opts: {
  to: string;
  userName: string;
  productName: string;
  pdf: Uint8Array;
}): Promise<{ sent: boolean; reason?: string }> {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM || user;

  if (!host || !user || !pass) {
    return { sent: false, reason: "SMTP 미설정 (SMTP_HOST/SMTP_USER/SMTP_PASS를 .env.local에 추가하세요). PDF는 API 응답으로만 반환됩니다." };
  }

  const transporter = nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: { user, pass },
  });

  const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  await transporter.sendMail({
    from: `"四柱推命◆ほしよみ堂の占い" <${from}>`,
    to: opts.to,
    subject: `【四柱推命◆ほしよみ堂の占い】${opts.productName} 鑑定レポート`,
    text: [
      `${opts.userName || "お客様"} 様`,
      "",
      `ご購入いただいた「${opts.productName}」の鑑定レポートを添付しております。`,
      "ごゆっくりご覧ください。",
      "",
      "四柱推命◆ほしよみ堂の占い",
      "https://sajujp.example.com",
    ].join("\n"),
    attachments: [{
      filename: `saju-report-${date}.pdf`,
      content: Buffer.from(opts.pdf),
      contentType: "application/pdf",
    }],
  });

  return { sent: true };
}
