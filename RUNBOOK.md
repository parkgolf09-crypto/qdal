# Dealstore / Affiliate — Runbook

> 이 런북은 세션 간 이어가기 위한 체크리스트입니다.
> GitHub: https://github.com/parkgolf09-crypto/qdal

## 현재 상태 (2026-12-10)

### 완료
- [x] `/dealstore` 허브 + `/dealstore/[slug]` 니치 페이지 구현
- [x] dealstore-data.json — 35개 딜 (Bic Camera, Airalo 제거 후)
- [x] 국가별 탭 (JP/KR/GLOBAL), 현지화 라벨
- [x] 어필리에이트 URL 적용: Trip.com, Klook, Booking, Agoda, eBay, Amazon JP/US, Viator, GYG, Coupang, MyRealTrip, Rakuten, AutoReserve, Creatrip, SafetyWing
- [x] usage_steps + usage_images (68장 webp) 연결
- [x] 사용방법 섹션 접히지 않게 표시 (section, not details)
- [x] 국가별 가이드 이미지 5장 (guide-kr/jp/global, autoreverse, creatrip)
- [x] 券 씰 아이콘 제거
- [x] 메타태그: OG, Twitter card 추가
- [x] AFFILIATE_GUIDE.md 작성 (Gemini용)
- [x] GitHub qdal에 푸시 완료
- [x] Cudal에 동기화

### 미완료 (다음 세션)
- [ ] Bic Camera 어필리에이트 ID 취득 후 딜 재추가
- [ ] Airalo 어필리에이트 ID 취득 후 딜 재추가
- [ ] platformLogo 맵에 9개 플랫폼 로고 추가 (MyRealTrip, Rakuten, AutoReserve, Viator, Coupang, SafetyWing, Creatrip, Bic Camera, Airalo)
- [ ] 이미지-단계 매핑 보충 (eBay 2장, Booking 3장, Klook 3장)
- [ ] og:image, og:locale, hreflang, JSON-LD 메타태그 추가
- [ ] sitemap.ts dealstore 페이지 포함 확인

### 다음 세션 시작 명령
```bash
cd sajujp-site
git pull qdal main   # 또는 origin
npm run dev          # http://127.0.0.1:3000/dealstore
```

### 검증 명령
```bash
cd sajujp-site
npx tsc --noEmit
npm run build
```

### 어필리에이트 ID 추가 시 절차
1. ID 취득
2. dealstore-data.json에 deal 객체 추가/업데이트 (affiliate_url에 ID 포함)
3. usage_steps + usage_images 추가
4. platformLogo 맵 업데이트 (선택)
5. npx tsc --noEmit && npm run build
6. Cudal 동기화: cp ... Cudal/...
7. git add -A && git commit && git push qdal main

### 파일 위치
- 데이터: `affiliate-data/dealstore-data.json`
- 가이드: `AFFILIATE_GUIDE.md`
- 이미지: `public/usage/*.webp`
- 컴포넌트: `src/components/DealstoreClient.tsx`, `NicheDealClient.tsx`
- 페이지: `src/app/dealstore/page.tsx`, `src/app/dealstore/[slug]/page.tsx`

### 참고
- 규칙: "ID 없으면 링크 추가 금지"
- Cudal 경로: `Cudal/sajujp/sajujp-site`
- 어필리에이트 스킬: `skills/affiliate-marketing/SKILL.md`
