/**
 * PaymentTrust — 결제 영역 신뢰(Trust) 블록
 *
 * 목적: 전환율 향상. 결제 버튼 주변에 (1) 카드브랜드/PayPay 로고 칩,
 * (2) 검증된 보안 문구를 노출해 결제 페이지 이탈을 줄인다.
 *
 * 문구 정책: 사실만 표기 (과장 금지 — KOMOJU 공식 기준)
 *  - 호스트페이지(hosted page) 방식 → 카드정보는 KOMOJU 페이지에서만 입력, 자사 서버 미저장
 *    (KOMOJU 공식: "KOMOJUは3Dセキュアや不正検知に対応" / ja.komoju.com/integrate/hosted-page)
 *  - PCI DSS Level 1 v4.0 준수 (KOMOJU 공식 사이트 명시)
 *  - 3D Secure 2.0 + 부정이용 감지 시스템 (KOMOJU 무상 제공)
 *  - 통신 구간 SSL/TLS 암호화 (Vercel HTTPS)
 *
 * 브랜드 로고: 이미지 파일 없이 CSS 텍스트 칩으로 표기 (상표 분쟁 리스크 0, 로딩 비용 0,
 * 각 브랜드 컬러 사용 — 공식 로고 파일을 쓰지 않으므로 가이드라인 위반 없음).
 * 사용처: /result 결제 패널 2곳, /pricing 푸터.
 */

const BRANDS: { label: string; bg: string; fg: string }[] = [
  { label: "VISA", bg: "#1A1F71", fg: "#FFFFFF" },
  { label: "Mastercard", bg: "#EB001B", fg: "#FFFFFF" },
  { label: "JCB", bg: "#0E4C96", fg: "#FFFFFF" },
  { label: "AMEX", bg: "#2E77BC", fg: "#FFFFFF" },
  { label: "PayPay", bg: "#FF0033", fg: "#FFFFFF" },
];

export default function PaymentTrust() {
  return (
    <div className="ptrust" aria-label="安全な決済に関する情報">
      <div className="ptrust-brands" aria-hidden="true">
        {BRANDS.map((b) => (
          <span key={b.label} className="ptrust-chip" style={{ backgroundColor: b.bg, color: b.fg }}>
            {b.label}
          </span>
        ))}
      </div>
      <ul className="ptrust-notes">
        <li>決済はKOMOJUの安全な決済ページで処理されます。カード情報は当サイトに保存・送信されません。</li>
        <li>クレジットカードは3Dセキュア（本人認証）・不正利用監視に対応。国際セキュリティ基準 PCI DSS Level 1 準拠の決済基盤です。</li>
        <li>通信はすべてSSL暗号化（HTTPS）。表示価格は消費税込・追加料金なし。</li>
      </ul>
    </div>
  );
}
