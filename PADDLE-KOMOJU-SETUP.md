# Paddle 온보딩 step 3 — 붙여넣을 URL 모음

> **2026-11-30 정정 — 이 문서의 결제 전제는 폐기되었다.**
> Paddle은 금지 카테고리에 fortune-telling을 명시하고 있어 이 상품에 사용할 수 없다.
> KOMOJU도 한국 사업자(일본 법인 없음)는 카드·PayPay를 신청할 수 없고,
> 컨비니·은행송금·Pay-easy·Paidy만 가능하다. 최신 결론은 `PG-JAPAN-OPTIONS.md`를 따른다.
> 아래 Paddle/KOMOJU 카드 설명은 과거 기록으로만 남긴다.

사이트가 배포된 도메인을 `https://사이트도메인` 이라고 하면, Paddle 온보딩(step 3: 웹사이트 정보)에 아래 5개를 그대로 넣으면 됩니다.
모든 페이지는 이미 코드에 구현돼 있고 빌드 검증까지 완료된 상태입니다 (`sajujp-site/src/app` 아래).

## 1) 붙여넣을 URL

| Paddle 입력란 | 넣을 값 |
|---|---|
| **Website URL (웹 도메인)** | `https://사이트도메인` |
| **Pricing page** | `https://사이트도메인/pricing` |
| **Terms of Service** | `https://사이트도메인/terms` |
| **Privacy Policy** | `https://사이트도메인/privacy` |
| **Refund policy** | `https://사이트도메인/refunds` |

추가(선택)로 特定商取引法 표기도 공개 URL이 있습니다:
- `https://사이트도메인/tokushoho`

## 2) 도메인 확인 방법

- Vercel에 배포했다면: Vercel 대시보드 → 프로젝트 → Settings → Domains 에서 할당된 도메인 확인 (예: `sajujp.vercel.app` 또는 커스텀 도메인)
- `vercel.app` 기본 도메인으로도 Paddle 심사는 통과 가능하지만, 커스텀 도메인이 있으면 더 좋습니다.
- URL은 반드시 `https://` 로 시작해야 합니다. Paddle은 크롤링해서 페이지가 실제 열리는지 확인합니다.

## 3) 각 페이지에 실제로 있는 내용 (심사 대응 완료)

- `/pricing` — 8개 상품 전체 가격표 (정가/할인가/할인율/구성), 결제수단 표기 (Paddle 카드 + KOMOJU PayPay)
- `/terms` — 利用規約 (서비스 내용·요금·디지털 콘텐츠 성격·면책)
- `/privacy` — 개인정보처리방침 (수집 데이터: 이메일만, 결제정보는 Paddle/KOMOJU가 처리)
- `/refunds` — 返金ポリシー (디지털 콘텐츠 원칙 불가 + 시스템 결함 시 14일 내 환불)
- `/tokushoho` — 特定商取引法に基づく表記 (판매자/소재지/연락처/인도시기/환불)

이 내용들은 `sajujp-site/src/lib/legal.ts` 한 곳에서 관리됩니다.

## 4) 심사 통과 팁

- 5개 URL 모두 **로그인 없이** 공개 접근 가능해야 합니다.
- Paddle이 요구하는 "website must be live" 조건: 도메인 접속 시 랜딩 페이지가 정상 렌더링되는지 먼저 브라우저에서 확인하세요.
- 심사에서 "describe your product"를 물으면: `デジタル鑑定レポート（四柱推命）をオンラインで即時提供するサービス` 정도로 답하면 됩니다.

---

# PayPay 결제 구현 가이드 (KOMOJU)

PayPay는 일본 국내 결제수단이라 Paddle로는 불가하고, **KOMOJU**를 통해 구현합니다. 코드는 이미 전부 구현돼 있고, 키만 넣으면 즉시 켜집니다.

## 1) 이미 구현돼 있는 것 (코드 검증 완료)

| 구성요소 | 파일 | 상태 |
|---|---|---|
| 세션 생성 (PayPay + 카드) | `src/app/api/checkout/komoju/route.ts` | ✅ |
| 결제 복귀 후 검증 | `src/app/api/checkout/komoju-verify/route.ts` | ✅ |
| 웹훅 (payment.captured) | `src/app/api/webhook/komoju/route.ts` | ✅ |
| 서명 검증 (HMAC-SHA256) | `src/lib/komoju.ts` | ✅ |
| 복귀 페이지 | `src/app/payment/komoju-return/page.tsx` | ✅ |

## 2) KOMOJU 계정 만들기

1. https://komoju.com 에서 회원가입 (한국 사업자도 가능하지만 컨비니·은행송금·Pay-easy·Paidy만 신청 가능. 카드·PayPay는 일본 법인 필요)
2. 심사 통과 후 대시보드 활성화 (보통 1~2영업일)

> ⚠️ **Live 신청 시 결제수단 선택 (2026-09-13 실제 사례)**
> 대시보드의 "Enable Payments / 심사 중" 목록은 **내가 신청한 수단만** 보여준다.
> 신청 폼에서 **クレジットカード（VISA/MasterCard）** 와 **PayPay** 를 반드시 체크할 것.
> 심사 기간: 카드(VISA/MC)·컨비니·Pay-easy·은행송금 3–4영업일 / JCB·AMEX·Diners·Paidy ~10일 /
> **PayPay·메르페이·라쿠텐 3–4주** / d払い 1–2개월. 심사는 병렬로 진행되므로 한 번에 다 신청.
> 심사 중에도 대시보드 「決済を始める」(決済を追加申請) 로 수단 추가 가능.

## 3) API 키 발급

1. KOMOJU 대시보드 → **設定 → APIキー**
2. `sk_xxx...` 형태의 **Secret Key** 복사
3. Webhook 설정 화면에서 **Webhook Secret** (`whsec_...`) 복사

## 4) .env.local (또는 Vercel Environment Variables)에 추가

```bash
KOMOJU_SECRET_KEY=sk_xxxxxxxxxxxxxxxx
KOMOJU_WEBHOOK_SECRET=whsec_xxxxxxxxxxxxxxxx
```

## 5) Webhook URL 등록 (KOMOJU 대시보드)

```
https://사이트도메인/api/webhook/komoju
```

수신 이벤트: `payment.captured` (필수), `payment.updated` (선택)

## 6) 동작 흐름 (이미 코드에 구현됨)

1. 유료 상품 결과 페이지 → 解説を解錠 버튼 클릭
2. `POST /api/checkout/komoju` → KOMOJU session 생성 (amount=상품 가격, payment_types=["paypay","credit_card"], locale=ja)
3. 응답의 `checkoutUrl`(KOMOJU 결제 페이지)로 리다이렉트
4. 고객이 PayPay 앱/QR로 결제
5. 결제 완료 → `https://사이트도메인/payment/komoju-return?order=주문ID&session_id=세션ID` 로 복귀
6. 복귀 페이지가 `POST /api/checkout/komoju-verify` 호출 → 서버가 KOMOJU 세션 상태 재확인 (status=complete && payment.status=captured)
7. 성공 시 주문을 paid로 표시 → `/payment/success` → `/payment/deliver` 에서 PDF 리포트 생성·이메일 발송
8. 백업으로 KOMOJU 웹훅(`payment.captured`)이 `POST /api/webhook/komoju` 로 들어와 서명 검증 후 markPaid 처리

## 7) 테스트 방법 (실제 검증 완료된 절차)

1. KOMOJU 대시보드を **テストモード** 로 전환 → `sk_test_...` 시크릿 키를 `.env.local`의 `KOMOJU_SECRET_KEY`에.
2. 웹훅 시크릿 없이도 테스트 가능 (복귀-검증 플로우만으로 완결). 웹훅은 라이브 전에 등록.
3. `GET /api/komoju-status` → `"paypay": true` 확인 (테스트 계정은 전 수단 활성화되어 있음).
4. `POST /api/checkout/komoju` → `checkoutUrl` 획득 → 세션에 `paypay` + `credit_card` 가 붙는지 확인.
5. checkoutUrl 열면 「外部サイト決済シミュレーション」 화면 → **入金** 버튼 클릭 = PayPay 결제 완료 시뮬레이션 → 자동으로 `/payment/komoju-return?...&session_id=...` 복귀 → 주문이 paid로 전환됨.
6. (API로 직접) `POST /api/v1/sessions/{id}/pay` 에 `{"payment_details":{"type":"paypay"}}` → `redirect_url`(시뮬레이터) → 入金.

전 플로우 검증 결과 (2026-09-13): session `completed` → payment `captured`(paypay) → `/api/checkout/komoju-verify` `{"paid":true}` ✅

- 테스트 없이 바로 프로덕션 키를 넣으면, 실제 1건 결제로 플로우 검증해야 합니다 (가장 저렴한 月間運勢 ¥2,480 추천).

## 8) 승인 상태 확인 (PayPay 활성화 여부)

배포 후 브라우저에서 이 URL 하나로 계정 상태를 확인할 수 있습니다:

```
https://사이트도메인/api/komoju-status
```

| 응답 | 의미 |
|---|---|
| `"configured": false` | `KOMOJU_SECRET_KEY` 미설정 → 환경변수부터 넣기 |
| `"error": "KOMOJU 401"` | Secret Key 불량 → 대시보드에서 재발급 |
| `"paypay": false` | **계정에 PayPay 미승인** → KOMOJU 심사 대기 중이거나 미신청 |
| `"paypay": true` | 승인 완료 — 결제 플로우 즉시 사용 가능 |

`paypay: false`이면 KOMOJU 대시보드에서 신청 상태를 확인하고, 신청 자체가 안 돼 있으면
KOMOJU 지원팀(대시보드 문의 폼)에 PayPay 활성화를 요청합니다. 일본 사업자 심사 통과 후에도
결제수단별 활성화는 별도로 승인됩니다.

기본 결제수단은 `paypay` + `credit_card`입니다. 다르게 쓰려면 환경변수로:

```bash
KOMOJU_PAYMENT_TYPES=konbini,bank_transfer,pay_easy,paidy
```

## 8-1) 카드·PayPay 대체 프로바이더 조사 (2026-09-13)

**결론: 카드는 KOMOJU(credit_card) 하나로 충분. 대체 경로는 dormant로 구현돼 있음.**

| 경로 | 카드 | PayPay | 요건 | 정책 리스크 |
|---|---|---|---|---|
| **KOMOJU** (현행) | ✅ VISA/MC 3–4영업일, JCB/AMEX ~10일 | ✅ 3–4주 | 일본 사업자 | 점술 금지 없음 ✅ |
| **GMO-PG / SBPS** | ✅ | ✅ | 일본 entity + 대면 심사 (개인사업자 일부 거절) | 점술 고위험 취급 다수 |
| **Stripe** | ✅ (JCB 포함, 일본 계정) | ✅ (2025년부터 일본 계정) | 한국 미지원 — 일본/미국 entity 필요 | ⚠️ 제한 목록에 "Psychic services and fortune tellers" 명시 |
| **PayPal** | ✅ | ❌ | 한국 계정 가능 | 유사 정책 적용 가능성 |

- Stripe 구현은 이미 코드에 dormant 상태로 포함: `src/lib/stripe.ts`,
  `/api/checkout/stripe`, `/api/checkout/stripe-verify`, `/api/webhook/stripe`,
  `/payment/stripe-return`. `STRIPE_SECRET_KEY`+`STRIPE_WEBHOOK_SECRET`를 넣는 순간
  카드 결제가 자동으로 Stripe로 라우팅된다 (`/api/pay-methods`가 클라이언트에 알림).
  키가 없으면 전부 KOMOJU로 진행 (현재 동작과 동일).
- PayPay를 KOMOJU 외에서 받으려면 GMO-PG/SBPS 등 일본 PSP와 **별도 계약** 필요
  (일본 entity + 심사). KOMOJU 신청 폼에 PayPay 체크하는 것이 현실적.

## 9) 자주 막히는 지점

| 증상 | 원인 | 해결 |
|---|---|---|
| 세션 생성 401 | Secret Key 잘못/미설정 | `.env.local`의 `KOMOJU_SECRET_KEY` 재확인 |
| 결제 후 주문이 paid로 안 바뀜 | Webhook 미등록 또는 서버 재시작으로 인메모리 주문 소실 | Webhook URL 등록 + (장기적으로) 주문 저장소를 DB로 |
| PayPay 버튼이 안 보임 | KOMOJU 심사에서 PayPay 활성화 전 | `/api/komoju-status`로 확인 → KOMOJU 지원팀에 PayPay 활성화 요청 |
| 복귀 URL 404 | 도메인/경로 오타 | 정확히 `/payment/komoju-return` 인지 확인 |

## 10) 참고: 주문 저장이 인메모리인 점

`src/lib/orders.ts`는 서버 메모리(Map)에 주문을 저장합니다. 서버리스(Vercel)에서는 인스턴스가 바뀌면 주문이 사라질 수 있으므로, **프로덕션에서는 Supabase 같은 DB로 주문 저장을 옮기는 것**을 권장합니다. KOMOJU/Paddle 웹훅은 독립적으로 도착하므로, 웹훅 기반 markPaid가 최종 기준이 되도록 설계돼 있습니다.

---

# Paddle 라이브 키 연결 (온보딩 통과 후)

> ⚠️ **정책 확인됨 (2026-09-13)**: Paddle AUP 금지 카테고리에
> "Digital services associated with pseudo-science, including but not limited to
> clairvoyance, horoscopes, **fortune-telling**" 이 명시돼 있다.
> → **사주/점술 서비스는 Paddle 심사에서 거절될 가능성이 높다.**
> 반면 KOMOJU 금지사항(ja.komoju.com/acceptable-use-policy)에는 점술이 없다.
> → 카드 결제도 **KOMOJU (credit_card)** 로 처리하는 것이 정답. Paddle은 보류.

1. Paddle 대시보드 → Developer tools → **API keys** → `pdl_live_...` 또는 sandbox `pdl_sdbx_...` 복사
2. Product → **Prices** 에서 상품별 가격 ID(`pri_...`) 생성 — 8개 상품 각각
3. `.env.local` / Vercel 환경변수:

```bash
PADDLE_API_KEY=pdl_xxxxxxxxxxxxxxxx
PADDLE_PRICE_light=pri_xxx
PADDLE_PRICE_standard=pri_xxx
PADDLE_PRICE_premium=pri_xxx
PADDLE_PRICE_full=pri_xxx
PADDLE_PRICE_compat=pri_xxx
PADDLE_PRICE_wealth=pri_xxx
PADDLE_PRICE_monthly=pri_xxx
PADDLE_PRICE_yearly=pri_xxx
PADDLE_WEBHOOK_SECRET=pdl_ntfset_xxxxxxxxxxxx
```

4. Webhook 등록: Paddle 대시보드 → Developer tools → Notifications → URL `https://사이트도메인/api/webhook/paddle`, 이벤트 `transaction.completed`

> `src/app/api/checkout/route.ts`는 `PADDLE_PRICE_{productId에서 saju-를 뺀 부분}` (예: `saju-light` → `PADDLE_PRICE_light`) 형식으로 가격 ID를 읽습니다.

키가 없으면 자동으로 데모 결제(`/payment/demo`)로 떨어지므로, 온보딩 전에도 전체 흐름 테스트는 가능합니다.
