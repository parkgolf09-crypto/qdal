# 🔑 API 키 입력 가이드 (초보자용 — 순서대로 따라 하면 됩니다)

모든 키는 **한 곳에만** 넣습니다:

```
C:\Users\k4156\Downloads\sajujp\sajujp-site\.env.local
```

메모장으로 이 파일을 열어서, 아래 설명대로 `=` 오른쪽에 값을 붙여넣고 저장하면 끝입니다.
저장 후 개발 서버를 재시작하면(`Ctrl+C` → `npm run dev`) 바로 적용됩니다.

---

## 1️⃣ OpenAI (GPT 해석) — 필수 ⭐

**지금 상태**: 키가 비어 있어 해석 생성이 안 됩니다. (429 = 크레딧 부족이었음)

1. https://platform.openai.com/login 로그인
2. 왼쪽 메뉴 **API keys** → **+ Create new secret key** → 이름 아무거나 → Create
3. `sk-...`로 시작하는 키를 복사
4. `.env.local`에서:
   ```
   OPENAI_API_KEY=sk-여기에붙여넣기
   ```
5. ⚠️ 크레딧 필요: https://platform.openai.com/settings/organization/billing 에서
   결제수단 등록 후 **최소 $10 크레딧 충전** (해석 1건 ≈ $0.02~0.1)

> 이미 Windows 시스템 환경변수에 `OPENAI_API_KEY`가 있지만 그 계정은 크레딧이 소진(429)됐습니다.
> `.env.local`에 넣은 키가 항상 우선 적용되니 여기에만 넣으면 됩니다.

---

## 2️⃣ Supabase (고객 이메일 저장) — URL·공개키는 이미 입력 완료 ✅

**이미 제공해주신 값이 적용되어 있습니다:**
```
NEXT_PUBLIC_SUPABASE_URL=https://bzbljpplesckqdajbhzt.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

**남은 작업 — 운영 스키마와 발행 중복 방지 컬럼 만들기:**

1. https://supabase.com/dashboard → 프로젝트 선택
2. 왼쪽 메뉴 **SQL Editor** → **New query**
3. 다음 SQL 파일을 순서대로 실행합니다: `supabase.sql` → `supabase-migration-payment-orders.sql` → `supabase-migration-report-pipeline.sql`
4. `payment_orders.issued_at`, `orders.report_status`, `orders.email_status`가 존재하는지 확인하고 테스트 주문 1건을 실행합니다. 결제 상태·이메일 저장·리포트 발행 상태까지 확인해야 운영 준비가 완료됩니다.

> 참고: 운영 리포트 발행은 `SUPABASE_SERVICE_ROLE_KEY`를 사용해야 합니다.
> `public.payment_orders`와 `public.orders`는 서버 전용으로 RLS를 잠그므로
> publishable/anon 키만으로는 결제 상태와 발행 claim을 처리할 수 없습니다.

---

## 3️⃣ 이메일 발송 (Resend 권장 — 복사 1번이면 끝)

**A안. Resend (강력 추천 — 서버리스/Vercel에서 안정, SMTP 차단 문제 없음)**

1. https://resend.com 가입 — **반드시 `unmeisaju@gmail.com`으로 가입** (무료: 월 3,000통 + 하루 100통)
   > Resend는 도메인 인증 전 테스트 모드라서 **계정 주소로만** 발송됩니다.
   > 사이트 공식 문의 주소와 같은 `unmeisaju@gmail.com`으로 가입해야 고객 메일·운영자 알림을 실제로 받아볼 수 있습니다.
2. 왼쪽 **API Keys** → **Create API Key** → `re_...` 복사
3. `.env.local`:
   ```
   RESEND_API_KEY=re_여기에붙여넣기
   ```
4. (선택) 도메인 인증 후 `MAIL_FROM=report@내도메인.com`으로 변경 — 인증 전에는 기본 발신주소로 발송됨
5. 운영자 알림 받을 주소 지정 (사이트 공식 주소와 동일하게):
   ```
   ADMIN_NOTIFY_EMAIL=unmeisaju@gmail.com
   ```
   미설정 시에도 기본값이 `unmeisaju@gmail.com`이라 같은 주소로 갑니다.
   도메인 인증 전에는 콤마로 인증된 계정 주소를 함께 넣어 알림 유실을 막습니다:
   ```
   ADMIN_NOTIFY_EMAIL=unmeisaju@gmail.com,kfaraim99@gmail.com
   ```
   설정 후 `npm run mail:check` 를 실행하면 주소별 도달 여부를 바로 확인할 수 있습니다.

**B안. Gmail SMTP (Resend를 안 쓸 경우)**

1. Google 계정 → https://myaccount.google.com/security
2. **2단계 인증** 켜기 (이미 켜져 있으면 생략)
3. https://myaccount.google.com/apppasswords 접속 → 앱 이름 `sajujp` → **만들기**
4. 생성된 16자리 비밀번호 복사
5. `.env.local`:
   ```
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_USER=unmeisaju@gmail.com
   SMTP_PASS=16자리앱비밀번호
   SMTP_SECURE=false
   ```

> ⚠️ Vercel 배포 시 SMTP(포트 587)는 서버리스 함수에서 실패할 수 있습니다 → 그때는 반드시 Resend를 쓰세요.

---

## 4️⃣ Toss Payments — 사용하지 않음

**2026-11-30 결론: Toss는 이 사이트에 연결하지 않는다.**
Toss의 입점 제한 업종에 “사주, 운세”가 명시되어 있어, 이 업종으로는 계약·승인이 불가능하다.
키를 넣어 우회하면 승인 취소·정산 보류·계정 정지 위험이 있으므로 `TOSS_*` 환경변수를 설정하지 않는다.
결제 UI에서도 Toss 버튼을 제거했다. 자세한 내용은 `PG-JAPAN-OPTIONS.md`를 따른다.

## 5️⃣ KOMOJU (컨비니·은행송금·Pay-easy·Paidy) — 일본 고객용

1. https://app.komoju.com/sign_up 가입 (이미 하셨다고 하심)
2. 로그인 → **Settings → API keys** → **Secret key** 복사 (`sk_...`)
3. `.env.local`:
   ```
   KOMOJU_SECRET_KEY=sk_여기에붙여넣기
   KOMOJU_PAYMENT_TYPES=konbini,bank_transfer,pay_easy,paidy
   ```
   **한국 사업자는 카드·PayPay를 신청할 수 없다.** 컨비니·은행송금·Pay-easy·Paidy만 활성화한다.
4. **Webhook 설정**: Settings → Webhooks → Add webhook
   - URL: `https://내도메인/api/webhook/komoju` (배포 후)
   - 이벤트: `payment.captured` 체크
   - 표시되는 secret을 복사 → `KOMOJU_WEBHOOK_SECRET=여기`
5. **정산(한국 통장)**: Settings → Payouts → 은행 계좌 등록 (한국 은행 가능 — KOMOJU가 일본 내 MoR로 정산 → 국제송금)

---

## 5️⃣ Paddle (해외 카드 결제)

Paddle은 심사(사이트 검증)가 필요합니다. **심사용 페이지는 이미 만들어져 있습니다:**
`/pricing` `/terms` `/privacy` `/refunds` `/tokushoho` (랜딩 푸터에 링크 완료)

1. https://vendors.paddle.com 로그인
2. **사이트 검증**: Paddle → Website approval 페이지에
   - Web domain: `내도메인.com`
   - Pricing page: `https://내도메인.com/pricing`
   - Terms: `https://내도메인.com/terms`
   - Privacy: `https://내도메인.com/privacy`
   - Refunds: `https://내도메인.com/refunds`
   를 입력하고 제출 (배포 후 진행 — 로컬호스트는 심사 불가)
3. 승인되면:
   - **Client-side token**: Developer tools → Authentication → 복사 → `NEXT_PUBLIC_PADDLE_CLIENT_TOKEN=`
   - **API key**: Developer tools → Authentication → API keys → `PADDLE_API_KEY=`
   - **Webhook secret**: Developer tools → Notifications → 새 webhook (`https://내도메인/api/webhook/paddle`, 이벤트 `transaction.completed`) → `PADDLE_WEBHOOK_SECRET=`
   - **가격 ID**: Catalog → Products → 각 상품 생성 시 `pri_...` ID → `PADDLE_PRICE_light` 등 8개 슬롯에 붙여넣기
4. `NEXT_PUBLIC_PADDLE_ENV=` 실서비스는 `production`, 테스트는 `sandbox`

---

## 6️⃣ 배포 (Vercel 권장) — 마지막 단계

1. GitHub 저장소: https://github.com/kimfaraim-crypto/sajujp (이미 푸시됨)
2. https://vercel.com → GitHub 로그인 → **Add New Project** → `sajujp` 선택
3. Framework: **Next.js** 자동 인식 → Deploy
4. 배포 후 Vercel 대시보드 → Settings → Environment Variables에서
   **위의 모든 키를 동일하게 등록** (로컬 `.env.local`은 배포에 안 올라감)
5. 도메인 연결: Vercel → Settings → Domains → `saju.내도메인.com` 추가 →
   Cloudflare DNS에 CNAME 레코드 (`cname.vercel-dns.com`) 추가
6. 이 도메인으로 Paddle 심사 신청

---

## ⚠️ 보안 주의

- `.env.local`은 절대 GitHub에 올라가지 않습니다 (`.gitignore` 처리 완료)
- service_role 키, 시크릿 키는 **서버 전용** — 브라우저 코드에 넣지 마세요
- 키가 노출됐다고 생각되면 즉시 각 대시보드에서 재발급(revoke)하세요
