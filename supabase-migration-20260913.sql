-- ============================================================
-- sajujp — 2026-09-13: 결제사(PSP) 이중화 마이그레이션
-- Paddle 거절 대비: 주문 레코드에 결제사/방법 기록 추가
-- Supabase Dashboard → SQL Editor에서 전체 실행 (기존 supabase.sql과 함께 실행해도 안전)
-- ============================================================

-- 1) orders: 결제사 정보
alter table public.orders
  add column if not exists payment_provider text default 'paddle';

-- 2) 인덱스
create index if not exists orders_payment_provider_idx on public.orders (payment_provider);

-- 3) 이메일 저장 테이블은 이미 존재 (customer_emails) — 확인용 주석
-- 기존 customer_emails 테이블과 RLS 정책은 이전 마이그레이션으로 적용 완료
