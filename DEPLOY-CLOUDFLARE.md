# sajujp-site — Cloudflare Workers (OpenNext) 배포 가이드

Next.js 14.2.35 앱을 `@opennextjs/cloudflare`로 Workers에 올리는 구성.
Vercel 배포(VERCEL-DEPLOY.md)와 병행 가능 — 코드는 양쪽에서 동작한다.

## 구조

```
next build → opennextjs-cloudflare build → .open-next/
  ├─ worker.js      (Worker 엔트리, ~7.5MB)
  └─ assets/        (public/ 전체 — media 480MB, templates, fonts, landing.html)
wrangler.toml: main=.open-next/worker.js, [assets] binding=ASSETS, nodejs_compat
```

## Workers 호환성을 위해 수정된 부분

| 파일 | 변경 |
|------|------|
| `src/lib/report-pdf.ts` | `node:fs` 읽기 제거 → `fetchAsset()`: Workers에선 `env.ASSETS` 바인딩, 그 외(Vercel/Node)는 `SITE_ASSET_ORIGIN`/`NEXT_PUBLIC_BASE_URL`/request origin으로 self-fetch. 템플릿 목록은 `readdir` 대신 `src/lib/template-manifest.json`(체크인) 사용. 폰트·템플릿 바이트는 모듈 캐시 |
| `src/app/route.ts` (신규) | `GET /`가 `/landing.html` 자산을 프록시. 기존 `next.config` rewrite는 Workers에서 public 자산을 못 찾아 404가 되므로 제거함. URL `/`·canonical 그대로 유지 |
| `src/lib/mailer.ts` | `nodemailer`를 최상위 import → SMTP 경로에서만 `await import`. Workers에서는 Resend(HTTP API)만 쓰는 것을 권장 — SMTP는 node:net 의존이라 불안정 |
| `next.config.mjs` | `experimental.output:"standalone"` 제거, `/` rewrite 제거 |
| `wrangler.toml` | nodejs_compat + ASSETS 바인딩 + observability |
| `open-next.config.ts` | OpenNext 클라우드플레어 어댑터 설정 |

## 배포 순서

```bash
cd sajujp-site
npm ci                      # next 14.2.35 + @opennextjs/cloudflare 1.15.0 + wrangler 4.59.2
npm run cf:build            # next build + OpenNext 번들 → .open-next/
npx wrangler login          # Cloudflare 계정 인증 (브라우저)
npm run cf:deploy           # = opennextjs-cloudflare deploy → https://sajujp-site.<계정>.workers.dev
```

### 환경 변수 / 시크릿

`.env.local`은 배포에 올라가지 않는다. 두 종류로 나뉜다.

**빌드 시 필요 (NEXT_PUBLIC_\*)** — `opennextjs-cloudflare build`가 읽는 `.env.production` 또는 대시보드:
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_BASE_URL`, `NEXT_PUBLIC_TOSS_CLIENT_KEY` 등 `.env.example`의 `NEXT_PUBLIC_*`

**런타임 시크릿** — 빌드 후 등록:
```bash
npx wrangler secret put OPENAI_API_KEY
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put KOMOJU_SECRET_KEY
npx wrangler secret put KOMOJU_WEBHOOK_SECRET
npx wrangler secret put ADMIN_PASSWORD
# ... 나머지는 .env.example 참조
```
또는 Cloudflare Dashboard → Workers → sajujp-site → Settings → Variables and Secrets.

> `NEXT_PUBLIC_*`는 빌드 타임에 코드에 인라인되므로, 빌드 전에 반드시 설정해야 한다.
> `.env.production`을 만들어 두면 `cf:build`가 자동으로 읽는다 (`.env.local`도 읽지만 커밋 금지).

### 커스텀 도메인

Dashboard → Workers → sajujp-site → Settings → Domains & Routes → 도메인 추가.
Cloudflare 프록시가 자동 적용(주황 구름) — Workers는 프록시 필수라 Vercel 때와 달리 DNS only 불필요.

### 결제 웹훅 URL

`https://<도메인>/api/webhook/komoju` 등 — 도메인 확정 후 KOMOJU/PayPal 콘솔에 등록.

## 주의사항 / 한계

- **SMTP(Gmail) 발송은 Workers에서 불안정** — `node:net` 의존. `RESEND_API_KEY`를 반드시 설정할 것.
- **CPU 시간**: GPT 챕터 생성 + pdf-lib 렌더링이 무겁다. 무료 플랜 CPU 한도(기본 30s)를 넘을 수 있으니 유료 Workers에서 `wrangler.toml`의 `[limits] cpu_ms = 300000` 활성화 권장.
- **프록시 타임아웃 100초**: 리포트 생성이 오래 걸리면 524 가능 — 기존 `/api/report-issuance` 폴링 구조가 이를 완화한다. 그래도 길어지면 Cloudflare Queues/Workflows 분리 검토.
- **public/media 480MB**: Workers 정적 자산으로 업로드됨(파일당 25MiB 이하 확인됨). 배포 시 업로드 시간이 길 수 있다.
- **로컬 고객 로그**: `data/customer-log.jsonl`은 Workers에서 쓰기 불가 → 자동 비활성(예외 없이 스킵). Supabase `customer_emails`/`orders`가 실질 저장소.
- **admin 고객 목록**: 로컬 jsonl을 못 읽으므로 Supabase 데이터만 표시.
- Windows에서 OpenNext는 공식 비권장(경고 출력) — 빌드는 성공 확인됨. CI는 WSL/Linux 권장.
- `opennext.config.json`(대시보드 자동 생성 잔재)은 사용되지 않는 파일 — 실제 설정은 `open-next.config.ts`.
