<<<<<<< HEAD
# 四柱推命◆ほしよみ堂の占い (sajujp)

한국 전통 사주 엔진 + 일본 랜딩페이지 + GPT 해석 + Paddle 결제가 통합된 사주 감정 사이트입니다.

## 구조

```
sajujp-site/
├── public/
│   ├── landing.html        ← 랜딩페이지 (mp4/gif 레이어 카드 내장)
│   ├── media/              ← 146개 mp4/gif/png (원본 폴더에서 자동 복사)
│   ├── templates/          ← 28개 리포트 표지 (template/ 폴더에서 자동 복사)
│   └── media-map.js        ← 원본 한글 파일명 → 배포용 URL 매핑
├── src/
│   ├── engine/             ← 사주 계산 엔진 (원본 TS 그대로)
│   │   ├── saju-engine.ts            만세력 4주·십성·대운·신살·오행·격국·음양변환
│   │   ├── yong-sin-calculator.ts    용신 5법·종격·희신/기신/구신/한신
│   │   ├── compatibility-calculator.ts  두 사주 궁합 (일주·천간·지지·납음)
│   │   ├── saju-advanced.ts          납음·천간합충·격국·종합해석
│   │   └── saju-shared.ts            공용 타입/상수
│   ├── app/
│   │   ├── product/[id]/page.tsx     상품 상세 + 생년월일 입력 폼
│   │   ├── result/page.tsx           4주·오행차트·대운·세운·신살 + GPT 해석
│   │   ├── payment/demo|success/     Paddle 데모/성공 페이지
│   │   └── api/
│   │       ├── saju/                 사주 계산 (engine 호출)
│   │       ├── compat/               궁합 계산
│   │       ├── interpret/            GPT 해석 (manseryeok 텍스트 → GPT-4o-mini)
│   │       ├── checkout/             Paddle transaction 생성 (live) 또는 데모 세션
│   │       ├── webhook/paddle/       서명 검증(HMAC) + 결제 완료 처리
│   │       └── order/[id]/           주문 상태 폴링
│   └── lib/
│       ├── catalog.ts                8개 상품 × 영상/포스터/표지 매핑
│       ├── orders.ts                 주문 저장소 (globalThis 싱글턴)
│       └── config.ts                 서버 전용 상수
└── scripts/prepare-assets.mjs       어셋 파이프라인 (한글명 → ASCII 안전명)
```

## 실행

```bash
npm install
npm run assets   # 원본 폴더에서 미디어 재복사 (선택)
npm run dev      # http://localhost:3000
```

## 환경변수 (.env.local)

| 변수 | 설명 |
|------|------|
| `OPENAI_API_KEY` | GPT 해석용 OpenAI 키 (크레딧 필요) |
| `NEXT_PUBLIC_PADDLE_CLIENT_TOKEN` | Paddle 클라이언트 토큰 |
| `PADDLE_API_KEY` | Paddle Billing API 키 (server-side) |
| `PADDLE_WEBHOOK_SECRET` | 웹훅 서명 검증 시크릿 |
| `PADDLE_PRICE_*` | 상품별 가격 ID (light/standard/premium/full/compat/wealth/monthly/yearly) |

키가 비어 있으면 결제는 자동으로 **데모 모드**로 동작하고, GPT 해석은 안내 문구와 함께 실패합니다.

## 매핑/매칭 원리

- 원본 파일명(한글)은 해시 기반 ASCII 이름으로 복사되고, `media-map.js`와 `asset-manifest.json`에
  원본명 → URL 매핑이 기록됩니다. 랜딩은 `window.ASSETS.media["재물운사주"].mp4` 형태로 조회하므로
  파일이 누락되어도 그라디언트 폴백으로 안전하게 렌더링됩니다.
- 랜딩의 모든 카드는 `data-m` (미디어 키)과 클릭 핸들러(상품 ID)를 함께 가지며,
  상품 상세의 히어로 영상은 동일 미디어 소스를 재사용합니다.
- 결과 페이지 표지는 `template/` 폴더의 webp가 상품별로 매칭됩니다.