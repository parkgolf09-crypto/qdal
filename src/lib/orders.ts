/**
 * 주문 저장 — Supabase 영구 저장 (기존 인메모리 대체)
 *
 * 저장소: public.payment_orders (supabase-migration-payment-orders.sql)
 *   - RLS 활성화 + 익명 정책 없음 → publishable key로는 접근 불가
 *   - 서버는 SUPABASE_SERVICE_ROLE_KEY(실제 키)로만 읽기/쓰기
 *
 * 폴백: 로컬/데모 개발(프로덕션 외)에서만 서버 메모리(Map) 사용.
 *   프로덕션(VERCEL_ENV=production)에서는 DB 없이 주문을 만들지 않는다 (2026-09-14 강화):
 *   인메모리 폴백은 결제 검증·웹훅이 다른 인스턴스에서 실행될 때 주문을 유실시키고,
 *   "결제는 됐는데 주문이 없다"는 장애의 원인이 된다. DB 실패 시 500으로 실패해
 *   고객에게 재시도를 유도하는 편이 무료 리포트 유출보다 안전하다.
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
  /** 체크아웃 시 저장된 표시명 — 세션 없이 재방문한 고객의 표지 기본값 (2026-09-15) */
  userName?: string;
}

export interface Order {
  id: string;
  productId: string;
  method: "paddle" | "paypal" | "wise" | "komoju" | "stripe" | "toss";
  price: number; // JPY
  status: "pending" | "paid" | "failed";
  sajuInput?: SajuInput;
  createdAt: string;
  paidAt?: string;
  /** 결제 확정 트랜잭션 id (KOMOJU session/payment id) — 중복 발행 방지·증적용 */
  transactionId?: string;
  /** 리포트 발행(PDF+메일) 시각 — 1회 발행 보장용. null이면 아직 미발행 */
  issuedAt?: string;
}

/* ── 환경 판정 ─────────────────────────────────────────────── */

/** 프로덕션(또는 환경 미지정 서버)에서는 메모리 폴백을 절대 사용하지 않는다. */
const IS_PROD = process.env.VERCEL_ENV === "production" || process.env.NODE_ENV === "production";
/** 메모리 폴백 허용: 프로덕션이 아니면서 Supabase가 설정되지 않은 개발 환경뿐 */
function memFallbackAllowed(): boolean {
  return !IS_PROD && !supabaseConfigured();
}

/* ── 인메모리 저장소 (개발/데모 환경 전용 — 프로덕션에서는 미생성) ── */

const memOrders = (
  globalThis as unknown as { __sajujpOrders?: Map<string, Order> }
).__sajujpOrders ?? new Map<string, Order>();
(globalThis as unknown as { __sajujpOrders?: Map<string, Order> }).__sajujpOrders = memOrders;

function memOrderSet(order: Order): Order {
  memOrders.set(order.id, order);
  return order;
}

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
  transaction_id: string | null;
  issued_at?: string | null;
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
    transactionId: r.transaction_id ?? undefined,
    issuedAt: r.issued_at ?? undefined,
  };
}

/* ── 공개 API ──────────────────────────────────────────────── */

export function useDurableOrders(): boolean {
  return sbReady();
}

export async function createOrder(o: Omit<Order, "createdAt" | "status">): Promise<Order> {
  const order: Order = { ...o, status: "pending", createdAt: new Date().toISOString() };

  if (!sbReady()) {
    if (memFallbackAllowed()) {
      return memOrderSet(order);
    }
    // 프로덕션에서 Supabase 미설정/잠금 해제 불가 → 주문 생성 거부 (무료 결제 우회 차단)
    console.error("[orders] FATAL: production requires Supabase but sbReady()=false — refusing to create order", o.id);
    throw new Error("ORDER_STORAGE_UNAVAILABLE");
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
        // 프라이버시(2026-09-15): 생년월일·이름 등 주문서 내용은 DB에 저장하지 않는다.
        // 사주 데이터는 발행 시점에 클라이언트 세션→서버 메모리로만 흐른다.
        saju_input: null,
      }),
    });
    if (!res.ok && res.status !== 409) {
      const text = await res.text();
      console.error(`[orders] supabase insert failed ${res.status}: ${text.slice(0, 200)}`);
      if (memFallbackAllowed()) return memOrderSet(order);
      throw new Error("ORDER_STORAGE_UNAVAILABLE");
    }
  } catch (e) {
    if (e instanceof Error && e.message === "ORDER_STORAGE_UNAVAILABLE") throw e;
    console.error("[orders] supabase insert error:", e instanceof Error ? e.message : e);
    if (memFallbackAllowed()) return memOrderSet(order);
    throw new Error("ORDER_STORAGE_UNAVAILABLE");
  }
  return order;
}

export async function getOrder(id: string): Promise<Order | undefined> {
  if (!sbReady()) {
    if (memFallbackAllowed()) return memOrders.get(id);
    return undefined; // 프로덕션에서 DB 없이 조회 결과를 만들어내지 않는다
  }

  try {
    const url = `${SB_URL}/rest/v1/payment_orders?order_id=eq.${encodeURIComponent(id)}&select=*`;
    const res = await fetch(url, { headers: sbHeaders() });
    if (!res.ok) {
      console.error(`[orders] supabase select failed ${res.status}`);
      return memFallbackAllowed() ? memOrders.get(id) : undefined;
    }
    const rows = (await res.json()) as PaymentOrderRow[];
    if (rows.length === 0) {
      // DB에 없으면 메모리 폴백도 확인 (개발 환경에서만 존재할 수 있는 주문)
      return memFallbackAllowed() ? memOrders.get(id) : undefined;
    }
    return rowToOrder(rows[0]);
  } catch (e) {
    console.error("[orders] supabase select error:", e instanceof Error ? e.message : e);
    return memFallbackAllowed() ? memOrders.get(id) : undefined;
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
  // 프로덕션에서는 DB 갱신 실패 = paid 전환 실패 (거짓 paid 절대 금지)
  return false;
}

/**
 * 리포트 발행 1회 보장(claim): paid 주문에 대해 딱 한 번만 true를 돌려준다.
 *
 * 동작: issued_at is null 조건의 조건부 PATCH — 두 요청이 동시에 와도
 * DB 조건부 갱신이라 한쪽만 1행을 가져가므로 이중 발행이 없다.
 * (issued_at 컬럼은 supabase-migration-issued-at.sql — 아직 없으면
 *  PostgREST가 400을 돌려주는데, 그때는 게이트 1(paid 검증)만으로 운영하되
 *  실패를 로그로 남겨 마이그레이션 실행을 알린다.)
 */
/**
 * issued_at 컬럼 존재 여부 — 프로세스 내 1회만 프로브하고 캐시한다.
 * 컬럼이 없으면(마이그레이션 미실행) claimIssuance가 항상 실패하므로,
 * GPT 생성·PDF 렌더링 같은 고비용 작업 "전"에 호출해 토큰 낭비를 막는다.
 */
let issuedAtColumnCache: boolean | null = null;
export async function issuedAtColumnAvailable(): Promise<boolean> {
  if (issuedAtColumnCache !== null) return issuedAtColumnCache;
  if (!sbReady()) {
    issuedAtColumnCache = memFallbackAllowed();
    return issuedAtColumnCache;
  }
  try {
    const res = await fetch(
      `${SB_URL}/rest/v1/payment_orders?select=issued_at&limit=0`,
      { headers: sbHeaders() }
    );
    issuedAtColumnCache = res.ok;
    if (!res.ok) console.error(`[orders] issued_at probe failed ${res.status} — run supabase-migration-issued-at.sql`);
  } catch {
    issuedAtColumnCache = false;
  }
  return issuedAtColumnCache;
}

export async function claimIssuance(id: string): Promise<{ claimed: boolean; degraded?: string }> {
  if (!sbReady()) {
    const o = memOrders.get(id);
    if (!o || o.status !== "paid") return { claimed: false };
    if (o.issuedAt) return { claimed: false };
    o.issuedAt = new Date().toISOString();
    return { claimed: true };
  }
  try {
    // stale self-heal: 30분 전 claim은 프로세스 kill로 끝난 실패한 실행으로 간주하고 재인정
    // (백그라운드 작업이 강제 종료돼 claim만 남은 주문이 영구 잠기지 않게 한다)
    const staleIso = new Date(Date.now() - 30 * 60 * 1000).toISOString();
    const url =
      `${SB_URL}/rest/v1/payment_orders?order_id=eq.${encodeURIComponent(id)}` +
      `&status=eq.paid&or=(issued_at.is.null,issued_at.lt.${staleIso})`;
    const res = await fetch(url, {
      method: "PATCH",
      headers: { ...sbHeaders(), Prefer: "return=representation" },
      body: JSON.stringify({ issued_at: new Date().toISOString() }),
    });
    if (res.ok) {
      const rows = (await res.json()) as PaymentOrderRow[];
      return { claimed: rows.length > 0 };
    }
    const text = await res.text();
    // 발행 중복을 막는 issued_at이 없으면 fail-closed한다. migration 없이 발행을 허용하면
    // Vercel 동시 요청에서 PDF·메일이 중복 발송될 수 있다.
    console.error(`[orders] claimIssuance unavailable (${res.status}): ${text.slice(0, 120)}`);
    return { claimed: false, degraded: `issued_at unavailable (${res.status}) — run Supabase migration` };
  } catch (e) {
    console.error("[orders] claimIssuance error:", e instanceof Error ? e.message : e);
    return { claimed: false, degraded: "claim network error — retry after Supabase is available" };
  }
}

/**
 * 발행 claim 해제 — 이메일 발송 실패 등으로 발행을 완료하지 못했을 때
 * claim을 되돌려 고객(또는 백그라운드 재실행)이 다시 시도할 수 있게 한다.
 * (claim을 생성 끝나고 바로 이메일 전에만 잡기 때문에 실패 창이 매우 좁다)
 */
export async function releaseIssuance(id: string): Promise<void> {
  if (!sbReady()) {
    const o = memOrders.get(id);
    if (o) o.issuedAt = undefined;
    return;
  }
  try {
    const url = `${SB_URL}/rest/v1/payment_orders?order_id=eq.${encodeURIComponent(id)}`;
    await fetch(url, {
      method: "PATCH",
      headers: sbHeaders(),
      body: JSON.stringify({ issued_at: null }),
    });
  } catch {
    /* 베스트 에포트 — 해제 실패는 재시도 가능성만 낮춘다 */
  }
}

export function generateOrderId(): string {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const rnd = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `SJ-${ymd}-${rnd}`;
}
