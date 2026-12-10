# SajuJP Dealstore — Affiliate Integration Guide

> 이 문서는 Gemini 또는 다른 에이전트가 GitHub에서 이 레포를 읽고
> 국가별(KR/JP/GLOBAL) 어필리에이트를 적용·개선할 수 있도록 작성되었습니다.

## 1. 프로젝트 개요

- **경로**: `sajujp-site/`
- **프레임워크**: Next.js (App Router)
- **딜스토어 라우트**:
  - `/dealstore` — 허브 페이지 (`src/app/dealstore/page.tsx`)
  - `/dealstore/[slug]` — 니치 페이지 (`src/app/dealstore/[slug]/page.tsx`)
- **데이터 파일**: `affiliate-data/dealstore-data.json`
- **컴포넌트**:
  - `src/components/DealstoreClient.tsx` — 허브 카드 렌더링
  - `src/components/NicheDealClient.tsx` — 니치 페이지 렌더링 (사용방법 포함)
- **스타일**: `src/app/globals.css`
- **이미지**: `public/usage/*.webp` (68장)

## 2. 데이터 구조 (dealstore-data.json)

```json
{
  "meta": { "countries": ["JP", "KR", "GLOBAL"], "note": "승인된 어필리에이트 링크만 포함..." },
  "stores": {
    "JP":  { "title": "...", "subtitle": "...", "categories": [...], "deals": [ ... ] },
    "KR":  { ... },
    "GLOBAL": { ... }
  }
}
```

각 deal 객체 필드:
- `id` — 고유 ID (예: `kr-creatrip`)
- `type` — `coupon` 또는 `deal`
- `platform` — 플랫폼명
- `title`, `description` — 국가 언어로 작성
- `code` — 쿠폰 코드 (없으면 null)
- `min_purchase`, `discount`, `valid_until`
- `affiliate_url` — **어필리에이트 트래킹 링크 (ID 포함 필수)**
- `button_label` — 버튼 텍스트 (국가 언어)
- `country` — JP / KR / GLOBAL
- `rank` — 표시 순서
- `usage_steps` — 사용방법 단계 배열 (국가 언어)
- `usage_images` — `/usage/*.webp` 이미지 경로 배열

## 3. 현재 어필리에이트 ID 현황

### 적용 완료 (ID 있음)

| 플랫폼 | 국가 | affiliate_url | ID |
|---|---|---|---|
| Trip.com | JP/KR/GLOBAL | `https://jp.trip.com/...?Allianceid=8551376&SID=317856498` | Allianceid=8551376, SID=317856498 |
| Klook | JP/KR/GLOBAL | `https://www.klook.com/...?aid=119996` | aid=119996 |
| Booking.com | JP/KR/GLOBAL | `https://www.booking.com/...?aid=7864295` | aid=7864295 |
| Agoda | JP/KR/GLOBAL | `https://www.agoda.com/?cid=7538034` | cid=7538034 |
| eBay | JP/KR/GLOBAL | `https://www.ebay.com/?campid=5339267888` | campid=5339267888 |
| Amazon Japan | JP | `https://www.amazon.co.jp/dp/...?tag=mobfas09-22` | tag=mobfas09-22 |
| Amazon US | GLOBAL | `https://www.amazon.com/?tag=mobfas11-20` | tag=mobfas11-20 |
| Viator | JP/KR/GLOBAL | `https://www.viator.com/?pid=P00305607` | pid=P00305607 |
| GetYourGuide | JP/KR/GLOBAL | `https://gyg.me/YUiEuOLJ` | partner_id=ZQH2FRP |
| Coupang | KR | `https://www.coupang.com/...?partner_id=AF5238959` | partner_id=AF5238959 |
| MyRealTrip | KR | `https://myrealt.rip/...` | mylink_id (단축 링크) |
| Rakuten Travel | JP | `https://hb.afl.rakuten.co.jp/...` | Rakuten Affiliate |
| AutoReserve | JP | `https://autoreserve.com/ko/restaurants/?medium_slug=ZFNrrngHxs87` | medium_slug=ZFNrrngHxs87 |
| Creatrip | KR | `https://creatrip.com/en?utm_source=AFF-cvqr3iq&aff_id=AFF-cvqr3iq` | AFF-cvqr3iq |
| SafetyWing | GLOBAL | `https://safetywing.com/nomad-insurance?referenceID=26654574&...` | referenceID=26654574 |

### 미적용 (ID 없음 — 딜 제거됨)

- **Bic Camera** (JP) — Rakuten Affiliate 가입 필요: https://affiliate.rakuten.co.jp/group/biccamera
- **Airalo** (GLOBAL) — Impact 가입 필요: https://app.impact.com

> 규칙: "ID 없으면 링크 추가 금지". ID 취득 후 dealstore-data.json에 추가하고 빌드.

## 4. 국가별 메타태그 적용

### 현재 적용된 메타태그

파일: `src/app/dealstore/page.tsx` 및 `src/app/dealstore/[slug]/page.tsx`

- `<title>`: 국가별 제목 (JP: 日本向けクーポン..., KR: 한국인 대상 쿠폰..., GLOBAL: Global Coupon...)
- `<meta name="description">`: 국가별 설명
- `og:title`, `og:description`, `og:type`, `og:url`
- `twitter:card`, `twitter:title`, `twitter:description`

### 개선 필요 (TODO)

- [ ] `og:image` — 국가별 대표 이미지 추가 (현재 없음)
- [ ] `og:locale` — JP: ja_JP, KR: ko_KR, GLOBAL: en_US
- [ ] `twitter:image` — og:image와 동일
- [ ] hreflang 태그 — 국가별 URL 연결 (JP/KR/GLOBAL)
- [ ] JSON-LD 구조화 데이터 — Offer/Deal 스키마
- [ ] canonical URL — `/dealstore` vs `/dealstore/[slug]`

## 5. 국가별 UI 라벨

`DealstoreClient.tsx`와 `NicheDealClient.tsx`에서 `country` prop에 따라 라벨/제목을 현지화합니다.

- JP: 일본어 (クーポン, 割引, 使い方, など)
- KR: 한국어 (쿠폰, 할인, 사용방법, 등)
- GLOBAL: 영어 (Coupon, Discount, How to use, etc.)

FAQ, 니치 인덱스 제목도 국가별로 현지화되어 있습니다.

## 6. 개선 필요 사항 (TODO 리스트)

### A. 플랫폼 로고 (platformLogo 맵)

`DealstoreClient.tsx`의 `platformLogo()` 함수에 9개 플랫폼이 누락되어 Google favicon 폴백 사용 중:
- MyRealTrip, Rakuten Travel, AutoReserve, Bic Camera, Viator, Coupang, SafetyWing, Airalo, Creatrip

**개선**: Wikimedia Commons / SimpleIcons에서 공식 로고 URL을 찾아 `platformLogo` 맵에 추가.

### B. 이미지-단계 매핑 보충

- eBay: 2장 (단계 4개 대비 부족)
- Booking.com: 3장
- Klook: 3장

**개선**: 각 단계에 맞는 스크린샷 추가 촬영/생성.

### C. SEO/UX 개선

- [ ] sitemap.ts에 dealstore 페이지 포함 (현재 일부만)
- [ ] robots.txt 확인
- [ ] 페이지 로딩 속도 최적화 (이미지 lazy loading)
- [ ] 모바일 반응형 확인

### D. 어필리에이트 모니터링

- `scripts/cj-monitor.ts` — CJ Affiliate 모니터링 스크립트
- `scripts/cj-monitor.bat` — Windows 배치 파일

## 7. 명령어 (Commands)

### 개발 서버 실행
```bash
cd sajujp-site
npm run dev
# http://127.0.0.1:3000/dealstore
```

### 타입체크
```bash
cd sajujp-site
npx tsc --noEmit
```

### 빌드
```bash
cd sajujp-site
npm run build
```

### 이미지 검증 (JSON 참조 vs 실제 파일)
```bash
cd sajujp-site
python -c "
import json, os
d=json.load(open('affiliate-data/dealstore-data.json',encoding='utf-8'))
imgs=set()
for c in ['JP','KR','GLOBAL']:
    for deal in d['stores'][c]['deals']:
        for img in deal.get('usage_images',[]):
            imgs.add(img.lstrip('/'))
missing=[i for i in imgs if not os.path.exists('public/'+i)]
print('Total:',len(imgs),'Missing:',len(missing))
for m in missing: print('  MISSING:',m)
"
```

### 어필리에이트 URL 검증
```bash
cd sajujp-site
python -c "
import json
d=json.load(open('affiliate-data/dealstore-data.json',encoding='utf-8'))
for c in ['JP','KR','GLOBAL']:
    for deal in d['stores'][c]['deals']:
        print(c, deal['id'], deal['platform'], '->', deal['affiliate_url'])
"
```

### Cudal 동기화
```bash
cp sajujp-site/affiliate-data/dealstore-data.json Cudal/sajujp/sajujp-site/affiliate-data/dealstore-data.json
```

### 새 어필리에이트 플랫폼 추가 절차

1. 플랫폼 가입 후 affiliate ID/링크 취득
2. `dealstore-data.json`에 deal 객체 추가 (affiliate_url에 ID 포함)
3. `usage_steps` (국가 언어) + `usage_images` (스크린샷) 추가
4. `DealstoreClient.tsx`의 `platformLogo()` 맵에 로고 URL 추가 (선택)
5. `npx tsc --noEmit` → `npm run build` 확인
6. Cudal에 동기화

### 어필리에이트 링크 추가 금지 규칙

> "ID 없으면 링크 추가 금지" — affiliate ID가 없는 플랫폼은 dealstore-data.json에 추가하지 말 것.
> ID 미제공 시 해당 딜은 제거 (또는 추가하지 않음).

## 8. 파일 구조

```
sajujp-site/
├── affiliate-data/
│   ├── dealstore-data.json          # 딜/쿠폰 데이터 + 어필리에이트 URL
│   ├── cj-programs.json             # CJ Affiliate 프로그램 목록
│   ├── cj-programs.md
│   └── country-affiliate-ranking.json
├── public/usage/                    # 스크린샷 68장 (webp)
│   ├── tripcom-*.webp
│   ├── klook-*.webp
│   ├── ...
│   ├── guide-kr.webp               # 국가별 가이드 이미지
│   ├── guide-jp.webp
│   ├── guide-global.webp
│   ├── autoreverse-guide.webp
│   └── creatrip-guide.webp
├── scripts/
│   ├── gen_guides.py               # 가이드 이미지 생성
│   ├── expand-dealstore.py         # 딜 확장 스크립트
│   ├── cj-monitor.ts               # CJ 모니터링
│   └── cj-monitor.bat
├── src/
│   ├── app/dealstore/
│   │   ├── page.tsx                # 허브 페이지 + 메타태그
│   │   └── [slug]/page.tsx         # 니치 페이지 + 메타태그
│   ├── components/
│   │   ├── DealstoreClient.tsx     # 허브 카드 + platformLogo
│   │   └── NicheDealClient.tsx     # 니치 + 사용방법 렌더링
│   └── app/globals.css             # 딜스토어 + 사용방법 스타일
└── AFFILIATE_GUIDE.md              # 이 문서
```

## 9. 참고: 어필리에이트 스킬

어필리에이트 전략/우선순위/메타태그 규칙은 `skills/affiliate-marketing/SKILL.md`에 정리되어 있습니다.
국가별 어필리에이트 우선순위:
- KR: 쿠팡 → 마이리얼트립 → Trip.com → Klook → Creatrip → AutoReserve → GYG → Viator → Booking → Agoda
- JP: Amazon JP → Klook → Rakuten → Trip.com → AutoReserve → JAPANiCAN → GYG → Viator → eBay → WAmazing
- US: Amazon US → eBay → Trip.com → GYG → Klook → Viator → Booking → OpenTable → Turo → DiscoverCars → SafetyWing → Airalo
- GLOBAL: Trip.com → GYG → Viator → Booking → Travelpayouts → Skyscanner → Hostelworld → SafetyWing

---

*Last updated: 2026-12-10*
*Synced to Cudal: yes*
