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
  async rewrites() {
    return {
      beforeFiles: [{ source: "/", destination: "/landing.html" }],
      afterFiles: [],
      fallback: [],
    };
  },
};

export default nextConfig;
