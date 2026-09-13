/**
 * 주문 저장 — Supabase 영구 저장 (기존 인메모리 대체)
 *
 * 저장소: public.payment_orders (supabase-migration-payment-orders.sql)
 *   - RLS 활성화 + 익명 정책 없음 → publishable key로는 접근 불가
 *   - 서버는 SUPABASE_SERVICE_ROLE_KEY(실제 키)로만 읽기/쓰기
 *
 * 폴백: Supabase 미설정 시 기존처럼 서버 메모리(Map) 사용.
 *   데모/로컬 개발용. 프로덕션(Vercel)에서는 Supabase 필수 —
 *   결제 검증(komoju-verify)과 웹훅이 서로 다른 인스턴스에서 실행되므로
 *   인메모리면 주문을 잃어 결제가 유실된다.
 *
 * 인터페이스는 기존과 동일 (createOrder / getOrder / markPaid / generateOrderId)
 * → 호출부(checkout, verify, webhook, demo-complete, order/[id]) 수정 불필요.
 */
import { supabaseConfigured } from "@/lib/supabase";

export interface SajuInput {
  year: number;
  month: number;
  day: number;
  hour: number | null;
  gender: "남" | "여";
}

export interface Order {
  id: string;
  productId: string;
  method: "paddle" | "paypal" | "wise" | "komoju" | "stripe";
  price: number; // JPY
  status: "pending" | "paid" | "failed";
  sajuInput?: SajuInput;
  createdAt: string;
  paidAt?: string;
}

/* ── 인메모리 폴백 (Supabase 미설정 시에만 사용) ───────────── */

const memOrders = (
  globalThis as unknown as { __sajujpOrders?: Map<string, Order> }
).__sajujpOrders ?? new Map<string, Order>();
(globalThis as unknown as { __sajujpOrders?: Map<string, Order> }).__sajujpOrders = memOrders;

/* ── Supabase REST 매핑 ─────────────────────────────────────── */

const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

function sbReady(): boolean {
  // service_role 키 형식: legacy JWT(200자+) 또는 신규 sb_secret_(39자) — 둘 다 허용.
  // length>100 만 검사하면 sb_secret_ 키를 "미설정"으로 오판해 메모리 폴백으로 빠진다 (2026-09-14 수정).
  return supabaseConfigured() && Boolean(
    SB_KEY && !SB_KEY.includes("YOUR_") && (SB_KEY.startsWith("sb_secret_") || SB_KEY.length > 100)
  );
}

function sbHeaders(): Record<string, string> {
  return {
    apikey: SB_KEY!,
    Authorization: `Bearer ${SB_KEY!}`,
    "Content-Type": "application/json",
  };
}

interface PaymentOrderRow {
  order_id: string;
  product_id: string;
  method: string;
  price_jpy: number;
  status: string;
  saju_input: SajuInput | null;
  created_at: string;
  paid_at: string | null;
}

function rowToOrder(r: PaymentOrderRow): Order {
  return {
    id: r.order_id,
    productId: r.product_id,
    method: r.method as Order["method"],
    price: r.price_jpy,
    status: r.status as Order["status"],
    sajuInput: r.saju_input ?? undefined,
    createdAt: r.created_at,
    paidAt: r.paid_at ?? undefined,
  };
}

/* ── 공개 API ──────────────────────────────────────────────── */

export function useDurableOrders(): boolean {
  return sbReady();
}

export async function createOrder(o: Omit<Order, "createdAt" | "status">): Promise<Order> {
  const order: Order = { ...o, status: "pending", createdAt: new Date().toISOString() };

  if (!sbReady()) {
    memOrders.set(o.id, order);
    return order;
  }

  try {
    const res = await fetch(`${SB_URL}/rest/v1/payment_orders`, {
      method: "POST",
      headers: sbHeaders(),
      body: JSON.stringify({
        order_id: order.id,
        product_id: order.productId,
        method: order.method,
        price_jpy: order.price,
        status: "pending",
        saju_input: order.sajuInput ?? null,
      }),
    });
    if (!res.ok && res.status !== 409) {
      const text = await res.text();
      console.error(`[orders] supabase insert failed ${res.status}: ${text.slice(0, 200)}`);
      // DB 장애 시에도 결제 흐름이 막히지 않도록 메모리로 폴백 (웹훅 유실 위험은 있음)
      memOrders.set(o.id, order);
    }
  } catch (e) {
    console.error("[orders] supabase insert error:", e instanceof Error ? e.message : e);
    memOrders.set(o.id, order);
  }
  return order;
}

export async function getOrder(id: string): Promise<Order | undefined> {
  if (!sbReady()) return memOrders.get(id);

  try {
    const url = `${SB_URL}/rest/v1/payment_orders?order_id=eq.${encodeURIComponent(id)}&select=*`;
    const res = await fetch(url, { headers: sbHeaders() });
    if (!res.ok) {
      console.error(`[orders] supabase select failed ${res.status}`);
      return memOrders.get(id);
    }
    const rows = (await res.json()) as PaymentOrderRow[];
    if (rows.length === 0) {
      // Supabase에 없으면 메모리 폴백도 확인 (DB 장애로 메모리에만 저장된 주문)
      return memOrders.get(id);
    }
    return rowToOrder(rows[0]);
  } catch (e) {
    console.error("[orders] supabase select error:", e instanceof Error ? e.message : e);
    return memOrders.get(id);
  }
}

export async function markPaid(id: string, transactionId?: string): Promise<boolean> {
  if (!sbReady()) {
    const o = memOrders.get(id);
    if (!o) return false;
    o.status = "paid";
    o.paidAt = transactionId ?? new Date().toISOString();
    return true;
  }

  try {
    const url = `${SB_URL}/rest/v1/payment_orders?order_id=eq.${encodeURIComponent(id)}`;
    const res = await fetch(url, {
      method: "PATCH",
      headers: { ...sbHeaders(), Prefer: "return=representation" },
      body: JSON.stringify({
        status: "paid",
        paid_at: new Date().toISOString(),
        ...(transactionId ? { transaction_id: transactionId } : {}),
      }),
    });
    if (res.ok) {
      const rows = (await res.json()) as PaymentOrderRow[];
      return rows.length > 0;
    }
    console.error(`[orders] supabase update failed ${res.status}: ${(await res.text()).slice(0, 200)}`);
  } catch (e) {
    console.error("[orders] supabase update error:", e instanceof Error ? e.message : e);
  }
  // DB 실패 시 메모리라도 갱신 (같은 인스턴스 내 verify 흐름은 성공)
  const o = memOrders.get(id);
  if (o) {
    o.status = "paid";
    o.paidAt = transactionId ?? new Date().toISOString();
    return true;
  }
  return false;
}

export function generateOrderId(): string {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const rnd = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `SJ-${ymd}-${rnd}`;
}
