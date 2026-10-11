const TOSS_API = "https://api.tosspayments.com/v1";
const SUPPORTED_EASY_PAY_PROVIDERS = new Set(["ALIPAY", "PAYPAY", "WECHATPAY"]);

function secretKey(): string | undefined {
  const key = process.env.TOSS_SECRET_KEY?.trim();
  return key && !key.includes("YOUR_") ? key : undefined;
}

export function tossConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY?.trim() && secretKey());
}

export function tossClientKey(): string | undefined {
  const key = process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY?.trim();
  return key && !key.includes("YOUR_") ? key : undefined;
}

export function tossEasyPayProviders(): string[] {
  const raw = process.env.TOSS_EASY_PAY_PROVIDERS || process.env.TOSS_EASY_PAY_PROVIDER || "";
  return [...new Set(raw.split(",").map((value) => value.trim().toUpperCase()).filter((value) => SUPPORTED_EASY_PAY_PROVIDERS.has(value)))];
}

/** Legacy single-provider accessor retained for existing callers. */
export function tossEasyPayProvider(): string | undefined {
  return tossEasyPayProviders()[0];
}

export async function confirmTossPayment(input: {
  paymentKey: string;
  orderId: string;
  amount: number;
}): Promise<{ ok: true; paymentKey: string } | { ok: false; status: number; error: string }> {
  const key = secretKey();
  if (!key) return { ok: false, status: 503, error: "TOSS_SECRET_KEY 미설정" };

  let response: Response;
  try {
    response = await fetch(`${TOSS_API}/payments/confirm`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${key}:`).toString("base64")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(input),
    });
  } catch {
    return { ok: false, status: 502, error: "Toss 승인 서버에 연결할 수 없습니다" };
  }

  const data = (await response.json().catch(() => ({}))) as { message?: string; code?: string; paymentKey?: string };
  if (!response.ok) {
    return { ok: false, status: response.status >= 400 && response.status < 500 ? 400 : 502, error: data.message ?? data.code ?? "Toss 결제 승인에 실패했습니다" };
  }
  return { ok: true, paymentKey: data.paymentKey ?? input.paymentKey };
}
