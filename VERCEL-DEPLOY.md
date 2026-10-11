# Vercel 연결 가이드 (오류 없이 배포하기)

현재 저장소에는 Vercel 연결이 **없습니다** (`vercel.json`, `.vercel/` 둘 다 없음).
GitHub 푸시만 되어 있고, Vercel 프로젝트는 아직 만들지 않은 상태입니다.
이 문서대로 하면 10~20분 안에 배포됩니다.

---

## 0) 지금 확인된 배포 차단 요인 (먼저 해결)

| # | 문제 | 증상 | 해결 |
|---|------|------|------|
| **1** | **Supabase 프로젝트 주소가 살아있지 않음** | `bzbljpplesckqdajbhzt.supabase.co` → DNS `ENOTFOUND` | 아래 §1 |
| 2 | Paddle 키가 플레이스홀더 | `PADDLE_API_KEY`가 `pdl_placeholder` | Paddle 심사 후 실제 키 입력 |
| 3 | KOMOJU 웹훅 시크릿 비어 있음 | 결제는 되지만 자동 주문 확정 웹훅 검증 불가 | 아래 §4 |

> **1번이 결제를 막고 있습니다.** 주문 저장이 실패하면 `/api/checkout/*`가
> `ORDER_STORAGE_UNAVAILABLE`을 반환하고, 고객은 결제 후 리포트를 받지 못합니다.

### §1 Supabase 다시 만들기 (10분)
1. https://supabase.com/dashboard → **New project** (리전: Singapore 권장)
2. SQL Editor에서 **순서대로** 실행:
   `supabase.sql` → `supabase-migration-payment-orders.sql` → `supabase-migration-report-pipeline.sql`
3. Project Settings → API에서 복사:
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - **secret key (`sb_secret_...`)** → `SUPABASE_SERVICE_ROLE_KEY`
     ⚠️ `sb_publishable_...`(공개키)를 넣으면 주문 저장이 실패합니다.
4. 확인: `payment_orders`, `orders`, `customer_emails` 테이블이 생성됐는지 본다.

---

## 2) Vercel 프로젝트 연결

1. https://vercel.com → GitHub로 로그인
2. **Add New → Project → `sajujp` 저장소 Import**
3. 설정은 그대로 둡니다 (Framework: Next.js 자동 감지, Root Directory: `sajujp-site`)
   - 저장소 루트가 아니라 `sajujp-site` 폴더에 앱이 있으므로
     **Root Directory를 `sajujp-site`로 반드시 지정**합니다.
4. **Deploy** 클릭 (환경변수는 배포 후 넣어도 됩니다)

이 저장소에 추가된 `vercel.json`이 리전(도쿄 `hnd1`)과 함수 실행시간을 설정합니다.

---

## 3) 환경변수 등록 (필수)

Project → **Settings → Environment Variables**에 `.env.example`의 모든 키를 등록합니다.
특히 아래 5개가 없으면 사이트가 동작하지 않습니다.

```
OPENAI_API_KEY                  # 해석 생성
NEXT_PUBLIC_SUPABASE_URL        # 주문 저장
SUPABASE_SERVICE_ROLE_KEY       # 주문 저장(서버 전용, sb_secret_...)
RESEND_API_KEY                  # 리포트 메일 발송
KOMOJU_SECRET_KEY               # 결제
```

- 등록 후 **Redeploy** 해야 반영됩니다.
- `NEXT_PUBLIC_BASE_URL`은 배포 도메인으로 (`https://내도메인.com`).

---

## 4) 도메인과 웹훅

1. Settings → **Domains** → 도메인 추가 → 표시되는 CNAME을 DNS에 등록
   (Cloudflare 프록시는 **DNS only(회색 구름)** — Vercel SSL 충돌 방지)
2. 웹훅 URL 등록
   - KOMOJU: `https://내도메인/api/webhook/komoju` (`payment.captured`) → `KOMOJU_WEBHOOK_SECRET`
   - Paddle: `https://내도메인/api/webhook/paddle` (`transaction.completed`) → `PADDLE_WEBHOOK_SECRET`

---

## 5) ⚠️ 함수 실행시간 (가장 중요한 배포 함정)

리포트 생성은 GPT를 여러 번 호출하므로 **오래 걸립니다**. 실측:

| 상품 | 생성 시간(로컬 실측) | 300초 안에 끝나나 |
|------|------------------|----------------|
| ライト(20장) | **약 280초** | 아슬아슬하게 가능 |
| スタンダード(20장·gpt-4o) | 300초 초과 위험 | ❌ |
| プレミアム(30장·2~3파트) | 600초 이상 | ❌ |

Vercel 함수 최대 실행시간(2026년 기준):

- **Hobby**: 300초 (최대)
- **Pro/Enterprise**: 기본 300초, **Fluid Compute로 최대 800초**, 베타에서 1800초

따라서:

- **Hobby 플랜** = ライト 정도만 안정적. 프리미엄/풀은 실패할 수 있습니다.
- **Pro + Fluid Compute 권장** → 무거운 라우트만 상향:
  ```ts
  // src/app/api/report-issuance/route.ts
  // src/app/api/report-pdf/route.ts
  // src/app/api/saju/report/route.ts
  export const maxDuration = 800; // Pro + Fluid Compute에서만 유효
  ```
  ⚠️ Hobby에서 `maxDuration = 800`을 쓰면 **배포가 거부됩니다**
  (Hobby는 1~300만 허용). 그래서 저장소 기본값은 안전하게 **300**으로 두었습니다.
- 결제 후 발행은 `/api/report-issuance`가 `waitUntil`로 백그라운드 실행하므로
  고객이 탭을 닫아도 발행은 계속됩니다. 다만 함수 시간 한도는 위와 동일하게 적용됩니다.

더 긴 생성이 필요하면 별도 워커(큐)로 분리하는 것이 정석입니다.

---

## 6) 배포 후 검증 체크리스트

1. `https://내도메인/` → 랜딩이 뜨고 가격이 보인다
2. `/api/pay-methods` → `{"stripe":…,"paypal":…,"komoju":true,…}`
3. 상품 카드 클릭 → 상품 페이지 → 생년월일 입력 → 결과 화면
4. 결제 1건(테스트) → `/api/order/[id]`에서 `status=paid` 확인
5. `/payment/deliver`에서 리포트 PDF 수신 + 메일 수신
6. Supabase `payment_orders.status=paid`, `issued_at` 기록 확인

> 3~6은 실제 결제·메일 발송을 발생시킵니다. 소액 테스트로 확인하세요.

---

## 7) 흔한 배포 오류와 원인

| 오류 | 원인 | 해결 |
|------|------|------|
| `Serverless Function must have a maxDuration between 1 and 300` | Hobby에서 300 초과 설정 | 300 이하로 (위 §5) |
| 빌드는 되는데 랜딩이 404 | Root Directory 미지정 | Vercel에서 `sajujp-site` 지정 |
| 결제 시 `ORDER_STORAGE_UNAVAILABLE` | Supabase 미설정/삭제됨 | §1 |
| 결제는 되는데 리포트 미발행 | 웹훅 시크릿 미설정 | §4 |
| 메일 미발송 | SMTP가 서버리스에서 차단 | Resend 사용 (`.env.example` 참고) |
