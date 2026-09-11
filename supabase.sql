-- ============================================================
-- sajujp — Supabase 초기 설정
-- Supabase Dashboard → SQL Editor에서 이 파일 전체를 1회 실행하세요.
-- ============================================================

-- 1) 고객 이메일 테이블 (이메일만 저장)
create table if not exists public.customer_emails (
  id         uuid primary key default gen_random_uuid(),
  email      text not null unique,
  source     text not null default 'checkout',   -- 수집 경로 (komoju:xxx / report:standard / subscribe 등)
  created_at timestamptz not null default now()
);

-- 2) ROW LEVEL SECURITY 활성화
alter table public.customer_emails enable row level security;

-- 정책 없음 = 일반 키(anon key)는 읽기/쓰기 모두 불가
-- 서버는 SERVICE_ROLE 키로 접근하므로 RLS를 우회해 insert 가능
-- → 이메일은 오직 서버(API route)를 통해서만 저장됨 (보안)

-- 3) (선택) 관리자 확인용 뷰 — Service Role로만 접근 가능
create or replace view public.customer_emails_count as
  select count(*) as total, min(created_at) as first_signup, max(created_at) as last_signup
  from public.customer_emails;

-- 4) (선택) 인덱스 — 이메일 조회 최적화
create index if not exists idx_customer_emails_email on public.customer_emails(email);
create index if not exists idx_customer_emails_created on public.customer_emails(created_at desc);

-- 확인: select * from public.customer_emails_count;
