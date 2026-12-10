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
};

type Store = {
  title: string;
  subtitle: string;
  updated: string;
  categories: string[];
  deals: Deal[];
};

const countryLabels: Record<string, string> = {
  JP: "🇯🇵 日本向け",
  KR: "🇰🇷 韓国向け",
  GLOBAL: "🌍 グローバル (外国人向け)",
};

function isExpired(deal: Deal): boolean {
  const today = new Date().toISOString().slice(0, 10);
  return deal.valid_until < today;
}

function labelsForCountry(country: string) {
  if (country === "KR") return { min: "최소구매액", valid: "유효기간", code: "코드", expired: "만료됨", promo: "프로모션 페이지로", typeCoupon: "쿠폰", typeDeal: "딜" };
  if (country === "GLOBAL") return { min: "Min. purchase", valid: "Valid until", code: "Code", expired: "Expired", promo: "Promotion page", typeCoupon: "Coupon", typeDeal: "Deal" };
  return { min: "最低購入額", valid: "有効期限", code: "コード", expired: "期限切れ", promo: "プロモーションページへ", typeCoupon: "クーポン", typeDeal: "ディール" };
}

function summaryHeading(country: string) {
  if (country === "KR") return "할인 요약";
  if (country === "GLOBAL") return "Discount summary";
  return "割引サマリー";
}

function filtersForCountry(country: string | null) {
  if (country === "KR") return [
    { key: "all", label: "전체" },
    { key: "coupon", label: "쿠폰" },
    { key: "deal", label: "딜" },
    { key: "expired", label: "만료" },
  ];
  if (country === "GLOBAL") return [
    { key: "all", label: "All" },
    { key: "coupon", label: "Coupon" },
    { key: "deal", label: "Deal" },
    { key: "expired", label: "Expired" },
  ];
  return [
    { key: "all", label: "すべて" },
    { key: "coupon", label: "クーポン" },
    { key: "deal", label: "ディール" },
    { key: "expired", label: "期限切れ" },
  ];
}

function updatedLabel(country: string | null) {
  if (country === "KR") return "최종 업데이트";
  if (country === "GLOBAL") return "Last updated";
  return "最終更新";
}

function leadForCountry(country: string | null) {
  if (country === "KR") return "여행·쇼핑·맛집 최신 쿠폰을 국가별로 정리했습니다. 버튼을 클릭해 코드를 복사한 뒤 프로모션 페이지에서 적용하세요.";
  if (country === "GLOBAL") return "Latest coupons and deals for travel, hotels, tours and shopping. Copy the code and apply it on the promotion page.";
  return "旅行・ショッピング・グルメの最新クーポンを国別に整理しています。ボタンをクリックしてコードをコピーし、プロモーションページから適用してください。";
}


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

export default function DealstoreClient({
  stores,
}: {
  stores: Record<string, Store>;
}) {
  const countryKeys = Object.keys(stores);
  const [filter, setFilter] = useState("all");
  const [activeCountry, setActiveCountry] = useState<string | null>(countryKeys[0] ?? null);

  const uniquePlatforms = useMemo(() => {
    const set = new Set<string>();
    Object.values(stores).forEach((s) => s.deals.forEach((d) => set.add(d.platform)));
    return [...set].sort();
  }, [stores]);

  const slugify = (name: string) =>
    name.toLowerCase().replace(/[^a-z0-9가-힣]+/g, "-").replace(/^-|-$/g, "");

  const filteredStores = useMemo(() => {
    const entries = Object.entries(stores);
    if (!activeCountry) return entries;
    return entries.filter(([c]) => c === activeCountry);
  }, [stores, activeCountry]);

  return (
    <main className="page legal dealstore">
      <div className="legal-head">
        <h1 className="page-h">{stores[activeCountry as string]?.title ?? "クーポン・割引コードまとめ"}</h1>
      </div>
      <p className="page-lead">{leadForCountry(activeCountry)}</p>

      <div className="dealstore-rating">
        <span className="dealstore-stars" aria-hidden="true">★★★★★</span>
        <span className="dealstore-rating-text">User Rating: Be the first one!</span>
      </div>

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

      <div className="dealstore-filters" role="tablist" aria-label="クーポン種別">
        {filtersForCountry(activeCountry).map((f) => (
          <button
            key={f.key}
            type="button"
            role="tab"
            aria-selected={filter === f.key}
            className={`dealstore-filter${filter === f.key ? " is-active" : ""}`}
            onClick={() => setFilter(f.key)}
          >
            {f.label}
          </button>
        ))}
      </div>

      <section className="dealstore-niche-index">
        <h2 className="dealstore-h2">{activeCountry === "KR" ? "플랫폼별 쿠폰 페이지" : activeCountry === "GLOBAL" ? "Coupons by platform" : "プラットフォーム別クーポンページ"}</h2>
        <p className="dealstore-sub">{activeCountry === "KR" ? "각 플랫폼의 상세 쿠폰·할인코드 페이지로 이동합니다." : activeCountry === "GLOBAL" ? "Go to detailed coupon pages for each platform." : "各プラットフォームの詳細なクーポンページへ移動します。"}</p>
        <div className="dealstore-niche-grid">
          {uniquePlatforms.map((p) => (
            <Link key={p} href={`/dealstore/${slugify(p)}`} className="dealstore-niche-card">
              <span className="dealstore-niche-name">{p}</span>
              <span className="dealstore-niche-arrow">→</span>
            </Link>
          ))}
        </div>
      </section>

      {filteredStores.map(([country, store]) => {
        const deals = store.deals
          .slice()
          .sort((a, b) => a.rank - b.rank)
          .filter((deal) => {
            if (filter === "all") return true;
            if (filter === "expired") return isExpired(deal);
            if (filter === "coupon") return deal.type === "coupon" && !isExpired(deal);
            if (filter === "deal") return deal.type === "deal" && !isExpired(deal);
            return true;
          });

        if (deals.length === 0) return null;

        return (
          <section key={country} id={country} className="dealstore-section">
            <h2 className="dealstore-h2">{store.title}</h2>
            <p className="dealstore-sub">{store.subtitle}</p>
            <p className="dealstore-updated">{updatedLabel(country)}: {store.updated}</p>

            <div className="dealstore-cats">
              {store.categories.map((cat) => (
                <span key={cat} className="dealstore-cat">{cat}</span>
              ))}
            </div>

            <ul className="dealstore-list">
              {deals.map((deal) => {
                const expired = isExpired(deal);
                return (
                  <li key={deal.id} className={`deal-card${expired ? " deal-card--expired" : ""}`}>
                    <div className="deal-card-head">
                      <span className={`deal-type deal-type--${deal.type}`}>
                        {deal.type === "coupon" ? labelsForCountry(deal.country).typeCoupon : labelsForCountry(deal.country).typeDeal}
                      </span>
                      {expired && <span className="deal-expired-badge">{labelsForCountry(deal.country).expired}</span>}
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
                      <span className="deal-discount">{deal.discount}</span>
                    </div>
                    <h3 className="deal-title">{deal.title}</h3>
                    <p className="deal-desc">{deal.description}</p>
                    <dl className="deal-meta">
                      <div>
                        <dt>{labelsForCountry(deal.country).min}</dt>
                        <dd>{deal.min_purchase}</dd>
                      </div>
                      <div>
                        <dt>{labelsForCountry(deal.country).valid}</dt>
                        <dd>{deal.valid_until}</dd>
                      </div>
                      {deal.code && (
                        <div>
                          <dt>{labelsForCountry(deal.country).code}</dt>
                          <dd className="deal-code">{deal.code}</dd>
                        </div>
                      )}
                    </dl>
                    <div className="deal-actions">
                      {deal.code && !expired && (
                        <CopyCodeButton code={deal.code} label={deal.button_label} />
                      )}
                      <a
                        href={deal.affiliate_url}
                        target="_blank"
                        rel="nofollow sponsored noopener"
                        className={`deal-btn deal-btn--go${expired ? " deal-btn--disabled" : ""}`}
                        aria-disabled={expired}
                      >
                        {expired ? labelsForCountry(deal.country).expired : deal.code ? labelsForCountry(deal.country).promo : deal.button_label}
                      </a>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="dealstore-summary">
              <h3 className="dealstore-summary-h">{summaryHeading(country)}</h3>
              <ul className="dealstore-summary-list">
                {store.deals
                  .filter((d) => /항공|フライト|flight|hotel|ホテル|숙소|tour|ツアー|티켓|チケット|experience/i.test(d.title + d.description))
                  .sort((a, b) => a.rank - b.rank)
                  .slice(0, 8)
                  .map((d) => (
                    <li key={d.id}>
                      <a href={d.affiliate_url} target="_blank" rel="nofollow sponsored noopener">
                        {d.title}
                      </a>
                      <span className="dealstore-summary-disc">{d.discount}</span>
                    </li>
                  ))}
              </ul>
            </div>
          </section>
        );
      })}

      <section className="dealstore-faq">
        <h2>{activeCountry === "KR" ? "자주 묻는 질문" : activeCountry === "GLOBAL" ? "FAQ" : "よくある質問"}</h2>
        <details>
          <summary>{activeCountry === "KR" ? "쿠폰이 적용되지 않으면?" : activeCountry === "GLOBAL" ? "Coupon not applying?" : "クーポンが適用されない場合は？"}</summary>
          <p>{activeCountry === "KR" ? "프로모션 전용 페이지를 경유한 뒤 예약하세요. 최소 구매금액, 유효기간, 대상 상품을 확인하세요." : activeCountry === "GLOBAL" ? "Go through the promotion page first. Check min purchase, validity and eligible items." : "プロモーション専用ページを経由してから予約してください。最低購入額・有効期限・対象商品を確認してください。"}</p>
        </details>
        <details>
          <summary>{activeCountry === "KR" ? "여러 쿠폰을 동시에 사용할 수 있나요?" : activeCountry === "GLOBAL" ? "Can I use multiple coupons at once?" : "複数のクーポンを同時に使えますか？"}</summary>
          <p>{activeCountry === "KR" ? "예약 1건당 1개의 쿠폰만 적용됩니다. 할인액이 가장 큰 것을 사용하세요." : activeCountry === "GLOBAL" ? "Only one coupon per booking. Use the one with the biggest discount." : "予約1件につき1つのクーポンのみ適用可能です。最も割引額の大きいものをお使いください。"}</p>
        </details>
        <details>
          <summary>{activeCountry === "KR" ? "쿠폰 유효기간이 지나면?" : activeCountry === "GLOBAL" ? "Coupon expired?" : "クーポンの有効期限が切れたら？"}</summary>
          <p>{activeCountry === "KR" ? "만료된 쿠폰은 사용할 수 없습니다. 최신 쿠폰은 본 페이지에서 업데이트됩니다." : activeCountry === "GLOBAL" ? "Expired coupons cannot be used. Latest coupons are updated on this page." : "期限切れクーポンは使用できません。最新のクーポンは本ページで更新されます。"}</p>
        </details>
      </section>

      <nav className="foot-links" aria-label="関連リンク">
        <Link href="/">トップへ戻る</Link>
        <Link href="/blog">コラム</Link>
        <Link href="/pricing">料金プラン</Link>
      </nav>
    </main>
  );
}
