/**
 * customer-log.ts — 고객 이메일 로컬 추적 로그 (2026-11-30)
 *
 * Supabase가 설정되지 않았거나(현재 운영 상태) 일시 장애일 때도
 * "누가 어떤 상품을 결제했고 어느 주소로 발송됐는지"를 남기기 위한 최후 저장소.
 *
 * - 저장 위치: <project>/data/customer-log.jsonl (한 줄 = 한 건, append only)
 * - 개인정보 최소화: 이메일·상품·발송결과·시각만. 생년월일·이름·사주는 저장하지 않는다.
 * - 실패해도 절대 예외를 던지지 않는다 (리포트 발행을 막지 않기 위해).
 *
 * 주의: Vercel 등 서버리스에서는 파일 시스템이 ephemeral이라 재배포 시 사라진다.
 *       영구 보관은 Supabase customer_emails / orders 가 담당한다.
 */
import { appendFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";

export interface CustomerLogEntry {
  /** ISO 시각 */
  at: string;
  email: string;
  /** 유입 경로 — 예: report:light:SJ-20261130-XXXX */
  source: string;
  productId?: string;
  productName?: string;
  tier?: string;
  orderId?: string;
  /** 고객에게 PDF 메일이 실제로 나갔는지 */
  emailSent?: boolean;
  /** 발송 경로 — resend | smtp | null */
  emailPath?: string | null;
  /** Supabase customer_emails 저장 성공 여부 */
  emailSaved?: boolean;
  /** 운영자 알림 메일 발송 성공 여부 */
  adminNotified?: boolean;
  /** 실패 사유 (메일/Supabase) */
  reason?: string | null;
}

const LOG_DIR =
  process.env.CUSTOMER_LOG_DIR && process.env.CUSTOMER_LOG_DIR.trim()
    ? process.env.CUSTOMER_LOG_DIR.trim()
    : path.join(process.cwd(), "data");

const LOG_FILE = path.join(LOG_DIR, "customer-log.jsonl");

export function customerLogPath(): string {
  return LOG_FILE;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function logCustomerEntry(
  entry: CustomerLogEntry
): Promise<{ logged: boolean; reason?: string }> {
  const email = String(entry.email ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return { logged: false, reason: "invalid email" };
  try {
    await mkdir(LOG_DIR, { recursive: true });
    const line = JSON.stringify({
      ...entry,
      email,
      at: entry.at || new Date().toISOString(),
      reason: entry.reason ? String(entry.reason).slice(0, 300) : null,
    });
    await appendFile(LOG_FILE, `${line}\n`, "utf8");
    return { logged: true };
  } catch (e) {
    // 읽기 전용 파일 시스템(서버리스) 등 — 발행은 계속 진행한다.
    console.warn(
      "[customer-log] write failed:",
      e instanceof Error ? e.message : e
    );
    return { logged: false, reason: e instanceof Error ? e.message : "log write error" };
  }
}

/** 최신순(내림차순)으로 최대 limit 건을 돌려준다. 파일이 없으면 빈 배열. */
export async function readCustomerLog(limit = 500): Promise<CustomerLogEntry[]> {
  try {
    const text = await readFile(LOG_FILE, "utf8");
    const rows = text
      .split("\n")
      .filter((l) => l.trim())
      .slice(-Math.max(1, Math.min(limit, 5000)))
      .map((l) => {
        try {
          return JSON.parse(l) as CustomerLogEntry;
        } catch {
          return null;
        }
      })
      .filter((r): r is CustomerLogEntry => Boolean(r && r.email));
    return rows.reverse();
  } catch {
    return [];
  }
}
