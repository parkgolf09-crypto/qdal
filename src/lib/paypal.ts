/**
 * PayPal Checkout (Orders API v2) — KOMOJU 제2 결제 경로
 *
 * 정책 확인 (2026-09-14): PayPal Acceptable Use Policy의 금지 목록·사전승인 목록에
 *   점술/운세(fortune-telling)는 포함되지 않음 (Stripe·Paddle·Payoneer와 다름).
 *   → 사주 리포트 판매에 사용 가능. 한국 PayPal 비즈니스 계정으로 정산(원화 출금) 가능.
 *
 * .env.local에 설정 (선택 — 없으면 이 경로는 비활성, 체크아웃은 KOMOJU로 폴백):
 *   PAYPAL_CLIENT_ID=AXxxxx...
 *   PAYPAL_SECRET=EFxxxx...
 *   PAYPAL_ENV=sandbox | live   ← live는 명시적으로만 (기본 sandbox)
 *   PAYPAL_WEBHOOK_ID=xxxx      ← 웹훅 서명 검증용 (웹훅 등록 시 발급)
 *   Webhook: PAYMENT.CAPTURE.COMPLETED → /api/webhook/paypal
 *
 * 흐름 (KOMOJU와 동일 패턴):
 *   1) 서버가 Order 생성 (JPY, reference_id=orderId — 주문 바인딩의 근거)
 *   2) 고객을 approve 링크로 리다이렉트 → PayPal 로그인/카드로 승인
 *   3) return_url 복귀 (?token=<paypal order id>)
 *   4) 서버가 capture → COMPLETED면 markPaid (Supabase payment_orders)
 *   5) (백업) PAYMENT.CAPTURE.COMPLETED 웹훅 → custom_id=orderId로 markPaid
 */

const API_LIVE = "https://api-m.paypal.com";
const API_SB = "https://api-m.sandbox.paypal.com";

function apiBase(): string {
  return process.env.PAYPAL_ENV === "live" ? API_LIVE : API_SB;
}

export function paypalConfigured(): boolean {
  const id = process.env.PAYPAL_CLIENT_ID;
  const sec = process.env.PAYPAL_SECRET;
  return Boolean(id && sec && id.length > 10 && sec.length > 10 && !id.includes("YOUR_"));
}

/* ── OAuth 토큰 (모듈 캐시 — expires_in ~9시간, 5분 여유로 재발급) ── */

let cachedToken: string | null = null;
let tokenExpiresAt = 0;

async function accessToken(): Promise<string> {
  const now = Date.now();
  if (cachedToken && now < tokenExpiresAt) return cachedToken;

  const basic = Buffer.from(
    `${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_SECRET}`
  ).toString("base64");
  const res = await fetch(`${apiBase()}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`PayPal OAuth failed ${res.status}: ${t.slice(0, 160)}`);
  }
  const d = (await res.json()) as { access_token: string; expires_in: number };
  cachedToken = d.access_token;
  tokenExpiresAt = now + (d.expires_in - 300) * 1000;
  return cachedToken;
}

/* ── Orders API v2 ─────────────────────────────────────────── */

export interface PaypalOrder {
  id: string;
  status?: string;
  purchase_units?: Array<{
    reference_id?: string;
    custom_id?: string;
    amount?: { currency_code?: string; value?: string };
    payments?: {
      captures?: Array<{ id?: string; status?: string }>;
    };
  }>;
  links?: Array<{ rel: string; href: string }>;
  error?: { message?: string };
}

export async function createPaypalOrder(opts: {
  amountJpy: number;
  productName: string;
  orderId: string;
  returnUrl: string;
  cancelUrl: string;
  brandName: string;
}): Promise<{ ok: true; order: PaypalOrder } | { ok: false; error: string }> {
  const token = await accessToken();
  const res = await fetch(`${apiBase()}/v2/checkout/orders`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      intent: "CAPTURE",
      purchase_units: [
        {
          reference_id: opts.orderId,
          custom_id: opts.orderId,
          description: opts.productName.slice(0, 127),
          amount: {
            currency_code: "JPY",
            value: String(opts.amountJpy), // JPY는 소수점 없음
          },
        },
      ],
      application_context: {
        brand_name: opts.brandName.slice(0, 127),
        locale: "ja-JP",
        shipping_preference: "NO_SHIPPING",
        user_action: "PAY_NOW",
        return_url: opts.returnUrl,
        cancel_url: opts.cancelUrl,
      },
    }),
  });
  const data = (await res.json()) as PaypalOrder;
  if (!res.ok || !data.id) {
    return { ok: false, error: data.error?.message ?? `PayPal ${res.status}` };
  }
  return { ok: true, order: data };
}

export function paypalApproveUrl(order: PaypalOrder): string | null {
  return order.links?.find((l) => l.rel === "approve")?.href ?? null;
}

export async function getPaypalOrder(orderId2: string): Promise<PaypalOrder | null> {
  const token = await accessToken();
  const res = await fetch(`${apiBase()}/v2/checkout/orders/${encodeURIComponent(orderId2)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  return (await res.json()) as PaypalOrder;
}

export async function capturePaypalOrder(orderId2: string): Promise<PaypalOrder | null> {
  const token = await accessToken();
  const res = await fetch(
    `${apiBase()}/v2/checkout/orders/${encodeURIComponent(orderId2)}/capture`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: "{}",
    }
  );
  if (!res.ok) return null;
  return (await res.json()) as PaypalOrder;
}

/**
 * 웹훅 서명 검증 — PayPal 공식 방식: verify-webhook-signature API 호출.
 * (인증서 체인 파싱 대신 PayPal 서버에 검증을 위임 — 위조 불가, 권장 방식)
 * PAYPAL_WEBHOOK_ID 미설정 시 false (fail-closed).
 */
export async function verifyPaypalWebhook(
  headers: Headers,
  event: unknown
): Promise<boolean> {
  const webhookId = process.env.PAYPAL_WEBHOOK_ID;
  if (!webhookId) return false;

  const authAlgo = headers.get("paypal-auth-algo");
  const certUrl = headers.get("paypal-cert-url");
  const transmissionId = headers.get("paypal-transmission-id");
  const transmissionSig = headers.get("paypal-transmission-sig");
  const transmissionTime = headers.get("paypal-transmission-time");
  if (!authAlgo || !certUrl || !transmissionId || !transmissionSig || !transmissionTime) {
    return false;
  }

  const token = await accessToken();
  const res = await fetch(`${apiBase()}/v1/notifications/verify-webhook-signature`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      auth_algo: authAlgo,
      cert_url: certUrl,
      transmission_id: transmissionId,
      transmission_sig: transmissionSig,
      transmission_time: transmissionTime,
      webhook_id: webhookId,
      webhook_event: event,
    }),
  });
  if (!res.ok) return false;
  const d = (await res.json()) as { verification_status?: string };
  return d.verification_status === "SUCCESS";
}
