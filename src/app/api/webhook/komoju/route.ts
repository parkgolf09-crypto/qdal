import { NextRequest, NextResponse } from "next/server";
import { verifyKomojuSignature } from "@/lib/komoju";
import { markPaid } from "@/lib/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const raw = await req.text();
  const signature = req.headers.get("x-komoju-signature");

  if (!verifyKomojuSignature(raw, signature)) {
    return NextResponse.json({ error: "signature mismatch" }, { status: 400 });
  }

  try {
    const event = JSON.parse(raw) as {
      event?: string;
      data?: {
        status?: string;
        external_order_num?: string;
        session_id?: string;
        payment?: { status?: string };
      };
    };

    const orderId = event.data?.external_order_num;
    const captured = event.event === "payment.captured" ||
      (event.event === "payment.updated" && event.data?.payment?.status === "captured");

    if (captured && orderId) {
      const paid = await markPaid(orderId, event.data?.session_id);
      if (!paid) return NextResponse.json({ error: "order update failed" }, { status: 500 });
    }
    return NextResponse.json({ received: true });
  } catch {
    return NextResponse.json({ error: "invalid payload" }, { status: 400 });
  }
}
