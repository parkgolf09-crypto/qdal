import Link from "next/link";
import { PRODUCTS } from "../../lib/catalog";
import PaymentTrust from "../../components/PaymentTrust";

const lowest = Math.min(...PRODUCTS.map((p) => p.price));
const highest = Math.max(...PRODUCTS.map((p) => p.price));
const yen = (n: number) => "¥" + n.toLocaleString("en-US");

/** 主力プランだけを面で持ち上げる（全カードを同じ強さにしない） */
const FEATURED = "saju-standard";

const FOOT_LINKS = [
  { href: "/terms", label: "利用規約" },
  { href: "/privacy", label: "個人情報処理方針" },
  { href: "/refunds", label: "返金ポリシー" },
  { href: "/tokushoho", label: "特定商取引法表記" },
  { href: "/support", label: "カスタマーセンター" },
];

/**
 * 2026-10-12: 설명문의 가격을 catalog.ts에서 계산한다.
 * (수정 전에는 "ライト¥3,800〜"로 하드코딩되어 실제 판매가(¥4,480)와 달랐다 —
 *  검색 결과·결제 승인 심사에서 가격 불일치는 감점 요인이다)
 */
export const metadata = {
  title: "料金プラン | 四柱推命◆ほしよみ堂の占い",
  description: `四柱推命鑑定の料金プラン一覧。${yen(lowest)}〜${yen(highest)}。お支払い方法は購入ページに表示されます。表示価格は税込です。`,
  alternates: { canonical: "/pricing" },
};

/** 검색엔진용 상품 구조화 데이터 (가격은 catalog.ts 단일 출처) */
const productJsonLd = {
  "@context": "https://schema.org",
  "@type": "ItemList",
  itemListElement: PRODUCTS.map((p, i) => ({
    "@type": "ListItem",
    position: i + 1,
    item: {
      "@type": "Product",
      name: p.name,
      description: p.desc,
      brand: { "@type": "Brand", name: "四柱推命◆ほしよみ堂の占い" },
      offers: {
        "@type": "Offer",
        price: p.price,
        priceCurrency: "JPY",
        availability: "https://schema.org/InStock",
      },
    },
  })),
};

export default function PricingPage() {
  return (
    <main className="page">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
      />

      <header>
        <h1 className="page-h">料金プラン</h1>
        <p className="page-lead">
          韓国伝統・四柱推命の命式計算にもとづく鑑定レポート。全プランPDF付きで、
          決済完了後、通常5〜15分でメールでお届けします。表示価格は税込・追加料金なしです。
        </p>
      </header>

      <div>
        {PRODUCTS.map((p) => {
          const featured = p.id === FEATURED;
          return (
            <section key={p.id} className={`plan${featured ? " is-featured" : ""}`}>
              {p.badge && (
                <p className="plan-tag">
                  <span className="seal" aria-hidden="true">
                    命
                  </span>
                  {p.badge}
                </p>
              )}
              <h2 className="plan-name">{p.name}</h2>
              <p className="plan-desc">{p.desc}</p>
              <p className="plan-price">
                <span className="plan-now">{yen(p.price)}</span>
                <span className="plan-tax">（税込）</span>
              </p>
              <ul className="plan-feat">
                {p.features.slice(0, featured ? 5 : 4).map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
              <Link href={`/product/${p.id}`} className="btn">
                このプランを選ぶ
              </Link>
            </section>
          );
        })}
      </div>

      <div style={{ marginTop: 32 }}>
        <p className="meta">
          お支払い方法は購入ページに表示される決済方法に限ります。表示価格はすべて税込・追加料金なしです。
        </p>
        <PaymentTrust />
        <p className="meta" style={{ marginTop: 8 }}>
          表示価格はすべて税込です。決済完了後、通常5〜15分でPDFをメール送付します。
        </p>
      </div>

      <nav className="foot-links">
        {FOOT_LINKS.map((l) => (
          <Link key={l.href} href={l.href}>
            {l.label}
          </Link>
        ))}
      </nav>
    </main>
  );
}
