# sajujp pdf-service — Cloud Run 배포 이미지
# 빌드 컨텍스트: sajujp-site 루트 (Dockerfile은 pdf-service/ 안)
#   docker build -f pdf-service/Dockerfile -t sajujp-pdf-service .
FROM node:20-slim

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080

# 서비스 의존성만 설치 (pdf-lib/fontkit/nodemailer/tsx)
COPY pdf-service/package.json ./package.json
RUN npm install --omit=dev --no-audit --no-fund

# 공유 라이브러리 — src/lib의 실제 파일을 그대로 사용 (로직 단일 소스 유지)
COPY src/lib/report-pdf.ts src/lib/report-pipeline-sanitize.ts src/lib/report-cleaning.ts src/lib/report-content-dedupe.ts src/lib/template-manifest.json src/lib/mailer.ts ./src/lib/
COPY pdf-service/server.ts ./pdf-service/server.ts

# 템플릿·폰트는 Workers 사이트의 public 자산을 HTTP로 읽는다 (report-pdf.ts assetOrigin)
ENV SITE_ASSET_ORIGIN=https://sajujp-site.japansaju.workers.dev

EXPOSE 8080
CMD ["npx", "tsx", "pdf-service/server.ts"]
