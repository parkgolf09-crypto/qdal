-- ============================================================
-- sajujp — 2026-09-13: 결제 주문(order lifecycle) 영구 저장 마이그레이션
-- 목적: src/lib/orders.ts가 서버 메모리(Map) 대신 Supabase에 주문을 저장한다.
--       서버리스(Vercel)에서 인스턴스가 바뀌어도 결제 검증/웹훅이 주문을 잃지 않는다.
--
-- Supabase Dashboard → SQL Editor에서 전체 실행.
-- ※ 기존 public.orders(리포트 발행 기록)와는 별개 테이블(payment_orders)이다.
--
-- 보안 설계:
--   - RLS 활성화 + 익명 정책 없음 → publishable key(anon)로는 읽기/쓰기 불가
--   - 서버는 service_role 키로만 접근 (SUPABASE_SERVICE_ROLE_KEY 필수 — 실제 키!)
--   - 주문 상태를 조작하려면 반드시 서버 비밀키가 필요 → 무료 결제 우회 차단
-- ============================================================

create table if not exists public.payment_orders (
  id             uuid primary key default gen_random_uuid(),
  order_id       text not null unique,
  product_id     text not null,
  method         text not null default 'komoju',   -- paddle | paypal | wise | komoju
  price_jpy      integer not null,
  status         text not null default 'pending',  -- pending | paid | failed
  saju_input     jsonb,                            -- 생년월일시/성별 (리포트 생성 입력)
  session_id     text,                             -- KOMOJU session id
  transaction_id text,                             -- 프로바이더 결제 참조 (KOMOJU payment/session id, Paddle txn id)
  created_at     timestamptz not null default now(),
  paid_at        timestamptz,
  updated_at     timestamptz not null default now()
);

alter table public.payment_orders enable row level security;

-- 익명(anon)/인증(authenticated) 역할에는 어떤 정책도 만들지 않는다.
-- → publishable key로는 select/insert/update 전부 불가 (RLS가 전면 차단)
-- → 서버는 service_role 키(RLS 우회)로만 접근

grant insert, select, update on public.payment_orders to service_role;

create index if not exists idx_payment_orders_order_id on public.payment_orders (order_id);
create index if not exists idx_payment_orders_status   on public.payment_orders (status);
create index if not exists idx_payment_orders_created  on public.payment_orders (created_at desc);

-- 확인:
-- select order_id, status, price_jpy, created_at from public.payment_orders order by created_at desc limit 10;
