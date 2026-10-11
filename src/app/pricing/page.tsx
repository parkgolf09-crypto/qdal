import Link from "next/link";
import { PRODUCTS } from "../../lib/catalog";
import PaymentTrust from "../../components/PaymentTrust";

const lowest = Math.min(...PRODUCTS.map((p) => p.price));
const highest = Math.max(...PRODUCTS.map((p) => p.price));
const yen = (n: number) => "¥" + n.toLocaleString("en-US");

/**
 * 2026-10-12: 설명문의 가격을 catalog.ts에서 계산한다.
 * (수정 전에는 "ライト¥3,800〜"로 하드코딩되어 실제 판매가(¥4,480)와 달랐다 —
 *  검색 결과·결제 승인 심사에서 가격 불일치는 감점 요인이다)
 */
export const metadata = {
  title: "料金プラン | 四柱推命◆ほしよみ堂の占い",
  description: `四柱推命鑑定の料金プラン一覧。${yen(lowest)}〜${yen(highest)}。クレジットカード・PayPay・コンビニ決済・あと払いに対応。表示価格は税込です。`,
  alternates: { canonical: "/pricing" },
};

/** 검색·AI 답변엔진용 상품 구조화 데이터 (가격은 catalog.ts 단일 출처) */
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
    <main
      style={{
        maxWidth: 480,
        margin: "0 auto",
        padding: "28px 20px 60px",
        fontFamily:
          '"Hiragino Kaku Gothic ProN", "Hiragino Sans", "Yu Gothic", Meiryo, sans-serif',
        background: "#fff",
        minHeight: "100vh",
      }}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
      />
      <h1 style={{ fontSize: 24, fontWeight: 800, marginBottom: 10 }}>料金プラン</h1>
      <p style={{ fontSize: 14, color: "#555", lineHeight: 1.8, marginBottom: 24 }}>
        韓国伝統・四柱推命の本格鑑定。全プランPDFレポート付き（メールでお届け）。
        表示価格は税込です。
      </p>
      {PRODUCTS.map((p) => (
        <section
          key={p.id}
          style={{
            border: "1px solid #E5E5E5",
            borderRadius: 14,
            padding: "18px 16px",
            marginBottom: 14,
          }}
        >
          {p.badge && (
            <span
              style={{
                display: "inline-block",
                background: "#111",
                color: "#fff",
                fontSize: 11,
                padding: "3px 8px",
                borderRadius: 999,
                marginBottom: 8,
              }}
            >
              {p.badge}
            </span>
          )}
          <h2 style={{ fontSize: 17, fontWeight: 800, margin: "2px 0 4px" }}>{p.name}</h2>
          <p style={{ fontSize: 13, color: "#666", margin: "0 0 10px" }}>{p.desc}</p>
          <p style={{ margin: "0 0 12px" }}>
            <span
              style={{
                textDecoration: "line-through",
                color: "#aaa",
                fontSize: 13,
                marginRight: 8,
              }}
            >
              {yen(p.orig)}
            </span>
            <span style={{ fontSize: 22, fontWeight: 800 }}>{yen(p.price)}</span>
            <span style={{ color: "#D64545", fontSize: 12, marginLeft: 8 }}>
              {p.discount}% OFF
            </span>
          </p>
          <ul style={{ paddingLeft: 18, margin: "0 0 14px" }}>
            {p.features.slice(0, 4).map((f, i) => (
              <li key={i} style={{ fontSize: 13, color: "#444", lineHeight: 1.7 }}>
                {f}
              </li>
            ))}
          </ul>
          <Link
            href={`/product/${p.id}`}
            style={{
              display: "block",
              textAlign: "center",
              background: "#111",
              color: "#fff",
              borderRadius: 10,
              padding: "12px 0",
              fontSize: 14,
              fontWeight: 700,
              textDecoration: "none",
            }}
          >
            このプランを選ぶ
          </Link>
        </section>
      ))}
      <p style={{ marginTop: 28, fontSize: 13, color: "#888" }}>
        お支払い：クレジットカード（VISA/MasterCard/JCB）・PayPay・コンビニ決済・あと払い（Paidy）（KOMOJU決済）
      </p>
      <PaymentTrust />
      <p style={{ fontSize: 12, color: "#aaa" }}>表示価格はすべて税込です。</p>
      <p style={{ fontSize: 13, color: "#888" }}>
        <Link href="/terms" style={{ color: "#555" }}>利用規約</Link>
        　
        <Link href="/privacy" style={{ color: "#555" }}>個人情報処理方針</Link>
        　
        <Link href="/refunds" style={{ color: "#555" }}>返金ポリシー</Link>
        　
        <Link href="/tokushoho" style={{ color: "#555" }}>特定商取引法表記</Link>
      </p>
    </main>
  );
}
