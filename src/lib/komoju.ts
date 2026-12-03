/**
 * KOMOJU 결제 (컨비니·은행송금·Pay-easy·Paidy 지원) — https://komoju.com/api/v1/sessions
 *
 * .env.local에 설정:
 *   KOMOJU_SECRET_KEY=sk_xxxxx          (Merchant Settings에서 발급)
 *   KOMOJU_WEBHOOK_SECRET=whsec_xxxxx   (Webhook 설정 시 발급)
 *
 * 흐름:
 *   1) 서버가 session 생성 (amount, currency=JPY, return_url, 승인된 결제수단)
 *   2) 고객을 session_url로 리다이렉트 → 선택한 결제수단으로 결제
 *   3) 결제 완료 후 return_url?session_id=... 으로 복귀
 *   4) 서버가 session 조회 → status === "complete" 확인
 *   5) (백업) payment.captured 웹훅 수신
 */
import { createHmac, timingSafeEqual } from "node:crypto";

const API = "https://komoju.com/api/v1";

export function komojuConfigured(): boolean {
  const k = process.env.KOMOJU_SECRET_KEY;
  return Boolean(k && k.length > 10);
}

/**
 * 실결제(live) 가능 여부 — sk_test 키로는 고객에게 결제창을 열 수 없다
 * (테스트 모드라 실제 입금이 안 되고 고객만 결제 실패로 끝난다).
 * KOMOJU 가맹점 승인 후 sk_live 키로 교체하면 자동으로 live가 된다.
 */
export function komojuLive(): boolean {
  const k = process.env.KOMOJU_SECRET_KEY ?? "";
  return k.length > 10 && !k.startsWith("sk_test");
}

function authHeader(): string {
  return `Basic ${Buffer.from(process.env.KOMOJU_SECRET_KEY + ":").toString("base64")}`;
}

export interface KomojuSession {
  id: string;
  session_url: string;
  status: "pending" | "cancelled" | "complete" | "completed" | string;
  return_url?: string;
  amount?: number;
  payment?: { status?: string; amount?: number; payment_method_type?: string } | null;
}

export async function createKomojuSession(opts: {
  amount: number; // JPY
  returnUrls: { success: string; cancel: string };
  customerEmail?: string;
  externalOrderNum: string;
  paymentTypes?: string[];
}): Promise<{ ok: true; session: KomojuSession } | { ok: false; error: string }> {
  const res = await fetch(`${API}/sessions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: authHeader() },
    body: JSON.stringify({
      amount: opts.amount,
      currency: "JPY",
      return_url: opts.returnUrls.success,
      cancel_url: opts.returnUrls.cancel,
      // KOMOJU Sessions API: email / payment_data[external_order_num] / default_locale.
      email: opts.customerEmail || undefined,
      payment_data: { external_order_num: opts.externalOrderNum, capture: "auto" },
      // 한국 사업자(일본 법인 없음)는 KOMOJU 카드·PayPay를 신청할 수 없다.
      // 승인 가능한 컨비니·은행송금·Pay-easy·Paidy를 기본값으로 두고, 일본 법인 계정은 env로 확장한다.
      payment_types: opts.paymentTypes ?? (process.env.KOMOJU_PAYMENT_TYPES?.split(",").map((s) => s.trim()).filter(Boolean) || ["konbini", "bank_transfer", "pay_easy", "paidy"]),
      default_locale: "ja",
    }),
  });
  const data = (await res.json()) as KomojuSession & { error?: { message?: string } };
  if (!res.ok) return { ok: false, error: data.error?.message ?? `KOMOJU ${res.status}` };
  return { ok: true, session: data };
}

/**
 * 가맹점 계정에서 사용 가능(승인 완료)한 결제수단 목록 조회.
 * GET /api/v1/payment_methods — 계정 심사에서 활성화된 수단만 반환된다.
 * → 활성 결제수단 확인용: { active: ["konbini","bank_transfer","pay_easy","paidy",...] }
 */
export async function listKomojuPaymentMethods(): Promise<
  { ok: true; active: string[] } | { ok: false; error: string }
> {
  const res = await fetch(`${API}/payment_methods`, { headers: { Authorization: authHeader() } });
  if (!res.ok) return { ok: false, error: `KOMOJU ${res.status}` };
  // 응답 형식: 기본은 배열 [{type_slug,...}], 일부 버전은 {data:[...]} 래퍼 — 둘 다 허용
  const raw = (await res.json()) as
    | Array<{ type_slug?: string; type?: string }>
    | { data?: Array<{ type_slug?: string; type?: string }> };
  const arr = Array.isArray(raw) ? raw : (raw.data ?? []);
  const active = arr.map((m) => String(m.type_slug ?? m.type ?? "")).filter(Boolean);
  return { ok: true, active };
}

export async function getKomojuSession(sessionId: string): Promise<KomojuSession | null> {
  const res = await fetch(`${API}/sessions/${sessionId}`, { headers: { Authorization: authHeader() } });
  if (!res.ok) return null;
  return (await res.json()) as KomojuSession;
}

/** 웹훅 서명 검증: X-KOMOJU-Signature = HMAC-SHA256(rawBody, secret) */
export function verifyKomojuSignature(rawBody: string, signature: string | null): boolean {
  const secret = process.env.KOMOJU_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}
