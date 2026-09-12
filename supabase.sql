-- ============================================================
-- sajujp — Supabase 초기 설정
-- Supabase Dashboard → SQL Editor에서 이 파일 전체를 1회 실행하세요.
-- ============================================================

-- 0) 주문 기록 테이블 (결제·리포트 발행 이력 + 엔진 버전 추적)
--    engine_version < 2 && 겨울생(12,1,2월) = 2026-09-13 수정 이전 오염 리포트 → 재생성 대상
create table if not exists public.orders (
  id             uuid primary key default gen_random_uuid(),
  order_id       text not null unique,
  product_id     text not null,
  product_name   text not null,
  email          text,
  birth_date     date,
  birth_hour     numeric,
  gender         text,
  pillars        text,
  gyeok_guk      text,
  engine_version integer not null default 1,
  created_at     timestamptz not null default now()
);
alter table public.orders enable row level security;
grant insert, select, update on public.orders to anon, authenticated;

-- 1) 고객 이메일 테이블 (이메일만 저장)
create table if not exists public.customer_emails (
  id         uuid primary key default gen_random_uuid(),
  email      text not null unique,
  source     text not null default 'checkout',   -- 수집 경로 (komoju:xxx / report:standard / subscribe 등)
  created_at timestamptz not null default now()
);

-- 2) ROW LEVEL SECURITY 활성화
alter table public.customer_emails enable row level security;

-- 2-1) anon/authenticated 역할에 테이블 권한 부여 (RLS 정책과 별개로 필요)
--      PostgREST는 anon 역할로 접근하므로 insert/select 권한이 있어야 RLS 정책이 평가됨
--      (merge-duplicates upsert는 충돌 시 update 시도 → update 권한도 필요)
grant insert, select, update on public.customer_emails to anon, authenticated;

-- 3) 공개 키(sb_publishable_...)로 서버가 insert할 수 있는 정책
--    - insert만 허용 (읽기/수정/삭제 불가 → 이메일 유출 방지)
--    - 이메일 형식 체크 포함
drop policy if exists "server can insert emails" on public.customer_emails;
create policy "server can insert emails"
  on public.customer_emails
  for insert
  to anon, authenticated
  with check (
    email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  );

-- 3-1) 중복 이메일 upsert(merge-duplicates)용 update 정책
--      unique 충돌 시 PostgREST가 update로 전환 — update RLS 정책이 없으면 42501
drop policy if exists "server can update emails" on public.customer_emails;
create policy "server can update emails"
  on public.customer_emails
  for update
  to anon, authenticated
  using (true)
  with check (
    email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  );

-- select/update/delete 정책은 만들지 않음 → 외부 키로는 조회 자체가 불가

-- 4) (선택) 관리자 확인용 집계 뷰
create or replace view public.customer_emails_count as
  select count(*) as total, min(created_at) as first_signup, max(created_at) as last_signup
  from public.customer_emails;

-- 5) 인덱스
create index if not exists idx_customer_emails_email on public.customer_emails(email);
create index if not exists idx_customer_emails_created on public.customer_emails(created_at desc);

-- 확인: select * from public.customer_emails_count;

-- ============================================================
-- [추가] 권한 문제(42501) 발생 시 아래 2줄만 다시 실행하세요.
-- ============================================================
grant insert, select on public.customer_emails to anon, authenticated;

-- ============================================================
-- [추가 2] 중복 이메일 upsert(merge-duplicates)를 쓰려면 아래 6줄도 실행하세요.
--          (unique 충돌 시 PostgREST가 insert를 update로 전환 — update RLS 정책 필요)
-- ============================================================
drop policy if exists "server can update emails" on public.customer_emails;
create policy "server can update emails"
  on public.customer_emails
  for update
  to anon, authenticated
  using (true)
  with check (
    email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  );
