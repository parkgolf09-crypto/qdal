# sajujp 배포 아키텍처 — 무엇을 어디에 두어야 하나

## 결론 (요약)

| 구성요소 | 배포처 | 이유 |
|---------|--------|------|
| **Next.js 사이트 (랜딩+상품+결제+API)** | **Vercel** | 이 사이트는 서버 기능(API routes, GPT 호출, PDF 생성, 웹훅)이 핵심. Vercel은 Next.js를 만든 회사로 `next build`가 무설정으로 동작. 프리 티어로 시작 가능 |
| **고객 이메일 저장** | **Supabase** (무료) | 요청하신 대로 이메일만 자동 저장. Postgres + REST API가 기본 제공 |
| **리포트 PDF 생성/발송** | Vercel API (사이트 내) | 서버리스 함수로 실행 — 별도 서버 불필요 |
| **코드 저장** | **GitHub** (이미 완료) | Vercel이 GitHub과 연동되어 push만 하면 자동 배포 |
| **케미클라우드 (Kemy)** | **워드프레스만** 유지 | 사주 사이트와 무관. WordPress에 사주 사이트를 억지로 얹으면 느리고 오류 많음 |
| **Cloudflare** | DNS/CDN만 | 도메인 DNS를 Cloudflare에 두고, 사주 서브도메인(예: `uranai.내도메인.com`)을 Vercel로 CNAME |

**한 줄 결론: 워드프레스(케미클라우드)는 그대로 두고, 사주 사이트는 Vercel + Supabase로 분리.**
같은 서버에 섞는 것이 오히려 오류와 속도 문제의 원인입니다.

---

## 왜 Vercel인가 (vs 케미클라우드 vs Cloudflare Pages)

| 항목 | Vercel | 케미클라우드 호스팅 | Cloudflare Pages |
|------|--------|------------------|------------------|
| Next.js API routes | ✅ 완벽 지원 | ❌ Node 서버 필요 (직접 세팅) | ⚠️ 일부 제한 (실행시간) |
| GPT 3분 스트리밍/PDF 생성 | ✅ (maxDuration 설정) | ⚠️ 직접 관리 | ⚠️ CPU 시간 제한 |
| 배포 | GitHub push → 자동 | 수동 FTP/SSH | 자동 |
| 비용 | Free ~ $20/월 | 기존 요금제 | Free |
| Paddle/KOMOJU 웹훅 (HTTPS 필수) | ✅ 자동 HTTPS | ⚠️ 직접 인증서 관리 | ✅ |
| WordPress와 공존 | ✅ 서브도메인으로 분리 | — | ✅ |

케미클라우드에 Node를 직접 올릴 수도 있지만, PM2/인증서/방화벽/재시작 스크립트를 모두 직접 관리해야 하고
WordPress(PHP)와 리소스를 나눠 쓰게 되어 느려집니다. **분리가 정답.**

---

## 최종 구조

```
[일본 고객 스마트폰]
        │
        ▼
  uranai.내도메인.com  ← Cloudflare DNS (CNAME → Vercel)
        │
        ▼
┌─────────────────────────────┐
│  Vercel: sajujp-site        │
│  ├─ /                랜딩    │
│  ├─ /product/[id]   상품     │
│  ├─ /api/saju       사주계산  │
│  ├─ /api/report-pdf GPT+PDF  │──→  OpenAI API
│  ├─ /api/checkout    결제    │──→  Paddle / KOMOJU
│  └─ /api/webhook/*   웹훅    │←── Paddle / KOMOJU
└──────────────┬──────────────┘
               │ (이메일만 저장)
               ▼
┌─────────────────────────────┐
│  Supabase (무료)             │
│  customer_emails 테이블      │
└─────────────────────────────┘
```

흐름:
1. 고객이 카드 클릭 → 상품 페이지 → 생년월일 입력 → `/api/saju` 계산
2. 결제 (KOMOJU 컨비니·은행송금·Pay-easy·Paidy. PayPal은 설정 시 보조)
3. 결제 완료 페이지 → 이름/이메일 입력 → `/api/report-pdf`
4. 서버: 사주 JSON → 상품별 챕터 프롬프트 → GPT 해석 → 템플릿 PDF → 이메일 발송
5. 동시에 이메일만 Supabase에 자동 저장

---

## 배포 단계 (30분)

### 1) Supabase 세팅 (10분)
1. https://supabase.com → Sign up → New project (리전: Singapore 권장 — 한국/일본 중간)
2. SQL Editor → `supabase.sql` 내용 붙여넣고 Run
3. Project Settings → API → 복사:
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - `service_role key` → `SUPABASE_SERVICE_ROLE_KEY`

### 2) Vercel 배포 (10분)
1. https://vercel.com → GitHub로 로그인 → `sajujp` 저장소 Import
2. Framework Preset: **Next.js** 자동 인식 → 그대로 Deploy
3. Settings → Environment Variables → `.env.example`의 모든 키 입력
4. 배포 완료 → `https://sajujp.vercel.app` 확인

### 3) 도메인 연결 (5분)
1. Vercel 프로젝트 → Settings → Domains → `uranai.내도메인.com` 추가
2. Cloudflare DNS → CNAME 레코드: `uranai` → `cname.vercel-dns.com`
   (⚠️ Cloudflare 프록시를 **DNS only(회색 구름)** 로 설정 — Vercel 자체 SSL과 충돌 방지)

### 4) 결제 웹훅 등록 (5분)
- Paddle: Developer Tools → Notifications → URL `https://uranai.내도메인.com/api/webhook/paddle` → `transaction.completed` 체크 → Secret을 환경변수에
- KOMOJU: Settings → Webhooks → URL `https://uranai.내도메인.com/api/webhook/komoju` → `payment.captured` 체크 → Secret을 환경변수에

### 5) Gmail 앱 비밀번호 (SMTP)
1. Google 계정 → 보안 → 2단계 인증 사용 설정
2. https://myaccount.google.com/apppasswords → 앱 비밀번호 생성
3. `SMTP_PASS`에 16자리 비밀번호 입력

---

## 속도/모바일 최적화 (이미 적용됨)

- 랜딩 카드 영상: `preload="none"` + 뷰포트 진입 시만 재생 (IntersectionObserver) — 초기 로딩 시 영상 0개 다운로드
- 히어로 슬라이드: 첫 화면만 `preload="metadata"` + 포스터 이미지
- 비디오 스트리밍: HTTP 206 Partial Content (Next.js static 서빙 기본)
- 결과/결제 페이지: 서버리스 렌더 + 코드 스플리팅 (페이지별 ~100KB JS)
- PDF: 폰트 서브셋 (12KB) — 리포트 1건 약 200~500KB로 이메일 첨부 적합

## 필요한 것 (사용자께서 준비하실 것)

| # | 항목 | 발급처 | 소요 |
|---|------|--------|------|
| 1 | **OpenAI API 키** (크레딧 충전) | platform.openai.com/api-keys | 5분 |
| 2 | Supabase URL + service_role key | supabase.com | 10분 |
| 3 | Paddle 계정 + API key + 가격 ID 8개 | vendor.paddle.com (사업자등록증 필요) | 하루~수일 (심사) |
| 4 | KOMOJU 계정 + Secret key | app.komoju.com (사업자등록증 필요) | 하루~수일 (심사) |
| 5 | Gmail 앱 비밀번호 | myaccount.google.com/apppasswords | 5분 |
| 6 | Vercel 계정 | vercel.com (GitHub 로그인) | 2분 |

1·2·5·6만 있으면 **지금 당장 전체 흐름(계산→GPT→PDF→이메일→이메일저장)이 데모결제로 작동**합니다.
3·4는 심사 기간이므로 병행 신청하고, 승인 전까지는 데모 결제로 운영 테스트를 하면 됩니다.
