// @ts-nocheck
/**
 * rebuild-premium-pdf.ts — 저장된 premium JSON으로 최종 PDF 재조립 (GPT API 0회)
 * ## 마크다운 제거 + report-pdf 엔진으로 재렌더. 실행: npx tsx src/scripts/rebuild-premium-pdf.ts
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { generateReportPdf } from "../lib/report-pdf";

async function main() {
const d = JSON.parse(readFileSync(join(process.cwd(), "e2e-out/saju-premium.json"), "utf8"));
// 파이프라인과 동일한 sanitize 적용 (rebuild가 실제 발행물과 같아지도록)
const { sanitizeChapterTextForTest } = await import("../lib/report-pipeline-sanitize");
const chapters = d.chapters.map((c: { chapterTitle: string; content: string }, i: number) => ({
  id: String(i + 1),
  title: c.chapterTitle,
  content: sanitizeChapterTextForTest(c.content),
}));
const pdf = await generateReportPdf({
  userName: "E2Eテスト太郎",
  productName: "プレミアム四柱鑑定（30章構成・約200ページ）",
  templatePngPath: "/templates/midnight-jade-archive-a4.webp",
  chapters,
  pillarsText: "年柱: 庚午\n月柱: 壬午\n日柱: 辛亥\n時柱: 乙未",
  birthText: "1990年6月15日生まれ女性",
  orderId: "SJ-PREMIUM-200P",
});
writeFileSync(join(process.cwd(), "e2e-out/saju-premium-final.pdf"), pdf);
console.log("written e2e-out/saju-premium-final.pdf", Math.round(pdf.length / 1024), "KB");
}
main().catch((e: unknown) => { console.error(e); process.exit(1); });
