import { getAllPosts } from "@/lib/blog";
import { PRODUCTS, isSellableProduct } from "@/lib/catalog";
import { COMPANY } from "@/lib/legal";
import { siteUrl } from "@/lib/site-url";

export const runtime = "nodejs";
// 콘텐츠는 배포 시점 기준 — 블로그 글(fs 로드)을 포함하려면 빌드 타임 프리렌더가 필요
export const dynamic = "force-static";

/**
 * /llms.txt — LLM(생성형 검색)용 사이트 요약 (AEO/GEO).
 *
 * ChatGPT·Perplexity 등이 사이트를 인용할 때 사실(서비스 개요·상품·가격·문의)을
 * 한 번에 읽도록 정리한 표준 파일. 가격은 catalog.ts에서 생성하므로 랜딩과 어긋나지 않는다.
 */
const BASE = siteUrl();
const yen = (n: number) => `¥${n.toLocaleString("en-US")}`;

export function GET() {
  const items = PRODUCTS.filter((p) => isSellableProduct(p.id))
    .map(
      (p) =>
        `- ${p.name} (${BASE}/product/${p.id}): ${p.desc}. 가격 ${yen(p.price)}（税込）. ` +
        `포함: ${p.features.slice(0, 4).join(" / ")}`
    )
    .join("\n");

  const posts = getAllPosts();
  const postLines = posts.length
    ? posts
        .slice(0, 10)
        .map((p) => `- ${p.title} (${BASE}/blog/${p.slug}): ${p.description}`)
        .join("\n")
    : "- （記事準備中）";

  const body = `# ${COMPANY.serviceName}

> 韓国伝統の四柱推命（しちゅうすいめい）鑑定サービス。生年月日から命式を計算し、
> 四柱原局・十星・十二運星・五行・大運・神殺・格局の命式計算に基づいて
> 日本語の鑑定レポート（PDF）を発行する。日本のお客様向けに日本語で提供。

## サービス概要
- 名称: ${COMPANY.serviceName}
- 運営: ${COMPANY.operator}（代表 ${COMPANY.ceo}）
- 言語: 日本語（お客様向けUI・鑑定文・PDFすべて日本語）
- 提供内容: 四柱推命鑑定レポート（PDF、メール送付）
- 提供方法: Web上で生年月日・出生時刻・性別を入力 → 決済 → レポート生成（通常5〜15分、混雑時は最大24時間）
- お支払い: PayPal（クレジットカード）。その他の決済方法は順次追加予定。
- お問い合わせ: ${COMPANY.email}
- 表示価格: すべて税込（JPY）

## 商品と料金
${items}

## 主要ページ
- トップ: ${BASE}/
- 料金プラン: ${BASE}/pricing
- 利用規約: ${BASE}/terms
- 個人情報処理方針: ${BASE}/privacy
- 返金ポリシー: ${BASE}/refunds
- 特定商取引法に基づく表記: ${BASE}/tokushoho
- カスタマーセンター（お問い合わせフォーム）: ${BASE}/support
- ブログ（四柱推命コラム）: ${BASE}/blog
- RSSフィード: ${BASE}/blog/feed.xml

## コラム記事（${posts.length}件）
${postLines}

## 注意
- 鑑定結果は伝統命理学と統計に基づく参考情報であり、医学的・法的助言ではありません。
- 決済情報は決済代行（KOMOJU・PayPal）が処理し、当サービスは保存しません。
`;

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
