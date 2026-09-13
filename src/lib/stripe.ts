/**
 * Stripe Checkout (신용카드) — KOMOJU 외 카드 결제 대체 경로 (dormant)
 *
 * ⚠️ 정책 확인 (2026-09-13):
 *   Stripe 금지/제한 목록에 "Psychic services and fortune tellers" 명시.
 *   → 사주 리포트를 "점술/운세"로 표현하면 계정 정지 위험이 크다.
 *   사용한다면 상품 표기를 "문화/역사 콘텐츠 리포트" 등으로 하고 리스크 감수.
 *
 * ⚠️ 계정 요건: Stripe는 한국에 제공되지 않음 (stripe.com/global).
 *   일본 계정 = 일본 entity(개인사업자 포함) 필요. 한국 거주자는 미국 등 외국 계정 필요.
 *   → 키가 없으면 이 모듈은 아무 동작도 하지 않고, 체크아웃은 KOMOJU로 폴백된다.
 *
 * .env.local에 설정 (선택):
 *   STRIPE_SECRET_KEY=sk_test_... / sk_live_...
 *   STRIPE_WEBHOOK_SECRET=whsec_...
 *   Webhook: checkout.session.completed → /api/webhook/stripe
 *
 * 흐름 (KOMOJU와 동일 패턴):
 *   1) 서버가 Checkout Session 생성 (mode=payment, JPY, client_reference_id=orderId)
 *   2) 고객을 session.url 로 리다이렉트 → 카드 입력
 *   3) 결제 완료 후 success_url 복귀
 *   4) (백업) checkout.session.completed 웹훅 → markPaid
 */

const API = "https://api.stripe.com/v1";

export function stripeConfigured(): boolean {
  const k = process.env.STRIPE_SECRET_KEY;
  return Boolean(k && k.length > 20);
}

export interface StripeSession {
  id: string;
  url: string;
  status?: string;
  payment_status?: string;
}

export async function createStripeCheckoutSession(opts: {
  amountJpy: number;
  productName: string;
  orderId: string;
  successUrl: string;
  cancelUrl: string;
  customerEmail?: string;
}): Promise<{ ok: true; session: StripeSession } | { ok: false; error: string }> {
  // Stripe Checkout API: form-encoded
  const body = new URLSearchParams();
  body.set("mode", "payment");
  body.set("client_reference_id", opts.orderId);
  body.set("success_url", opts.successUrl);
  body.set("cancel_url", opts.cancelUrl);
  body.set("line_items[0][quantity]", "1");
  body.set("line_items[0][price_data][currency]", "jpy");
  body.set("line_items[0][price_data][unit_amount]", String(opts.amountJpy));
  body.set("line_items[0][price_data][product_data][name]", opts.productName);
  if (opts.customerEmail) body.set("customer_email", opts.customerEmail);

  const res = await fetch(`${API}/checkout/sessions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });
  const data = (await res.json()) as StripeSession & { error?: { message?: string } };
  if (!res.ok || !data.url) {
    return { ok: false, error: data.error?.message ?? `Stripe ${res.status}` };
  }
  return { ok: true, session: data };
}

export async function getStripeSession(sessionId: string): Promise<StripeSession | null> {
  const res = await fetch(`${API}/checkout/sessions/${encodeURIComponent(sessionId)}`, {
    headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}` },
  });
  if (!res.ok) return null;
  return (await res.json()) as StripeSession;
}

/**
 * 웹훅 서명 검증: Stripe-Signature: t=...,v1=...
 * v1 = HMAC-SHA256(secret, `${t}.${rawBody}`)
 */
export async function verifyStripeSignature(
  rawBody: string,
  signatureHeader: string | null
): Promise<boolean> {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !signatureHeader) return false;

  const parts = Object.fromEntries(
    signatureHeader.split(",").map((kv) => {
      const [k, ...v] = kv.split("=");
      return [k.trim(), v.join("=")];
    })
  );
  const t = parts["t"];
  const v1 = parts["v1"];
  if (!t || !v1) return false;

  // 리플레이 방지: 5분 이내
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;

  const { createHmac, timingSafeEqual } = await import("node:crypto");
  const expected = createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(v1);
  return a.length === b.length && timingSafeEqual(a, b);
}
