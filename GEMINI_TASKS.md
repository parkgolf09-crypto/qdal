# Gemini Task List — SajuJP Dealstore / Affiliate

> 이 문서를 Gemini에게 전달하면 Cudal/sajujp/sajujp-site 작업을 이어갈 수 있습니다.
> GitHub: https://github.com/parkgolf09-crypto/qdal
> 로컬 앱: sajujp-site/ (Next.js App Router)
> 백업: Cudal/sajujp/sajujp-site/

---

## 0. 시작 명령 (Gemini가 먼저 실행)

```bash
cd sajujp-site
git pull qdal main
npm install
npm run dev
# http://127.0.0.1:3000/dealstore 접속 확인
npx tsc --noEmit
npm run build
```

---

## 1. 현재 완료 상태

- `/dealstore` 허브 + `/dealstore/[slug]` 니치 페이지
- dealstore-data.json: 35개 딜 (JP 12, KR 13, GLOBAL 10)
- 어필리에이트 적용: Trip.com, Klook, Booking, Agoda, eBay, Amazon JP/US, Viator, GYG, Coupang, MyRealTrip, Rakuten, AutoReserve, Creatrip, SafetyWing
- 사용방법(usage_steps + usage_images) 68장 연결
- 국가별 탭, 현지화 라벨, FAQ
- 券 씰 아이콘 제거
- 메타태그: OG, Twitter card
- AFFILIATE_GUIDE.md, RUNBOOK.md 작성

---

## 2. 미완료 작업 (TODO)

### A. 어필리에이트 ID 취득 필요
- **Bic Camera (JP)** — Rakuten Affiliate 가입: https://affiliate.rakuten.co.jp/group/biccamera
- **Airalo (GLOBAL)** — Impact 가입: https://app.impact.com

ID 취득 후 dealstore-data.json에 deal 객체 추가 + usage_steps/usage_images 추가.

### B. platformLogo 맵 보충 (DealstoreClient.tsx)
9개 플랫폼이 Google favicon 폴백 사용 중:
MyRealTrip, Rakuten Travel, AutoReserve, Bic Camera, Viator, Coupang, SafetyWing, Airalo, Creatrip

**명령:**
```
DealstoreClient.tsx의 platformLogo() 함수에 Wikimedia/SimpleIcons 공식 로고 URL 추가.
모든 URL은 HTTP 200 확인 후 추가.
```

### C. 이미지-단계 매핑 보충
- eBay: 2장 (4단계 대비 부족)
- Booking.com: 3장
- Klook: 3장

**명령:**
```
각 플랫폼의 사용 단계에 맞는 스크린샷을 추가 촬영/생성하여 public/usage/에 webp로 저장.
dealstore-data.json의 usage_images 배열에 경로 추가.
```

### D. 메타태그 보충 (page.tsx, [slug]/page.tsx)
- [ ] `og:image` — 국가별 대표 이미지
- [ ] `og:locale` — JP: ja_JP, KR: ko_KR, GLOBAL: en_US
- [ ] `twitter:image`
- [ ] hreflang 태그 (JP/KR/GLOBAL URL 연결)
- [ ] JSON-LD 구조화 데이터 (Offer/Deal 스키마)
- [ ] canonical URL

### E. sitemap.ts
dealstore 페이지 포함 확인.

---

## 3. 국가별/언어별 유입 라우팅 (Geo-based Language Routing)

### 목표
접속 지역에 따라 자동으로 언어/국가 탭을 표시:
- 일본 IP → JP 탭 + 일본어
- 한국 IP → KR 탭 + 한국어
- 그 외 → GLOBAL 탭 + 영어

### 구현 방법 (Next.js Middleware)

**파일: `src/middleware.ts` (신규 생성)**

```typescript
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

const COUNTRY_TO_LOCALE: Record<string, string> = {
  JP: 'jp',
  KR: 'kr',
}

export function middleware(request: NextRequest) {
  // Vercel/Cloudflare에서 제공하는 국가 헤더
  const country = request.headers.get('x-vercel-ip-country')
    || request.headers.get('cf-ipcountry')
    || ''

  const locale = COUNTRY_TO_LOCALE[country.toUpperCase()] || 'global'

  // 쿠키에 저장 (사용자가 수동 변경 가능)
  const response = NextResponse.next()
  if (!request.cookies.get('dealstore-country')) {
    response.cookies.set('dealstore-country', locale.toUpperCase(), {
      maxAge: 60 * 60 * 24 * 30, // 30일
      path: '/',
    })
  }
  return response
}

export const config = {
  matcher: ['/dealstore/:path*'],
}
```

**DealstoreClient.tsx 수정:**
- 쿠키 `dealstore-country`를 읽어 초기 탭 설정
- 사용자가 수동으로 탭 변경 시 쿠키 업데이트

### 대안: Accept-Language 헤더 기반
```typescript
const acceptLang = request.headers.get('accept-language') || ''
// ja → JP, ko → KR, else → GLOBAL
```

### SEO 고려사항
- hreflang 태그로 검색엔진에 언어별 URL 알림
- `/dealstore?country=JP` 또는 `/dealstore/jp` 형태의 URL 구조
- 서버 사이드 렌더링 시 초기 HTML에 올바른 언어 포함

---

## 4. 명령어 프롬프트 (Gemini에게 시킬 작업)

### 프롬프트 1: platformLogo 맵 보충
```
DealstoreClient.tsx의 platformLogo() 함수를 찾아서,
MyRealTrip, Rakuten Travel, AutoReserve, Viator, Coupang, SafetyWing, Creatrip 플랫폼에
Wikimedia Commons 또는 SimpleIcons의 공식 로고 URL을 추가해줘.
모든 URL은 curl -sI로 HTTP 200 확인 후 추가.
Bic Camera, Airalo는 ID 없으므로 건너뛰기.
```

### 프롬프트 2: 메타태그 보충
```
src/app/dealstore/page.tsx와 src/app/dealstore/[slug]/page.tsx에
og:image, og:locale, twitter:image, hreflang 태그를 추가해줘.
국가별: JP=ja_JP, KR=ko_KR, GLOBAL=en_US.
og:image는 /public/usage/의 대표 이미지 사용.
```

### 프롬프트 3: Geo 라우팅
```
src/middleware.ts를 생성하여 /dealstore 경로에서
x-vercel-ip-country 또는 cf-ipcountry 헤더를 읽어
JP→일본어, KR→한국어, 그 외→영어로 초기 탭을 설정하는 쿠키를 심어줘.
DealstoreClient.tsx에서 쿠키를 읽어 초기 탭으로 사용.
```

### 프롬프트 4: sitemap 업데이트
```
src/app/sitemap.ts에 /dealstore와 /dealstore/[slug] (각 slug별) URL을 추가해줘.
```

### 프롬프트 5: 새 어필리에이트 플랫폼 추가 (Bic Camera 예시)
```
Bic Camera affiliate ID를 취득했어. dealstore-data.json의 JP deals에
jp-biccamera-coupon 딜을 다시 추가해줘.
affiliate_url에 ID 포함, usage_steps(일본어), usage_images 포함.
platformLogo 맵에도 Bic Camera 로고 추가.
그리고 Creatrip처럼 가이드 이미지가 필요하면 gen_guides.py에 추가.
```

### 프롬프트 6: 빌드 & 동기화
```
npx tsc --noEmit && npm run build
cp affiliate-data/dealstore-data.json Cudal/sajujp/sajujp-site/affiliate-data/dealstore-data.json
git add -A && git commit -m "..." && git push qdal main
```

### F. UI/UX 개선 (DealstoreClient.tsx)
- [ ] "User Rating: Be the first one!" 가짜 리뷰 텍스트 삭제 또는 실제 리뷰 시스템 연동
- [ ] 니치 인덱스(플랫폼 카드)를 활성 국가에 맞는 플랫폼만 표시하도록 필터링
- [ ] 검색 박스 추가 (플랫폼/제목 검색)
- [ ] 정렬 옵션 추가 (할인율/유효기간/플랫폼)
- [ ] 만료 딜을 하단으로 자동 이동 또는 접기
- [ ] 각 딜에 "링크 복사" 공유 버튼 추가
- [ ] platformLogo 맵에 9개 플랫폼 로고 추가 (B 항목 참조)

---

## 5. Cudal 동기화 주의사항

Cudal은 sajujp-site의 백업 복사본입니다.
- dealstore-data.json 변경 시 반드시 Cudal에도 복사
- AFFILIATE_GUIDE.md, RUNBOOK.md 변경 시도 복사
- node_modules, .next는 복사하지 않음 (Cudal에 없음)
- public/media (484MB)는 Cudal에 있음 — 건드리지 말 것

---

## 6. 파일 구조 (최종)

```
sajujp-site/
├── affiliate-data/dealstore-data.json
├── public/usage/*.webp (68)
├── src/app/dealstore/page.tsx
├── src/app/dealstore/[slug]/page.tsx
├── src/components/DealstoreClient.tsx
├── src/components/NicheDealClient.tsx
├── src/middleware.ts (신규 — Geo 라우팅)
├── AFFILIATE_GUIDE.md
├── RUNBOOK.md
├── GEMINI_TASKS.md (이 문서)
└── (src/app/sitemap.ts 업데이트 필요)
```

---

## 7. 검증 체크리스트 (Gemini 작업 후)

- [ ] `npx tsc --noEmit` 통과
- [ ] `npm run build` 통과 (53+ static pages)
- [ ] `/dealstore` 200 응답
- [ ] `/dealstore/myrealtrip` 200 응답
- [ ] 이미지 404 없음
- [ ] affiliate_url에 ID 포함 확인
- [ ] Cudal 동기화 완료
- [ ] git push 완료
