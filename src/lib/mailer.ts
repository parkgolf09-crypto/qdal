/**
 * nodemailer는 SMTP 폴백 경로에서만 필요하다.
 * Cloudflare Workers(nodejs_compat)에서는 node:net 계열이 불안정하므로
 * 최상위 import를 제거하고 SMTP 사용 시점에 지연 로드한다 — Resend만 쓰면 번들도 평가도 안 된다.
 */

/**
 * 이메일 발송 — 두 가지 경로 지원
 * 1) RESEND_API_KEY가 있으면 Resend HTTP API 사용 (Vercel 등 서버리스에서 안정 동작)
 * 2) 없으면 SMTP (Gmail 앱 비밀번호 등) 사용
 */
/** 메일 발송 가능 여부 사전 판단 — 실패 기록의 email_status를 정확히 남기기 위함 */
export function mailerConfigured(): boolean {
  return relayConfigured() || resendConfigured() || smtpConfigured();
}

export function resendConfigured(): boolean {
  const resendKey = process.env.RESEND_API_KEY;
  return Boolean(resendKey && !resendKey.includes("YOUR_"));
}

export function smtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

/** 자체 호스팅 PHP 메일 릴레이 (케미클라우드 mobfas.com) — Resend 도메인 인증 전에도 임의 주소 발송 가능 */
export function relayConfigured(): boolean {
  return Boolean(process.env.MAIL_RELAY_URL && process.env.MAIL_RELAY_TOKEN);
}

/** 운영자 알림 기본 수신자 (사이트 공식 문의 주소) */
export const ADMIN_NOTIFY_DEFAULT = "unmeisaju@gmail.com";

/**
 * 운영자 알림 수신자 목록.
 * ADMIN_NOTIFY_EMAIL 에 여러 주소를 콤마·세미콜론·공백으로 구분해 넣을 수 있다.
 * → 도메인 인증 전(Resend 테스트 모드)에는 인증된 계정 주소를 함께 넣어 두면 알림이 유실되지 않는다.
 */
export function adminNotifyRecipients(): string[] {
  const raw = process.env.ADMIN_NOTIFY_EMAIL || ADMIN_NOTIFY_DEFAULT;
  return raw
    .split(/[,;\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** 고객이 메일에 답장하면 운영자 메일함으로 도달하도록 Reply-To 를 결정한다 */
export function mailReplyTo(): string | undefined {
  const explicit = (process.env.MAIL_REPLY_TO || "").trim();
  if (explicit) return explicit;
  return adminNotifyRecipients()[0];
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[ch] ?? ch);
}

export interface MailResult {
  sent: boolean;
  reason?: string;
  /** 실제로 성공한 발송 경로 — 관리자 알림/로그 기록용 */
  via?: "resend" | "smtp";
}

export async function sendReportEmail(opts: {
  to: string;
  userName: string;
  productName: string;
  pdf: Uint8Array;
  orderId?: string;
  /** 이메일 본문에도 전문을 싣기 위한 챕터 목록 — PDF 첨부와 병행 */
  chapters?: { chapterTitle: string; content: string }[];
}): Promise<MailResult> {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const from = process.env.MAIL_FROM || "onboarding@resend.dev";
  const fromHeader = `"四柱推命◆ほしよみ堂の占い" <${from}>`;
  const replyTo = mailReplyTo();
  const orderTag = opts.orderId ? `（注文番号: ${opts.orderId}）` : "";
  const safeName = escapeHtml(opts.userName || "お客様");
  const safeProduct = escapeHtml(opts.productName);
  const subject = `【四柱推命◆ほしよみ堂の占い】${opts.productName} 鑑定レポート${orderTag}`;
  const chapters = opts.chapters ?? [];
  const chapterText = chapters
    .map((c) => `${c.chapterTitle}\n\n${c.content}`)
    .join("\n\n――――――――――\n\n");
  const chapterHtml = chapters
    .map(
      (c) =>
        `<div style="margin:0 0 22px;">` +
        `<h3 style="font-size:14px;color:#8a6d3b;margin:0 0 8px;font-family:serif;">${escapeHtml(c.chapterTitle)}</h3>` +
        `<div style="font-size:13px;line-height:2;color:#444;white-space:pre-wrap;">${escapeHtml(c.content)}</div>` +
        `</div>`
    )
    .join("");
  const text = [
    `${opts.userName || "お客様"} 様`,
    "",
    `ご購入いただいた「${opts.productName}」の鑑定レポートをお送りします。`,
    "PDF版は添付ファイルをご覧ください。本文はこのメールの下部にも全文を掲載しています。",
    "",
    ...(chapters.length ? ["――― 鑑定レポート本文 ―――", "", chapterText, ""] : []),
    "四柱推命◆ほしよみ堂の占い",
  ].join("\n");
  const html = `<!doctype html><html lang="ja"><body style="margin:0;background:#f6f6f6;font-family:'Hiragino Kaku Gothic ProN','Yu Gothic',Meiryo,sans-serif;">` +
    `<div style="max-width:520px;margin:0 auto;padding:28px 20px;background:#fff;">
      <p style="font-size:15px;color:#222;margin:0 0 14px;">${safeName} 様</p>
      <p style="font-size:14px;line-height:1.9;color:#444;margin:0 0 12px;">
        ご購入いただいた「<strong>${safeProduct}</strong>」の鑑定レポートをお送りします。<br>
        PDF版は添付ファイルから保存できます。鑑定本文はこのメールの下部にも全文を掲載しています。
      </p>
      ${opts.orderId ? `<p style="font-size:12px;color:#888;margin:0 0 12px;">注文番号: ${opts.orderId}</p>` : ""}
      ${chapters.length ? `<div style="border-top:2px solid #8a6d3b;margin:20px 0 8px;padding-top:16px;">${chapterHtml}</div>` : ""}
      <p style="font-size:11px;color:#aaa;line-height:1.7;margin:18px 0 0;border-top:1px solid #eee;padding-top:14px;">
        本メールにお心当たりのない場合は、お手数ですが本メールを破棄してください。<br>
        四柱推命◆ほしよみ堂の占い
      </p>
    </div></body></html>`;

  // ── 0) 자체 호스팅 메일 릴레이 — 도메인 인증 없이 임의 주소 발송, 최우선 ──
  if (relayConfigured()) {
    const relay = await sendViaRelay({
      to: opts.to,
      subject,
      text,
      html,
      replyTo,
      fromName: "四柱推命◆ほしよみ堂の占い",
      pdf: opts.pdf,
      filename: `saju-report-${date}.pdf`,
    });
    if (relay?.sent) return relay;
  }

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
          ...(replyTo ? { reply_to: replyTo } : {}),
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
      if (res.ok) return { sent: true, via: "resend" };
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

/**
 * 자체 호스팅 PHP 릴레이로 발송 — 케미클라우드 mobfas.com/saju-relay/mail.php
 * 설정 실패·네트워크 오류 시 null을 반환해 다음 경로(Resend/SMTP)로 폴백한다.
 */
async function sendViaRelay(opts: {
  to: string;
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
  fromName?: string;
  pdf?: Uint8Array;
  filename?: string;
}): Promise<MailResult | null> {
  const url = process.env.MAIL_RELAY_URL;
  const token = process.env.MAIL_RELAY_TOKEN;
  if (!url || !token) return null;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token,
        to: opts.to,
        subject: opts.subject,
        text: opts.text,
        html: opts.html,
        reply_to: opts.replyTo,
        from_name: opts.fromName,
        pdf_base64: opts.pdf ? Buffer.from(opts.pdf).toString("base64") : undefined,
        filename: opts.filename,
      }),
    });
    const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (res.ok && body.ok) return { sent: true, via: "smtp" };
    return { sent: false, reason: `relay ${res.status}: ${body.error ?? "unknown"}` };
  } catch (e) {
    return { sent: false, reason: `relay: ${e instanceof Error ? e.message : "fetch error"}` };
  }
}

/** SMTP 발송 — 설정이 없으면 null을 돌려 호출부가 Resend 결과를 그대로 쓰게 한다 */
async function sendViaSmtp(
  opts: { to: string; userName: string; productName: string; pdf: Uint8Array; orderId?: string },
  subject: string,
  text: string,
  html: string,
  date: string
): Promise<MailResult | null> {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) return null;

  const from = process.env.MAIL_FROM || user;
  const fromHeader = `"四柱推命◆ほしよみ堂の占い" <${from}>`;
  const replyTo = mailReplyTo();
  try {
    const nodemailer = (await import("nodemailer")).default;
    const transporter = nodemailer.createTransport({
      host,
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: process.env.SMTP_SECURE === "true",
      auth: { user, pass },
    });

    await transporter.sendMail({
      from: fromHeader,
      to: opts.to,
      ...(replyTo ? { replyTo } : {}),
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
    return { sent: true, via: "smtp" };
  } catch (e) {
    return { sent: false, reason: `smtp: ${e instanceof Error ? e.message : "send error"}` };
  }
}

/**
 * 범용 텍스트/HTML 메일 — 고객 문의 접수 확인 메일 등 리포트 외 발송용.
 * 발송 경로 우선순위: 자체 릴레이 → Resend → SMTP (sendAdminTo와 동일 체인).
 */
export async function sendPlainEmail(opts: {
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
  fromName?: string;
}): Promise<MailResult> {
  const from = process.env.MAIL_FROM || "onboarding@resend.dev";
  const fromHeader = `"${opts.fromName ?? "四柱推命◆ほしよみ堂の占い"}" <${from}>`;
  const replyTo = (opts.replyTo || "").trim() || mailReplyTo();
  const html =
    opts.html ??
    `<!doctype html><html lang="ja"><body style="margin:0;background:#f6f6f6;font-family:'Hiragino Kaku Gothic ProN','Yu Gothic',Meiryo,sans-serif;">` +
      `<div style="max-width:520px;margin:0 auto;padding:28px 20px;background:#fff;">` +
      `<div style="white-space:pre-wrap;word-break:break-all;font-size:13px;line-height:1.95;color:#444;">${escapeHtml(opts.text)}</div>` +
      `</div></body></html>`;

  if (relayConfigured()) {
    const relay = await sendViaRelay({
      to: opts.to,
      subject: opts.subject,
      text: opts.text,
      html,
      replyTo,
      fromName: opts.fromName ?? "四柱推命◆ほしよみ堂の占い",
    });
    if (relay?.sent) return relay;
  }

  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey && !resendKey.includes("YOUR_")) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: fromHeader,
          to: [opts.to],
          ...(replyTo ? { reply_to: replyTo } : {}),
          subject: opts.subject,
          text: opts.text,
          html,
        }),
      });
      if (res.ok) return { sent: true, via: "resend" };
      const body = await res.text();
      const reason = `resend ${res.status}: ${body.slice(0, 160)}`;
      if (res.status === 403 || res.status === 422) {
        const smtp = await sendAdminViaSmtp(opts.to, fromHeader, opts.subject, opts.text, html, replyTo);
        if (smtp) return smtp;
      }
      return { sent: false, reason };
    } catch (e) {
      return { sent: false, reason: e instanceof Error ? e.message : "resend error" };
    }
  }

  const smtp = await sendAdminViaSmtp(opts.to, fromHeader, opts.subject, opts.text, html, replyTo);
  return smtp ?? { sent: false, reason: "メール未設定（RESEND_API_KEY または SMTP_HOST/USER/PASS）" };
}

/**
 * 운영자(관리자) 알림 메일 — 고객 이메일·상품·발송 결과를 사장 메일함으로 보낸다.
 * Supabase/로컬 로그가 모두 사라져도 "누가 결제했는지"를 메일로 남기기 위한 3중화 중 2번째.
 * 수신자: ADMIN_NOTIFY_EMAIL — 콤마·세미콜론·공백으로 여러 주소 지정 가능 (미설정 시 unmeisaju@gmail.com)
 *   주소별로 따로 발송한다. 도메인 인증 전(Resend 테스트 모드)처럼 특정 주소가 거부돼도
 *   나머지 주소로는 도착하므로 알림이 통째로 유실되지 않는다.
 */
export interface AdminNoticeResult extends MailResult {
  /** 설정된 수신자 전체 */
  to: string;
  /** 실제 발송에 성공한 주소 */
  sentTo: string[];
  /** 발송 실패한 주소와 사유 */
  failedTo: { to: string; reason: string }[];
}

export async function sendAdminNotice(opts: {
  subject: string;
  lines: string[];
  /** 고객 문의에 답장할 때 쓰는 주소 */
  replyTo?: string;
}): Promise<AdminNoticeResult> {
  const recipients = adminNotifyRecipients();
  const to = recipients.join(",");
  const from = process.env.MAIL_FROM || "onboarding@resend.dev";
  const replyTo = (opts.replyTo || "").trim() || undefined;
  const fromHeader = `"四柱推命◆ほしよみ堂の占い（管理）" <${from}>`;
  const text = opts.lines.join("\n");
  const html =
    `<!doctype html><html lang="ja"><body style="margin:0;background:#f6f6f6;font-family:'Hiragino Kaku Gothic ProN','Yu Gothic',Meiryo,sans-serif;">` +
    `<div style="max-width:560px;margin:0 auto;padding:24px 20px;background:#fff;">` +
    `<h2 style="font-size:16px;margin:0 0 14px;color:#222;">${escapeHtml(opts.subject)}</h2>` +
    `<pre style="white-space:pre-wrap;word-break:break-all;font:13px/1.9 'Hiragino Kaku Gothic ProN','Yu Gothic',Meiryo,sans-serif;color:#444;margin:0;">${escapeHtml(text)}</pre>` +
    `<p style="font-size:11px;color:#aaa;margin:18px 0 0;border-top:1px solid #eee;padding-top:12px;">管理通知 — 四柱推命◆ほしよみ堂の占い</p>` +
    `</div></body></html>`;

  const sentTo: string[] = [];
  const failedTo: { to: string; reason: string }[] = [];
  let via: MailResult["via"];

  for (const recipient of recipients) {
    const one = await sendAdminTo(recipient, fromHeader, opts.subject, text, html, replyTo);
    if (one.sent) {
      sentTo.push(recipient);
      via = via ?? one.via;
    } else {
      failedTo.push({ to: recipient, reason: one.reason ?? "unknown" });
    }
  }

  if (sentTo.length === 0) {
    return {
      sent: false,
      reason: failedTo[0]?.reason ?? "メール未設定（RESEND_API_KEY または SMTP_HOST/USER/PASS）",
      to,
      sentTo,
      failedTo,
    };
  }
  return { sent: true, via, to, sentTo, failedTo };
}

/** 한 주소로 운영자 알림 발송 — Resend 우선, 403/422(미인증 도메인)면 SMTP 폴백 */
async function sendAdminTo(
  to: string,
  fromHeader: string,
  subject: string,
  text: string,
  html: string,
  replyTo?: string
): Promise<MailResult> {
  if (relayConfigured()) {
    const relay = await sendViaRelay({
      to,
      subject,
      text,
      html,
      replyTo,
      fromName: "四柱推命◆ほしよみ堂の占い（管理）",
    });
    if (relay?.sent) return relay;
  }
  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey && !resendKey.includes("YOUR_")) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: fromHeader,
          to: [to],
          ...(replyTo ? { reply_to: replyTo } : {}),
          subject,
          text,
          html,
        }),
      });
      if (res.ok) return { sent: true, via: "resend" };
      const body = await res.text();
      const reason = `resend ${res.status}: ${body.slice(0, 160)}`;
      if (res.status === 403 || res.status === 422) {
        const smtp = await sendAdminViaSmtp(to, fromHeader, subject, text, html, replyTo);
        if (smtp) return smtp;
      }
      return { sent: false, reason };
    } catch (e) {
      return { sent: false, reason: e instanceof Error ? e.message : "resend error" };
    }
  }

  const smtp = await sendAdminViaSmtp(to, fromHeader, subject, text, html, replyTo);
  return smtp ?? { sent: false, reason: "メール未設定（RESEND_API_KEY または SMTP_HOST/USER/PASS）" };
}

async function sendAdminViaSmtp(
  to: string,
  fromHeader: string,
  subject: string,
  text: string,
  html: string,
  replyTo?: string
): Promise<MailResult | null> {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) return null;
  try {
    const nodemailer = (await import("nodemailer")).default;
    const transporter = nodemailer.createTransport({
      host,
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: process.env.SMTP_SECURE === "true",
      auth: { user, pass },
    });
    await transporter.sendMail({ from: fromHeader, to, ...(replyTo ? { replyTo } : {}), subject, text, html });
    return { sent: true, via: "smtp" };
  } catch (e) {
    return { sent: false, reason: `smtp: ${e instanceof Error ? e.message : "send error"}` };
  }
}
