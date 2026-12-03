/**
 * mail-check.ts — 메일 발송 가능 여부 자체 점검 (2026-11-30)
 *
 * 사용: npm run mail:check
 *
 * .env.local 을 읽어 (키 값은 출력하지 않음) 다음을 확인한다.
 *  1) 발송 경로: Resend / SMTP 설정 여부
 *  2) 발신 주소(MAIL_FROM)와 답장 수신(MAIL_REPLY_TO 또는 운영자 주소)
 *  3) 운영자 알림 주소(ADMIN_NOTIFY_EMAIL)별 실제 발송 성공/실패와 사유
 *
 * 실패 사유가 Resend 테스트 모드 제한(403)이면 해결 방법을 함께 출력한다.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const envPath = join(root, ".env.local");
const envText = existsSync(envPath) ? readFileSync(envPath, "utf8") : "";

// tsx 로 직접 실행하면 .env.local 이 자동 로드되지 않으므로 직접 주입한다 (기존 값 우선).
for (const line of envText.split(/\r?\n/)) {
  const match = line.match(/^\s*([A-Z0-9_]+)\s*=(.*)$/);
  if (!match) continue;
  const [, key, raw] = match;
  if (process.env[key]) continue;
  process.env[key] = raw.trim().replace(/^["']|["']$/g, "");
}

async function main() {
  const { adminNotifyRecipients, mailReplyTo, mailerConfigured, resendConfigured, smtpConfigured, sendAdminNotice } =
    await import("../lib/mailer");

  const recipients = adminNotifyRecipients();
  const from = process.env.MAIL_FROM || "onboarding@resend.dev";

  console.log("─ 메일 설정 ───────────────────────────────");
  console.log(`발송 경로      : ${[resendConfigured() ? "Resend" : null, smtpConfigured() ? "SMTP" : null].filter(Boolean).join(" + ") || "미설정"}`);
  console.log(`발신 주소      : ${from}`);
  console.log(`알림 수신      : ${recipients.join(", ") || "-"}`);
  console.log(`답장 수신      : ${mailReplyTo() ?? "-"}`);
  console.log(`발송 가능      : ${mailerConfigured() ? "YES" : "NO (RESEND_API_KEY 또는 SMTP_* 필요)"}`);

  if (!mailerConfigured() || recipients.length === 0) {
    console.log("\n결과: 설정이 없어 테스트 발송을 건너뜁니다. .env.local 을 채운 뒤 다시 실행하세요.");
    process.exitCode = 1;
    return;
  }

  console.log("\n─ 실제 발송 테스트 ────────────────────────");
  const result = await sendAdminNotice({
    subject: "【テスト】運営通知の到達確認",
    lines: [
      "このメールは到達確認用の管理通知です。",
      `宛先リスト: ${recipients.join(", ")}`,
      `送信時刻: ${new Date().toISOString()}`,
    ],
  });

  for (const to of result.sentTo) console.log(`PASS  ${to}  (${result.via ?? "unknown"})`);
  for (const fail of result.failedTo) console.log(`FAIL  ${fail.to}\n      ${fail.reason}`);

  if (result.failedTo.some((f) => /You can only send testing emails|403/.test(f.reason))) {
    console.log(
      [
        "",
        "해결 방법 (하나만 하면 됩니다):",
        "  1) Resend 계정을 받을 주소로 새로 만들고 API 키 교체 → 그 주소는 테스트 모드에서도 수신 가능",
        "  2) Resend → Domains 에서 도메인 인증 후 MAIL_FROM=report@내도메인.com 으로 변경 (고객 발송에 필수)",
        "  3) Gmail SMTP 사용: SMTP_HOST=smtp.gmail.com / SMTP_PORT=587 / SMTP_USER=내주소@gmail.com /",
        "     SMTP_PASS=앱 비밀번호(16자리) / SMTP_SECURE=false",
      ].join("\n")
    );
  }

  process.exitCode = result.sent ? 0 : 1;
}

void main();
