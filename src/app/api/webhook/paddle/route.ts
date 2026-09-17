import { NextRequest, NextResponse } from "next/server";
import { markPaid } from "@/lib/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const secret = process.env.PADDLE_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "PADDLE_WEBHOOK_SECRET 미설정" }, { status: 503 });
  }

  const raw = await req.text();
  const signature = req.headers.get("paddle-signature") ?? "";

  // Paddle 서명 검증: ts=...;h1=...
  const parts = Object.fromEntries(
    signature.split(";").map((kv) => {
      const [k, ...v] = kv.split("=");
      return [k.trim(), v.join("=")];
    })
  );
  const ts = parts["ts"];
  const h1 = parts["h1"];

  if (!ts || !h1) {
    return NextResponse.json({ error: "invalid signature header" }, { status: 400 });
  }
  // 5분 이내 타임스탬프 체크 (리플레이 방지)
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) {
    return NextResponse.json({ error: "signature timestamp expired" }, { status: 400 });
  }

  // HMAC-SHA256(secret, `${ts}:${rawBody}`) 대조
  const { createHmac, timingSafeEqual } = await import("node:crypto");
  const expected = createHmac("sha256", secret).update(`${ts}:${raw}`).digest("hex");
  const given = Buffer.from(h1, "utf8");
  const exp = Buffer.from(expected, "utf8");
  if (given.length !== exp.length || !timingSafeEqual(given, exp)) {
    return NextResponse.json({ error: "signature mismatch" }, { status: 400 });
  }

  try {
    const event = JSON.parse(raw) as {
      eventType?: string;
      event_type?: string;
      data?: {
        id?: string;
        status?: string;
        customData?: { orderId?: string };
        custom_data?: { orderId?: string; order_id?: string };
      };
    };
    const orderId = event.data?.customData?.orderId ?? event.data?.custom_data?.orderId ?? event.data?.custom_data?.order_id;
    const eventType = event.eventType ?? event.event_type;
    if (eventType === "transaction.completed" && orderId) {
      const paid = await markPaid(orderId, event.data?.id);
      if (!paid) return NextResponse.json({ error: "order update failed" }, { status: 500 });
    }
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "invalid payload" }, { status: 400 });
  }
}
