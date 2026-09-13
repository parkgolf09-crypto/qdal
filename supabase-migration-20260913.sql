-- ============================================================
-- sajujp — 2026-09-13 마이그레이션: orders 테이블 확장
-- (E2E 추적 필드: tier·결제/리포트 상태·엔진 버전·토큰·비용·PDF·이메일)
-- Supabase Dashboard → SQL Editor에서 이 파일 전체를 1회 실행하세요.
-- 기존 supabase.sql과 함께 실행해도 안전 (if not exists / add column if not exists)
-- ============================================================

-- 1) 신규 컬럼 추가 (기존 행은 NULL/기본값 유지 — 과거 주문 재현 불가 필드는 비워둠)
alter table public.orders add column if not exists tier              text;
alter table public.orders add column if not exists payment_provider  text;
alter table public.orders add column if not exists payment_status    text default 'pending';
alter table public.orders add column if not exists report_status     text default 'pending';   -- pending|generating|completed|failed
alter table public.orders add column if not exists prompt_version    text;
alter table public.orders add column if not exists ziwei_engine_version text;
alter table public.orders add column if not exists input_tokens      integer;
alter table public.orders add column if not exists output_tokens     integer;
alter table public.orders add column if not exists estimated_ai_cost numeric(10, 4);
alter table public.orders add column if not exists pdf_pages         integer;
alter table public.orders add column if not exists pdf_bytes         integer;
alter table public.orders add column if not exists email_status      text;                      -- sent|failed|skipped
alter table public.orders add column if not exists error_message     text;

-- 2) anon/authenticated 권한 갱신 (기존 grant 유지 확인)
grant insert, select, update on public.orders to anon, authenticated;

-- 3) 리포트 실패 추적용 인덱스 (운영 모니터링: select ... where report_status='failed')
create index if not exists orders_report_status_idx on public.orders (report_status);
create index if not exists orders_created_at_idx    on public.orders (created_at desc);
