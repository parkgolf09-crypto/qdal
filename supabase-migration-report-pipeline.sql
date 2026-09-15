-- ============================================================
-- sajujp — 2026-09-15: 리포트 파이프라인 복구 마이그레이션 (통합판)
--
-- 검증에서 발견된 3개 문제를 한 번에 고친다 (전부 멱등 — 몇 번 실행해도 안전):
--  [1] public.orders 테이블 부재 → saveOrderRecord 기록이 404로 전부 유실
--      (프로젝트에 supabase.sql의 orders 생성이 실행되지 않았음)
--  [2] public.customer_emails 에 service_role 권한 없음 → 이메일 저장 42501 실패
--      (테이블이 SQL Editor 기본 소유자로 만들어져 sb_secret_ 키가 INSERT 불가)
--  [3] public.payment_orders.issued_at 없음 → 발행 1회 보장(claim)이 degraded 동작
--
-- 실행: Supabase Dashboard → SQL Editor → 이 파일 전체 붙여넣기 → Run (1회)
-- 기존 데이터 훼손 없음. payment_orders는 재생성하지 않는다(컬럼만 추가).
-- ============================================================

-- ────────────────────────────────────────────────────────────
-- [1] public.orders — 리포트 발행 기록 테이블 (saveOrderRecord 저장 대상)
--     saveOrderRecord가 보내는 모든 필드를 포함한 완전 스키마.
--     (기존 supabase.sql + migration-20260913 통합 + 확장 필드 전부)
-- ────────────────────────────────────────────────────────────
create table if not exists public.orders (
  id                  uuid primary key default gen_random_uuid(),
  order_id            text not null unique,
  product_id          text not null,
  product_name        text,
  email               text,
  birth_date          date,
  birth_hour          numeric,
  gender              text,
  pillars             text,
  gyeok_guk           text,
  engine_version      integer not null default 1,
  created_at          timestamptz not null default now(),
  -- 2026-09-13 확장 (결제사·리포트 상태·비용 추적)
  tier                text,
  payment_provider    text default 'paddle',
  payment_status      text,
  report_status       text,
  prompt_version      text,
  ziwei_engine_version text,
  input_tokens        integer,
  output_tokens       integer,
  estimated_ai_cost   numeric,
  pdf_pages           integer,
  pdf_bytes           integer,
  email_status        text,
  error_message       text
);

alter table public.orders enable row level security;

-- 서버(sb_secret_ service_role 키) 전용 접근. anon 정책은 만들지 않는다(외부 읽기 금지).
grant insert, select, update on public.orders to service_role;

create index if not exists idx_orders_order_id   on public.orders (order_id);
create index if not exists idx_orders_email      on public.orders (email);
create index if not exists idx_orders_created    on public.orders (created_at desc);

-- ────────────────────────────────────────────────────────────
-- [2] customer_emails — service_role 권한 보강 (42501 수정)
--     기존 anon 정책은 유지. sb_secret_ 키로 INSERT/SELECT 가능하게.
-- ────────────────────────────────────────────────────────────
grant insert, select, update on public.customer_emails to service_role;
-- 집계 뷰가 존재할 때만 권한 부여 (supabase.sql 미실행 프로젝트에서도 스크립트 전체가 끊기지 않게)
do $$
begin
  if exists (select 1 from information_schema.views where table_schema = 'public' and table_name = 'customer_emails_count') then
    grant select on public.customer_emails_count to service_role;
  end if;
end $$;

-- ────────────────────────────────────────────────────────────
-- [3] payment_orders.issued_at — 발행 1회 보장(claim) 활성화
--     claimIssuance()가 status=paid AND issued_at IS NULL 조건부 PATCH로
--     딱 1회만 true → PDF·이메일 이중 발행 원천 차단.
-- ────────────────────────────────────────────────────────────
alter table public.payment_orders
  add column if not exists issued_at timestamptz;

create index if not exists idx_payment_orders_issued
  on public.payment_orders (issued_at);

-- ────────────────────────────────────────────────────────────
-- [4] 프라이버시 정화 (2026-09-15) — "주문서 내용은 저장하지 않는다"
--     기존에 저장된 생년월일·출생시간·사주 기둥·격국을 전부 삭제하고 컬럼 자체를 제거.
--     남는 것: 이메일·상품명·티어·결제/발행 상태·토큰·비용·PDF 통계 (운영 통계만)
--     payment_orders.saju_input(생년월일 jsonb)도 전부 null로 정화 (컬럼은 유지 — 코드가 null만 기록)
-- ────────────────────────────────────────────────────────────
update public.orders set
  birth_date = null,
  birth_hour = null,
  pillars    = null,
  gyeok_guk  = null;

alter table public.orders drop column if exists birth_date;
alter table public.orders drop column if exists birth_hour;
alter table public.orders drop column if exists pillars;
alter table public.orders drop column if exists gyeok_guk;

update public.payment_orders set saju_input = null where saju_input is not null;

-- ============================================================
-- 확인 쿼리 (Run 후 아래를 드래그 실행해 모두 OK면 완료):
--   select count(*) from public.orders;
--   insert into public.customer_emails (email, source) values ('sql-check@example.com','check') returning email;
--   select issued_at is null as ok from public.payment_orders limit 1;
--   select column_name from information_schema.columns
--     where table_schema='public' and table_name='orders'
--       and column_name in ('birth_date','birth_hour','pillars','gyeok_guk');  -- 0행이면 정화 완료
-- ============================================================
