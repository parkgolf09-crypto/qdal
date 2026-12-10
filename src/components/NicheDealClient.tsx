"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import CopyCodeButton from "./CopyCodeButton";

type Deal = {
  id: string;
  type: string;
  platform: string;
  title: string;
  description: string;
  code: string | null;
  min_purchase: string;
  discount: string;
  valid_until: string;
  affiliate_url: string;
  button_label: string;
  country: string;
  rank: number;
  usage_steps?: string[];
  usage_images?: string[];
};

function labelsForCountry(country: string) {
  if (country === "KR") return { min: "최소구매액", valid: "유효기간", code: "코드", expired: "만료됨", promo: "프로모션 페이지로", typeCoupon: "쿠폰", typeDeal: "딜" };
  if (country === "GLOBAL") return { min: "Min. purchase", valid: "Valid until", code: "Code", expired: "Expired", promo: "Promotion page", typeCoupon: "Coupon", typeDeal: "Deal" };
  return { min: "最低購入額", valid: "有効期限", code: "コード", expired: "期限切れ", promo: "プロモーションページへ", typeCoupon: "クーポン", typeDeal: "ディール" };
}

function updatedLabel(country: string | null) {
  if (country === "KR") return "최종 업데이트";
  if (country === "GLOBAL") return "Last updated";
  return "最終更新";
}

const countryLabels: Record<string, string> = {
  JP: "🇯🇵 日本向け",
  KR: "🇰🇷 韓国向け",
  GLOBAL: "🌍 Global",
};


function platformLogo(platform: string, affiliateUrl: string): string {
  const map: Record<string, string> = {
    "Trip.com": "https://upload.wikimedia.org/wikipedia/commons/7/7a/Trip.com_logo.svg",
    "Booking.com": "https://upload.wikimedia.org/wikipedia/commons/e/e3/Booking.com_logo2.png",
    "Agoda": "https://upload.wikimedia.org/wikipedia/commons/c/ca/Agoda_logo.svg",
    "Amazon Japan": "https://upload.wikimedia.org/wikipedia/commons/a/a9/Amazon_logo.svg",
    "Amazon US": "https://upload.wikimedia.org/wikipedia/commons/a/a9/Amazon_logo.svg",
    "GetYourGuide": "https://upload.wikimedia.org/wikipedia/commons/e/e2/GetYourGuide_logo.svg",
    "Klook": "https://cdn.simpleicons.org/klook",
    "eBay": "https://cdn.simpleicons.org/ebay",
  };
  if (map[platform]) return map[platform];
  try {
    const host = new URL(affiliateUrl).hostname;
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=128`;
  } catch {
    return "";
  }
}

export default function NicheDealClient({
  platform,
  deals,
  updated,
}: {
  platform: string;
  deals: Deal[];
  updated: string;
}) {
  const countryKeys = useMemo(() => [...new Set(deals.map((d) => d.country))], [deals]);
  const [activeCountry, setActiveCountry] = useState<string | null>(countryKeys[0] ?? null);

  const filtered = useMemo(() => {
    const list = activeCountry ? deals.filter((d) => d.country === activeCountry) : deals;
    return list.slice().sort((a, b) => a.rank - b.rank);
  }, [deals, activeCountry]);

  const isExpired = (deal: Deal) => deal.valid_until < new Date().toISOString().slice(0, 10);

  return (
    <main className="page legal dealstore niche">
      <div className="niche-hero">
        <h1 className="page-h niche-title">
          {activeCountry === "KR"
            ? `${platform} 할인코드·쿠폰 모음`
            : activeCountry === "GLOBAL"
            ? `${platform} Coupons & Deals`
            : `${platform} クーポン・割引コードまとめ`}
        </h1>
        <p className="page-lead">
          {activeCountry === "KR"
            ? `${platform}의 현재 진행 중인 할인코드, 쿠폰, 프로모션을 한곳에 정리했습니다. 코드를 복사한 뒤 프로모션 페이지에서 적용하세요.`
            : activeCountry === "GLOBAL"
            ? `Latest ${platform} discount codes, coupons and promotions in one place. Copy the code and apply it on the promotion page.`
            : `${platform}の現在進行中の割引コード、クーポン、プロモーションを一覧にまとめました。コードをコピーしてプロモーションページで適用してください。`}
        </p>
        <p className="dealstore-updated">{updatedLabel(activeCountry)}: {updated}</p>
      </div>

      {countryKeys.length > 1 && (
        <nav className="dealstore-nav" aria-label="国別クーポン">
          {countryKeys.map((c) => (
            <button
              key={c}
              type="button"
              className={`dealstore-nav-link${activeCountry === c ? " is-active" : ""}`}
              onClick={() => setActiveCountry(c)}
            >
              {countryLabels[c] || c}
            </button>
          ))}
        </nav>
      )}

      <ul className="dealstore-list">
        {filtered.map((deal) => {
          const expired = isExpired(deal);
          const L = labelsForCountry(deal.country);
          return (
            <li key={deal.id} className={`deal-card${expired ? " deal-card--expired" : ""}`}>
              <div className="deal-card-head">
                <span className={`deal-type deal-type--${deal.type}`}>
                  {deal.type === "coupon" ? L.typeCoupon : L.typeDeal}
                </span>
                {expired && <span className="deal-expired-badge">{L.expired}</span>}
                <img
                  className="deal-platform-logo"
                  src={platformLogo(deal.platform, deal.affiliate_url)}
                  alt={deal.platform}
                  width={20}
                  height={20}
                  loading="lazy"
                  onError={(e) => { (e.currentTarget as HTMLImageElement).src = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(new URL(deal.affiliate_url).hostname)}&sz=64`; }}
                />
                <span className="deal-platform">{deal.platform}</span>
                <span className="deal-country">{deal.country}</span>
                <span className="deal-discount">{deal.discount}</span>
              </div>
              <h2 className="deal-title">{deal.title}</h2>
              <p className="deal-desc">{deal.description}</p>
              <dl className="deal-meta">
                <div>
                  <dt>{L.min}</dt>
                  <dd>{deal.min_purchase}</dd>
                </div>
                <div>
                  <dt>{L.valid}</dt>
                  <dd>{deal.valid_until}</dd>
                </div>
                {deal.code && (
                  <div>
                    <dt>{L.code}</dt>
                    <dd className="deal-code">{deal.code}</dd>
                  </div>
                )}
              </dl>
              <div className="deal-actions">
                {deal.code && !expired && <CopyCodeButton code={deal.code} label={deal.button_label} />}
                <a
                  href={deal.affiliate_url}
                  target="_blank"
                  rel="nofollow sponsored noopener"
                  className={`deal-btn deal-btn--go${expired ? " deal-btn--disabled" : ""}`}
                >
                  {expired ? L.expired : deal.code ? L.promo : deal.button_label}
                </a>
              </div>
            </li>
          );
        })}
      </ul>

      <section className="dealstore-usage">
        <h2>{activeCountry === "KR" ? "사용방법" : activeCountry === "GLOBAL" ? "How to use" : "使い方"}</h2>
        {activeCountry && (
          <figure className="deal-usage-guide">
            <img
              className="deal-usage-guide-img"
              src={activeCountry === "KR" ? "/usage/guide-kr.webp" : activeCountry === "GLOBAL" ? "/usage/guide-global.webp" : "/usage/guide-jp.webp"}
              alt={activeCountry === "KR" ? "쿠폰 사용 방법 가이드" : activeCountry === "GLOBAL" ? "Coupon usage guide" : "クーポンの使い方ガイド"}
              loading="lazy"
            />
          </figure>
        )}
        {filtered.map((deal) => (
          <section key={deal.id} className="deal-usage deal-usage--open">
            <h3 className="deal-usage-title">{deal.title}</h3>
            <ol className="deal-usage-steps">
              {(deal.usage_steps || []).map((s, i) => (
                <li key={i} className="deal-usage-step">
                  <div className="deal-usage-step-head">
                    <span className="deal-usage-num">{i + 1}</span>
                    <span className="deal-usage-text">{s}</span>
                  </div>
                  {deal.usage_images && deal.usage_images[i] && (
                    <figure className="deal-usage-fig">
                      <img
                        className="deal-usage-img"
                        src={deal.usage_images[i]}
                        alt={`${deal.title} - ${i + 1}${activeCountry === "KR" ? "단계" : activeCountry === "GLOBAL" ? " step" : " ステップ"}`}
                        loading="lazy"
                        onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
                      />
                    </figure>
                  )}
                </li>
              ))}
            </ol>
          </section>
        ))}
      </section>

      <section className="dealstore-faq">
        <h2>{activeCountry === "KR" ? "자주 묻는 질문" : activeCountry === "GLOBAL" ? "FAQ" : "よくある質問"}</h2>
        <details>
          <summary>{activeCountry === "KR" ? `${platform} 쿠폰 사용 방법은?` : activeCountry === "GLOBAL" ? `How to use ${platform} coupons?` : `${platform} クーポンの使い方は？`}</summary>
          <p>{activeCountry === "KR" ? "'할인코드 복사' 버튼으로 코드를 복사한 뒤, 프로모션 페이지에서 적용하세요." : activeCountry === "GLOBAL" ? "Copy the code with the button, then apply it on the promotion page." : "「コードをコピー」ボタンでコードをコピーし、プロモーションページで適用してください。"}</p>
        </details>
        <details>
          <summary>{activeCountry === "KR" ? "쿠폰이 적용되지 않으면?" : activeCountry === "GLOBAL" ? "Coupon not applying?" : "クーポンが適用されない場合は？"}</summary>
          <p>{activeCountry === "KR" ? "프로모션 전용 페이지를 경유한 뒤 예약하세요. 최소 구매금액, 유효기간, 대상 상품을 확인하세요." : activeCountry === "GLOBAL" ? "Go through the promotion page first. Check min purchase, validity and eligible items." : "プロモーション専用ページを経由してから予約してください。最低購入額・有効期限・対象商品を確認してください。"}</p>
        </details>
      </section>

      <nav className="foot-links" aria-label="関連リンク">
        <Link href="/dealstore">すべてのクーポンへ</Link>
        <Link href="/">トップへ戻る</Link>
      </nav>
    </main>
  );
}
