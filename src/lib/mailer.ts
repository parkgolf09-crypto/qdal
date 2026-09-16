import nodemailer from "nodemailer";

/**
 * 이메일 발송 — 두 가지 경로 지원
 * 1) RESEND_API_KEY가 있으면 Resend HTTP API 사용 (Vercel 등 서버리스에서 안정 동작)
 * 2) 없으면 SMTP (Gmail 앱 비밀번호 등) 사용
 */
/** 메일 발송 가능 여부 사전 판단 — 실패 기록의 email_status를 정확히 남기기 위함 */
export function mailerConfigured(): boolean {
  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey && !resendKey.includes("YOUR_")) return true;
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[ch] ?? ch);
}

export async function sendReportEmail(opts: {
  to: string;
  userName: string;
  productName: string;
  pdf: Uint8Array;
  orderId?: string;
}): Promise<{ sent: boolean; reason?: string }> {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const from = process.env.MAIL_FROM || "onboarding@resend.dev";
  const fromHeader = `"四柱推命◆ほしよみ堂の占い" <${from}>`;
  const orderTag = opts.orderId ? `（注文番号: ${opts.orderId}）` : "";
  const safeName = escapeHtml(opts.userName || "お客様");
  const safeProduct = escapeHtml(opts.productName);
  const subject = `【四柱推命◆ほしよみ堂の占い】${opts.productName} 鑑定レポート${orderTag}`;
  const text = [
    `${opts.userName || "お客様"} 様`,
    "",
    `ご購入いただいた「${opts.productName}」の鑑定レポートを添付しております。`,
    "ごゆっくりご覧ください。",
    "",
    "四柱推命◆ほしよみ堂の占い",
  ].join("\n");
  const html = `<!doctype html><html lang="ja"><body style="margin:0;background:#f6f6f6;font-family:'Hiragino Kaku Gothic ProN','Yu Gothic',Meiryo,sans-serif;">` +
    `<div style="max-width:520px;margin:0 auto;padding:28px 20px;background:#fff;">
      <p style="font-size:15px;color:#222;margin:0 0 14px;">${safeName} 様</p>
      <p style="font-size:14px;line-height:1.9;color:#444;margin:0 0 12px;">
        ご購入いただいた「<strong>${safeProduct}</strong>」の鑑定レポートを添付しております。<br>
        ごゆっくりご覧ください。
      </p>
      ${opts.orderId ? `<p style="font-size:12px;color:#888;margin:0 0 12px;">注文番号: ${opts.orderId}</p>` : ""}
      <p style="font-size:11px;color:#aaa;line-height:1.7;margin:18px 0 0;border-top:1px solid #eee;padding-top:14px;">
        本メールにお心当たりのない場合は、お手数ですが本メールを破棄してください。<br>
        四柱推命◆ほしよみ堂の占い
      </p>
    </div></body></html>`;

  // ── 1) Resend — 테스트 제한(403) 시 SMTP로 자동 폴백한다 ──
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
          html,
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
      const reason = `resend ${res.status}: ${body.slice(0, 160)}`;
      // Resend 미인증 도메인 테스트 제한(403) 등 → SMTP가 설정돼 있으면 그쪽으로 계속 진행
      if (res.status === 403 || res.status === 422) {
        const smtpFallback = await sendViaSmtp(opts, subject, text, html, date);
        if (smtpFallback) return smtpFallback;
      }
      return { sent: false, reason };
    } catch (e) {
      return { sent: false, reason: e instanceof Error ? e.message : "resend error" };
    }
  }

  // ── 2) SMTP (Gmail 앱 비밀번호 등) ──
  const smtpResult = await sendViaSmtp(opts, subject, text, html, date);
  if (smtpResult) return smtpResult;

  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  return {
    sent: false,
    reason: host && user && pass
      ? "smtp send error"
      : "메일 미설정: RESEND_API_KEY 또는 SMTP_HOST/SMTP_USER/SMTP_PASS를 .env.local에 추가하세요. PDF는 화면에서 바로 저장할 수 있습니다.",
  };
}

/** SMTP 발송 — 설정이 없으면 null을 돌려 호출부가 Resend 결과를 그대로 쓰게 한다 */
async function sendViaSmtp(
  opts: { to: string; userName: string; productName: string; pdf: Uint8Array; orderId?: string },
  subject: string,
  text: string,
  html: string,
  date: string
): Promise<{ sent: boolean; reason?: string } | null> {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) return null;

  const from = process.env.MAIL_FROM || user;
  const fromHeader = `"四柱推命◆ほしよみ堂の占い" <${from}>`;
  try {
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
      html,
      attachments: [
        {
          filename: `saju-report-${date}.pdf`,
          content: Buffer.from(opts.pdf),
          contentType: "application/pdf",
        },
      ],
    });
    return { sent: true };
  } catch (e) {
    return { sent: false, reason: `smtp: ${e instanceof Error ? e.message : "send error"}` };
  }
}
