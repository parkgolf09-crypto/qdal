/**
 * KOMOJU 결제 (PayPay 지원) — https://komoju.com/api/v1/sessions
 *
 * .env.local에 설정:
 *   KOMOJU_SECRET_KEY=sk_xxxxx          (Merchant Settings에서 발급)
 *   KOMOJU_WEBHOOK_SECRET=whsec_xxxxx   (Webhook 설정 시 발급)
 *
 * 흐름:
 *   1) 서버가 session 생성 (amount, currency=JPY, return_url, payment_types=[paypay])
 *   2) 고객을 session_url로 리다이렉트 → PayPay 앱/QR로 결제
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

function authHeader(): string {
  return `Basic ${Buffer.from(process.env.KOMOJU_SECRET_KEY + ":").toString("base64")}`;
}

export interface KomojuSession {
  id: string;
  session_url: string;
  status: "pending" | "cancelled" | "complete" | "completed" | string;
  payment?: { status?: string } | null;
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
      customer_email: opts.customerEmail || undefined,
      external_order_num: opts.externalOrderNum,
      payment_types: opts.paymentTypes ?? (process.env.KOMOJU_PAYMENT_TYPES?.split(",").map((s) => s.trim()).filter(Boolean) || ["konbini", "paidy"]),
      locale: "ja",
    }),
  });
  const data = (await res.json()) as KomojuSession & { error?: { message?: string } };
  if (!res.ok) return { ok: false, error: data.error?.message ?? `KOMOJU ${res.status}` };
  return { ok: true, session: data };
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
