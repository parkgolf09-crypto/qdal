import { NextRequest, NextResponse } from "next/server";
import { verifyStripeSignature } from "@/lib/stripe";
import { markPaid } from "@/lib/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const raw = await req.text();
  const signature = req.headers.get("stripe-signature");

  if (!(await verifyStripeSignature(raw, signature))) {
    return NextResponse.json({ error: "signature mismatch" }, { status: 400 });
  }

  try {
    const event = JSON.parse(raw) as {
      type?: string;
      data?: { object?: { id?: string; client_reference_id?: string; payment_status?: string } };
    };
    const obj = event.data?.object;
    if (event.type === "checkout.session.completed" && obj?.client_reference_id) {
      const paid = await markPaid(obj.client_reference_id, obj.id);
      if (!paid) return NextResponse.json({ error: "order update failed" }, { status: 500 });
    }
    return NextResponse.json({ received: true });
  } catch {
    return NextResponse.json({ error: "invalid payload" }, { status: 400 });
  }
}
