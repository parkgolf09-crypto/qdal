-- ============================================================
-- sajujp — 2026-09-14: 리포트 발행 1회 보장(claim) 마이그레이션
-- 목적: 결제된 주문(payment_orders)마다 PDF·이메일 발행을 정확히 1회로 제한.
--       claimIssuance()가 "status=paid AND issued_at IS NULL" 조건부 PATCH로
--       발행권을 선점 — 동시 요청·웹훅 중복에도 이중 발행이 없다.
--
-- Supabase Dashboard → SQL Editor에서 전체 실행 (기존 데이터 훼손 없음)
--
-- 보안 설계: payment_orders와 동일 — RLS 활성화 + 익명 정책 없음.
-- ============================================================

alter table public.payment_orders
  add column if not exists issued_at timestamptz;

-- 발행 권한 선점은 서버(service_role)만 수행 — 별도 grant 불필요(service_role 소유).
create index if not exists idx_payment_orders_issued
  on public.payment_orders (issued_at);
