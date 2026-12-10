import type { Metadata } from "next";
import deals from "@/../affiliate-data/dealstore-data.json";
import DealstoreClient from "@/components/DealstoreClient";

const BASE = process.env.NEXT_PUBLIC_SITE_URL || "https://sajujp.com";

export const metadata: Metadata = {
  title: "クーポン・割引コードまとめ | 四柱推命◆ほしよみ堂",
  description:
    "日本・韓国・グローバル向けの旅行・ホテル・ツアー・ショッピングの最新クーポンと割引コードを国別にまとめました。",
  alternates: { canonical: "/dealstore" },
  openGraph: {
    type: "website",
    locale: "ja_JP",
    url: `${BASE}/dealstore`,
    title: "クーポン・割引コードまとめ",
    description:
      "日本・韓国・グローバル向けの旅行・ホテル・ツアー・ショッピングの最新クーポンと割引コードを国別にまとめました。",
  },
  twitter: {
    card: "summary",
    title: "クーポン・割引コードまとめ",
    description:
      "日本・韓国・グローバル向けの旅行・ホテル・ツアー・ショッピングの最新クーポンと割引コードを国別にまとめました。",
  },
};

export default function DealstorePage() {
  const stores = deals.stores as any;
  return <DealstoreClient stores={stores} />;
}
