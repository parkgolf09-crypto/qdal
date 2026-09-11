/**
 * Supabase 고객 이메일 저장 (이메일만 저장)
 *
 * .env.local에 설정:
 *   NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
 *   SUPABASE_SERVICE_ROLE_KEY=service_role 키 (서버 전용!)
 *
 * Supabase SQL Editor에서 1회 실행:
 *   create table if not exists customer_emails (
 *     id uuid primary key default gen_random_uuid(),
 *     email text not null unique,
 *     source text default 'checkout',
 *     created_at timestamptz default now()
 *   );
 *   alter table customer_emails enable row level security;
 *   -- service_role은 RLS 우회하므로 별도 policy 불필요 (서버에서만 insert)
 */
import { createHash } from "node:crypto";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

export function supabaseConfigured(): boolean {
  return Boolean(URL && KEY && !URL.includes("YOUR_PROJECT") && KEY.length > 100);
}

export async function saveCustomerEmail(email: string, source = "checkout"): Promise<{ saved: boolean; reason?: string }> {
  if (!supabaseConfigured()) {
    return { saved: false, reason: "Supabase 미설정 (NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)" };
  }
  const normalized = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    return { saved: false, reason: "invalid email" };
  }

  try {
    const res = await fetch(`${URL}/rest/v1/customer_emails`, {
      method: "POST",
      headers: {
        apikey: KEY!,
        Authorization: `Bearer ${KEY!}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates", // 이메일 unique — 중복 시 skip
      },
      body: JSON.stringify({ email: normalized, source }),
    });
    if (res.ok || res.status === 409) return { saved: true };
    const text = await res.text();
    return { saved: false, reason: `supabase ${res.status}: ${text.slice(0, 120)}` };
  } catch (e) {
    return { saved: false, reason: e instanceof Error ? e.message : "supabase error" };
  }
}

/** 이메일 해시 (로그/주문 연결용 — 평문 저장 최소화 원칙) */
export function emailHash(email: string): string {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 16);
}
