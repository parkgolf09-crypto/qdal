/**
 * test-resend-attachment.ts — 실제 PDF 첨부 이메일 발송 테스트
 * 저장된 E2E 챕터로 saju-full PDF를 재생성해 Resend로 첨부 발송한다.
 * 실행: cd sajujp-site && npx tsx src/scripts/test-resend-attachment.ts
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { generateReportPdf } from "../lib/report-pdf";

async function main() {
  const env = readFileSync(".env.local", "utf8");
  for (const line of env.split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
  }
  const key = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM || "onboarding@resend.dev";

  // 저장된 E2E 챕터로 실제 PDF 재생성 (route와 동일 파이프라인)
  const jPath = join(process.cwd(), "e2e-out", "saju-full.json");
  if (!existsSync(jPath)) { console.log("e2e-out/saju-full.json 없음"); return; }
  const j = JSON.parse(readFileSync(jPath, "utf8"));
  const pdfBytes = await generateReportPdf({
    userName: "E2Eテスト太郎",
    productName: "フルパッケージ鑑定",
    templatePngPath: "/templates/starlit-hanji-destiny-a4-ddaac165-hq.webp",
    chapters: j.chapters.map((c: { chapterId: string; chapterTitle: string; content: string }) => ({
      id: c.chapterId, title: c.chapterTitle, content: c.content,
    })),
    pillarsText: "年柱: 庚午\n月柱: 壬午\n日柱: 辛亥\n時柱: 乙未",
    birthText: "1990年6月15日生まれ女性",
  });
  // PDF 저장 (구조 검증 스크립트에서 재사용)
  writeFileSync(join(process.cwd(), "e2e-out", "saju-full.pdf"), pdfBytes);
  console.log("PDF 재생성:", Math.round(pdfBytes.length / 1024), "KB → e2e-out/saju-full.pdf");

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: `"四柱推命◆ほしよみ堂の占い" <${from}>`,
      to: "onboarding@resend.dev",
      subject: "【四柱推命◆ほしよみ堂の占い】フルパッケージ鑑定 鑑定レポート（E2E添付テスト）",
      text: "E2Eテスト太郎 様\n\n「フルパッケージ鑑定」の鑑定レポートを添付しております。\n\n四柱推命◆ほしよみ堂の占い",
      attachments: [{ filename: "saju-report-20260913.pdf", content: Buffer.from(pdfBytes).toString("base64") }],
    }),
  });
  console.log("Resend 상태:", res.status);
  const r = await res.json();
  console.log("응답:", JSON.stringify(r).slice(0, 200));
}
main().catch((e) => { console.error(e); process.exit(1); });
