/**
 * Supabase 고객 이메일 저장 (이메일만 저장)
 *
 * .env.local에 설정 (둘 중 하나):
 *   SUPABASE_SERVICE_ROLE_KEY=service_role 키   ← 서버 전용, RLS 우회 (권장)
 *   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...  ← 공개키 (RLS insert policy 필요)
 *
 * Supabase SQL Editor에서 1회 실행: supabase.sql (이메일 테이블 + insert policy 포함)
 */
import { createHash } from "node:crypto";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;

function apiKey(): string | undefined {
  if (SERVICE_KEY && SERVICE_KEY.length > 100 && !SERVICE_KEY.includes("YOUR_")) return SERVICE_KEY;
  if (PUBLISHABLE_KEY && PUBLISHABLE_KEY.length > 20 && !PUBLISHABLE_KEY.includes("YOUR_")) return PUBLISHABLE_KEY;
  return undefined;
}

export function supabaseConfigured(): boolean {
  return Boolean(URL && !URL.includes("YOUR_PROJECT") && apiKey());
}

export async function saveCustomerEmail(email: string, source = "checkout"): Promise<{ saved: boolean; reason?: string }> {
  if (!supabaseConfigured()) {
    return { saved: false, reason: "Supabase 미설정 (NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)" };
  }
  const normalized = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    return { saved: false, reason: "invalid email" };
  }

  const key = apiKey()!;
  // sb_publishable_* 키는 anon 역할로 매핑됨. Bearer에 같은 키를 넣으면 Supabase가
  // 이를 invalid JWT로 처리해 401이 되므로 apikey 헤더만 사용한다 (service_role 키는
  // JWT이므로 Bearer가 정상 — 키 종류에 따라 헤더를 다르게 구성).
  const isServiceRole = key.startsWith("sb_secret_") || SERVICE_KEY === key;
  const headers: Record<string, string> = {
    apikey: key,
    "Content-Type": "application/json",
    Prefer: "resolution=merge-duplicates", // 이메일 unique — 중복 시 skip
  };
  if (isServiceRole) headers.Authorization = `Bearer ${key}`;

  try {
    const res = await fetch(`${URL}/rest/v1/customer_emails`, {
      method: "POST",
      headers,
      body: JSON.stringify({ email: normalized, source }),
    });
    if (res.ok || res.status === 409) return { saved: true };
    const text = await res.text();
    return { saved: false, reason: `supabase ${res.status}: ${text.slice(0, 160)}` };
  } catch (e) {
    return { saved: false, reason: e instanceof Error ? e.message : "supabase error" };
  }
}

/** 이메일 해시 (로그/주문 연결용 — 평문 저장 최소화 원칙) */
export function emailHash(email: string): string {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 16);
}
