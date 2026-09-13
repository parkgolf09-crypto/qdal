import { NextRequest, NextResponse } from "next/server";
import { getOrder } from "@/lib/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const { id } = await ctx.params;
  const order = await getOrder(id);
  if (!order) {
    return NextResponse.json({ error: "주문을 찾을 수 없습니다" }, { status: 404 });
  }
  return NextResponse.json({
    id: order.id,
    productId: order.productId,
    status: order.status,
    price: order.price,
    paidAt: order.paidAt ?? null,
  });
}
