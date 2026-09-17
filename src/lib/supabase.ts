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
  // service_role: legacy JWT(200자+) 또는 신규 sb_secret_ 형식 모두 허용 (length>100 단독 검사는 sb_secret_을 누락)
  if (SERVICE_KEY && !SERVICE_KEY.includes("YOUR_") && (SERVICE_KEY.startsWith("sb_secret_") || SERVICE_KEY.length > 100)) {
    return SERVICE_KEY;
  }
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
  //
  // upsert(merge-duplicates)와 return=representation은 RLS update/select 정책 및
  // returning 권한이 필요해 anon 역할에서는 401이 된다. 따라서 **plain insert**가
  // 기본 전략: 중복 이메일은 unique 제약이 409를 돌려주고, 이것은 "이미 저장됨"이므로 성공 처리.
  const isServiceRole = key.startsWith("sb_secret_") || SERVICE_KEY === key;
  const headers: Record<string, string> = {
    apikey: key,
    "Content-Type": "application/json",
  };
  if (isServiceRole) {
    headers.Authorization = `Bearer ${key}`;
    headers.Prefer = "resolution=merge-duplicates"; // service_role은 권한 넉넉 — upsert 가능
  }

  try {
    const res = await fetch(`${URL}/rest/v1/customer_emails`, {
      method: "POST",
      headers,
      body: JSON.stringify({ email: normalized, source }),
    });
    // 201=신규 저장, 409=중복(이미 저장된 이메일) — 둘 다 성공으로 처리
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

/**
 * 주문 기록 저장 (public.orders).
 *
 * 【리포트 재생성 관리 — 2026-09-13 엔진 정확도 수정 대응】
 * 2026-09-13 이전에 생성된 겨울생(12月〜2月) 리포트는 월주 오염(丁丑→己丑 등)이
 * 있으므로 재생성 대상이다. 현재 엔진 버전(2) 미만의 리포트는 아래 쿼리로 추적한다:
 *   select order_id, email, pillars from public.orders where engine_version < 2 and month(birth_date) in (12,1,2);
 * 이 함수는 모든 신규 리포트에 현재 엔진 버전을 기록해, 오염 리포트와 자동 구분한다.
 */
export async function saveOrderRecord(o: {
  orderId: string;
  productId: string;
  productName: string;
  email: string;
  birthDate: string;
  birthHour: number | null;
  gender: string;
  pillars: string;
  gyeokGuk: string | null;
  engineVersion: number;
  /** 2026-09-13 확장 필드 (supabase-migration-20260913.sql) — 선택적, 테이블 확장 전에도 동작 */
  tier?: string;
  paymentProvider?: string;
  paymentStatus?: string;
  reportStatus?: string;
  promptVersion?: string;
  ziweiEngineVersion?: string;
  inputTokens?: number;
  outputTokens?: number;
  estimatedAiCost?: number;
  pdfPages?: number;
  pdfBytes?: number;
  emailStatus?: string | null;
  errorMessage?: string | null;
}): Promise<{ saved: boolean; reason?: string }> {
  if (!supabaseConfigured()) return { saved: false, reason: "Supabase 미설정" };
  const key = apiKey()!;
  const isServiceRole = key.startsWith("sb_secret_") || SERVICE_KEY === key;
  const headers: Record<string, string> = {
    apikey: key,
    "Content-Type": "application/json",
  };
  if (isServiceRole) {
    headers.Authorization = `Bearer ${key}`;
    headers.Prefer = "resolution=merge-duplicates";
  }
  try {
    const res = await fetch(`${URL}/rest/v1/orders`, {
      method: "POST",
      headers,
      // Supabase 컬럼은 snake_case이며, 개인정보 컬럼은 최신 migration에서 제거되었다.
      // camelCase 객체를 그대로 보내면 PostgREST가 400을 반환하므로 운영 스키마에 맞춰 명시적으로 매핑한다.
      body: JSON.stringify({
        order_id: o.orderId,
        product_id: o.productId,
        product_name: o.productName,
        email: o.email,
        gender: o.gender,
        engine_version: o.engineVersion,
        tier: o.tier,
        payment_provider: o.paymentProvider,
        payment_status: o.paymentStatus,
        report_status: o.reportStatus,
        prompt_version: o.promptVersion,
        ziwei_engine_version: o.ziweiEngineVersion,
        input_tokens: o.inputTokens,
        output_tokens: o.outputTokens,
        estimated_ai_cost: o.estimatedAiCost,
        pdf_pages: o.pdfPages,
        pdf_bytes: o.pdfBytes,
        email_status: o.emailStatus,
        error_message: o.errorMessage,
      }),
    });
    if (res.ok || res.status === 409) return { saved: true };
    const text = await res.text();
    return { saved: false, reason: `supabase ${res.status}: ${text.slice(0, 160)}` };
  } catch (e) {
    return { saved: false, reason: e instanceof Error ? e.message : "supabase error" };
  }
}
