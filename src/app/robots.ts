import type { MetadataRoute } from "next";

/**
 * robots.ts — 검색엔진 + AI 답변 엔진(AEO/GEO) 크롤러를 명시적으로 허용한다.
 *
 * 2026-10-12: 생성형 검색(ChatGPT Search·Perplexity·Google AI Overview)에서
 * 사주/占い 질의에 인용되려면 AI 크롤러의 접근이 필요하다. 기본적으로 모두 허용하고,
 * 개인정보·결제 흐름(API·result·payment)만 차단한다.
 */
import { siteUrl } from "@/lib/site-url";

const BASE = siteUrl();

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        // 일반 검색엔진
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/result", "/payment/", "/payment"],
      },
      // 생성형 검색·답변 엔진 (AEO/GEO 제안 노출용)
      { userAgent: "GPTBot", allow: "/", disallow: ["/api/", "/result", "/payment/"] },
      { userAgent: "OAI-SearchBot", allow: "/", disallow: ["/api/", "/result", "/payment/"] },
      { userAgent: "ChatGPT-User", allow: "/", disallow: ["/api/", "/result", "/payment/"] },
      { userAgent: "PerplexityBot", allow: "/", disallow: ["/api/", "/result", "/payment/"] },
      { userAgent: "Perplexity-User", allow: "/", disallow: ["/api/", "/result", "/payment/"] },
      { userAgent: "ClaudeBot", allow: "/", disallow: ["/api/", "/result", "/payment/"] },
      { userAgent: "Claude-User", allow: "/", disallow: ["/api/", "/result", "/payment/"] },
      { userAgent: "anthropic-ai", allow: "/", disallow: ["/api/", "/result", "/payment/"] },
      { userAgent: "Google-Extended", allow: "/", disallow: ["/api/", "/result", "/payment/"] },
      { userAgent: "Applebot-Extended", allow: "/", disallow: ["/api/", "/result", "/payment/"] },
      { userAgent: "Bytespider", allow: "/", disallow: ["/api/", "/result", "/payment/"] },
      // 결제·리포트 화면은 어떤 봇에게도 노출하지 않는다.
      { userAgent: "*", disallow: ["/payment/", "/result"] },
    ],
    sitemap: `${BASE}/sitemap.xml`,
    host: BASE,
  };
}
