/** @type {import('next').NextConfig} */
const isDev = process.env.NODE_ENV === "development";

const nextConfig = {
  // ⚠️ dev와 build가 .next 폴더를 공유하면 청크 파일이 서로 지워져
  // "Cannot find module './161.js'" 류의 서버 에러가 난다.
  // → dev는 .next-dev, 프로덕션 build/start는 .next를 사용하도록 분리.
  distDir: isDev ? ".next-dev" : ".next",
  reactStrictMode: true,
  images: { unoptimized: true },
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: false },
  poweredByHeader: false,
  // 미디어 자산은 파일명이 고정이라 30일 캐시 + 백그라운드 재검증.
  // (재방문·슬라이드 전환에서 TTFB/LCP 가 네트워크에 묶이지 않게 한다)
  async headers() {
    const cache = [
      {
        key: "Cache-Control",
        value: "public, max-age=2592000, stale-while-revalidate=86400",
      },
    ];
    const html = [
      {
        // CDN/edge TTFB: 정적 랜딩은 s-maxage 로 캐시하고, 배포 시 즉시 무효화된다.
        // 브라우저는 매번 재검증해 가격·법무 문구 변경이 바로 반영되게 한다.
        key: "Cache-Control",
        value: "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
      },
    ];
    return [
      { source: "/", headers: html },
      { source: "/landing.html", headers: html },
      { source: "/media/:path*", headers: cache },
      { source: "/templates/:path*", headers: cache },
    ];
  },
};

export default nextConfig;
