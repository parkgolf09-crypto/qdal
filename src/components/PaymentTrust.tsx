"use client";

import { useEffect, useState } from "react";

/**
 * PaymentTrust — 결제 영역 신뢰(Trust) 블록
 *
 * 목적: 전환율 향상. 결제 버튼 주변에 (1) 실제 사용 가능한 결제수단 표기,
 * (2) 검증된 보안 문구를 노출해 결제 페이지 이탈을 줄인다.
 *
 * 2026-12-03 수정: 결제수단 목록을 /api/pay-methods 응답으로 동적 표시한다.
 * 이전에는 KOMOJU 브랜드(コンビニ・銀行振込・Pay-easy・Paidy)를 무조건 표기했는데,
 * KOMOJU Live 미승인 상태에서는 실제 결제수단(PayPal)과 표시가 어긋나
 * 소비자 오인·PG 심사 지적 사유가 될 수 있었다.
 *
 * 문구 정책: 사실만 표기 (과장 금지)
 *  - 호스트페이지(hosted page) 방식 → 카드정보는 PG 페이지에서만 입력, 자사 서버 미저장
 *  - 통신 구간 SSL/TLS 암호화
 *
 * 브랜드 표기: 이미지 파일 없이 텍스트 칩으로만 표기한다.
 * 사용처: /result 결제 패널 2곳, /pricing 푸터.
 */

interface PayMethods {
  paypal?: boolean;
  komoju?: boolean;
  stripe?: boolean;
  toss?: boolean;
}

export default function PaymentTrust() {
  const [methods, setMethods] = useState<PayMethods | null>(null);

  useEffect(() => {
    fetch("/api/pay-methods")
      .then((r) => r.json())
      .then((d) => setMethods(d as PayMethods))
      .catch(() => setMethods({}));
  }, []);

  const brands: string[] = [];
  const notes: string[] = [];
  if (methods?.paypal) {
    brands.push("PayPal");
    notes.push("クレジットカード決済（PayPal）に対応しています。");
  }
  if (methods?.komoju) {
    brands.push("KOMOJU", "コンビニ", "銀行振込", "Pay-easy", "Paidy");
    notes.push("コンビニ決済・銀行振込・Pay-easy・あと払い（Paidy）（KOMOJU決済）に対応しています。");
  }
  if (methods?.stripe) brands.push("カード決済");
  if (methods?.toss) brands.push("Toss");

  // 조회 전/실패 시에는 브랜드 칩 없이 보안 문구만 표시 — 없는 결제수단을 암시하지 않는다.
  return (
    <div className="ptrust" aria-label="安全な決済に関する情報">
      {brands.length > 0 && (
        <div className="ptrust-brands" aria-hidden="true">
          {brands.map((b) => (
            <span key={b} className="ptrust-chip">
              {b}
            </span>
          ))}
        </div>
      )}
      <ul className="ptrust-notes">
        {notes.map((n) => (
          <li key={n}>{n}</li>
        ))}
        <li>決済は各決済代行会社の安全な決済ページで処理されます。決済情報は当サイトに保存されません。</li>
        <li>通信はすべてSSL暗号化（HTTPS）。表示価格は消費税込・追加料金なし。</li>
      </ul>
    </div>
  );
}
