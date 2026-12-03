import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { COMPANY } from "@/lib/legal";
import { siteUrl } from "@/lib/site-url";

const BASE = siteUrl();

const DESCRIPTION =
  "韓国伝統・四柱推命の本格鑑定。生年月日から命式を計算し、恋愛・相性・仕事・金運・人生の流れを日本語レポート（PDF）で詳しく解説。四柱推命エンジンの命式計算に基づく鑑定を、決済後すぐにメールでお届けします。";

export const metadata: Metadata = {
  metadataBase: new URL(BASE),
  title: {
    default: "四柱推命◆ほしよみ堂の占い - 四柱推命、相性、運勢",
    template: "%s",
  },
  description: DESCRIPTION,
  applicationName: COMPANY.serviceName,
  keywords: [
    "四柱推命",
    "占い",
    "鑑定",
    "相性診断",
    "恋愛占い",
    "金運",
    "大運",
    "神殺",
    "命式",
    "韓国占い",
    "サジュ",
  ],
  alternates: { canonical: "/" },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
  },
  openGraph: {
    type: "website",
    locale: "ja_JP",
    url: BASE,
    siteName: COMPANY.serviceName,
    title: "四柱推命◆ほしよみ堂の占い - 四柱推命、相性、運勢",
    description: DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: "四柱推命◆ほしよみ堂の占い",
    description: DESCRIPTION,
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#F7F4EE",
};

/** Organization + WebSite 구조화 데이터 (검색 인용용) */
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${BASE}/#organization`,
      name: COMPANY.serviceName,
      legalName: COMPANY.operator,
      url: BASE,
      email: COMPANY.email,
      telephone: COMPANY.tel,
      address: {
        "@type": "PostalAddress",
        addressCountry: "KR",
        postalCode: COMPANY.postcode,
        streetAddress: COMPANY.address,
      },
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "customer support",
        email: COMPANY.email,
        telephone: COMPANY.tel,
        availableLanguage: ["ja", "ko"],
      },
    },
    {
      "@type": "WebSite",
      "@id": `${BASE}/#website`,
      url: BASE,
      name: COMPANY.serviceName,
      inLanguage: "ja",
      publisher: { "@id": `${BASE}/#organization` },
    },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ja">
      <head>
        <script
          type="application/ld+json"
          // 구조화 데이터는 서버에서 생성한 고정 문자열이다.
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
