/**
 * admin-auth.ts — 관리자(운영자) 전용 세션 (2026-11-30)
 *
 * - 비밀번호는 서버 환경변수 ADMIN_PASSWORD 로만 받는다 (코드/클라이언트 번들에 없음).
 * - 로그인 성공 시 HMAC 서명 + 만료시각이 담긴 httpOnly 쿠키를 발급한다.
 * - 서명 키: ADMIN_SESSION_SECRET, 없으면 ADMIN_PASSWORD (별도 설정 권장).
 * - 비교는 timingSafeEqual 로 수행한다.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export const ADMIN_COOKIE = "saju_admin";
export const ADMIN_SESSION_TTL_SEC = 12 * 60 * 60;

function secret(): string {
  return process.env.ADMIN_SESSION_SECRET || process.env.ADMIN_PASSWORD || "";
}

export function adminConfigured(): boolean {
  const pw = process.env.ADMIN_PASSWORD ?? "";
  return pw.length >= 6 && !pw.includes("YOUR_");
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("hex");
}

export function createSessionToken(now = Date.now()): string {
  const exp = String(now + ADMIN_SESSION_TTL_SEC * 1000);
  return `${exp}.${sign(exp)}`;
}

export function verifySessionToken(token: string | null | undefined): boolean {
  if (!token || !secret()) return false;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return false;
  const expected = sign(payload);
  if (sig.length !== expected.length) return false;
  if (!timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return false;
  const exp = Number(payload);
  return Number.isFinite(exp) && exp > Date.now();
}

export function checkAdminPassword(input: string): boolean {
  const expected = process.env.ADMIN_PASSWORD ?? "";
  if (!expected || expected.includes("YOUR_")) return false;
  const a = Buffer.from(String(input ?? ""));
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
