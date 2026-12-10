import type { Metadata } from "next";
import deals from "@/../affiliate-data/dealstore-data.json";
import NicheDealClient from "@/components/NicheDealClient";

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

type Store = { title: string; subtitle: string; updated: string; categories: string[]; deals: Deal[] };

const allStores = deals.stores as Record<string, Store>;

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9가-힣]+/g, "-")
    .replace(/^-|-$/g, "");
}

const platformBySlug = new Map<string, string>();
Object.values(allStores).forEach((s) =>
  s.deals.forEach((d) => platformBySlug.set(slugify(d.platform), d.platform))
);

export function generateStaticParams() {
  return [...platformBySlug.keys()].map((slug) => ({ slug }));
}

function dealsForPlatform(platform: string): Deal[] {
  const out: Deal[] = [];
  Object.values(allStores).forEach((s) => {
    s.deals.forEach((d) => {
      if (d.platform === platform) out.push(d);
    });
  });
  const seen = new Set<string>();
  return out.filter((d) => (seen.has(d.id) ? false : (seen.add(d.id), true)));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const platform = platformBySlug.get(slug);
  const title = platform
    ? `${platform} Coupons & Deals | 四柱推命◆ほしよみ堂`
    : "Coupons & Deals | 四柱推命◆ほしよみ堂";
  const description = platform
    ? `Latest ${platform} discount codes, coupons and promotions for travel, hotels, tours and shopping.`
    : "Latest discount codes and coupons for travel, hotels, tours and shopping.";
  return {
    title,
    description,
    alternates: { canonical: `/dealstore/${slug}` },
    openGraph: {
      type: "website",
      title,
      description,
      url: `/dealstore/${slug}`,
    },
    twitter: {
      card: "summary",
      title,
      description,
    },
  };
}

export default async function NicheDealPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const platform = platformBySlug.get(slug);
  if (!platform) {
    return (
      <main className="page legal dealstore">
        <h1 className="page-h">페이지를 찾을 수 없습니다</h1>
        <p className="page-lead">
          <a href="/dealstore">쿠폰 목록으로 돌아가기</a>
        </p>
      </main>
    );
  }
  const platformDeals = dealsForPlatform(platform);
  const updated = Object.values(allStores)[0]?.updated ?? "";

  return <NicheDealClient platform={platform} deals={platformDeals} updated={updated} />;
}
