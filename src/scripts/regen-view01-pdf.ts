/**
 * regen-view01-pdf.ts — 저장된 챕터(HTML)로 VIEW01 PDF 재생성 (GPT API 호출 0회)
 *
 * view01-full.html에서 20챕터를 파싱해 새 report-pdf 엔진으로 다시 조립한다.
 * 실행: cd sajujp-site && npx tsx src/scripts/regen-view01-pdf.ts
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { generateReportPdf } from "../lib/report-pdf";

interface SavedChapter { chapterId: string; chapterTitle: string; content: string }

function extractChapters(html: string): SavedChapter[] {
  const out: SavedChapter[] = [];
  const re = /<h2>([^<]+)<\/h2><pre>([\s\S]*?)<\/pre>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    let content = m[2];
    // HTML 엔티티 복원 (리터럴 문자 사용 — regex 이스케이프 문제 회피)
    content = content.split("&lt;").join("<").split("&gt;").join(">").split("&amp;").join("&");
    out.push({ chapterId: String(out.length + 1), chapterTitle: m[1].trim(), content: content.trim() });
  }
  return out;
}

async function main() {
  const htmlPath = join(process.cwd(), "view01-full.html");
  if (!existsSync(htmlPath)) {
    console.error("view01-full.html not found");
    process.exit(1);
  }
  const html = readFileSync(htmlPath, "utf8");
  const chapters = extractChapters(html);
  console.log(`chapters parsed: ${chapters.length}`);
  if (chapters.length < 20) {
    console.error("expected >= 20 chapters, got " + chapters.length);
    process.exit(1);
  }

  // 1990-06-15 14:00 남 — 이전 세션에서 저장된 실제 주문 데이터와 동일 값
  const birthText = "1990年6月15日生まれ（14時）・男性";
  const pillarsText = [
    "年柱: 乙巳（きのと・み）",
    "月柱: 戊寅（つちのえ・とら）",
    "日柱: 庚午（かのえ・うま）",
    "時柱: 己卯（つちのと・う）",
    "",
    "空亡（うんそう）: 戌（いぬ）・亥（い）",
  ].join("\n");

  const pdfBytes = await generateReportPdf({
    userName: "김태광",
    productName: "四柱推命鑑定レポート（ライト）",
    templatePngPath: "/templates/direct-truth-saju-a4-65d097c2-hq.webp",
    chapters: chapters.map((c) => ({ id: c.chapterId, title: c.chapterTitle, content: c.content })),
    pillarsText,
    birthText,
    orderId: "SJ-20260915-VIEW01",
  });

  const outPath = join(process.cwd(), "view01-report-v2.pdf");
  writeFileSync(outPath, pdfBytes);
  console.log(`written: ${outPath} (${Math.round(pdfBytes.length / 1024)}KB)`);
}
main().catch((e) => { console.error(e); process.exit(1); });
