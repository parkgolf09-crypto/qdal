/**
 * regen-view01-pdf.ts — 저장된 챕터(HTML)로 VIEW01 PDF 재생성 (GPT API 호출 0회)
 *
 * view01-full.html에서 20챕터를 파싱해 새 report-pdf 엔진으로 다시 조립한다.
 * 실행: cd sajujp-site && npx tsx src/scripts/regen-view01-pdf.ts
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { generateReportPdf } from "../lib/report-pdf";
import { calculateSaju } from "../engine/saju-engine";

// 간지 한자 → 일본어 읽기 (엔진은 한국어 읽기를 저장하므로 표시용으로 변환)
const STEM_JA: Record<string, string> = {
  甲: "きのえ", 乙: "きのと", 丙: "ひのえ", 丁: "ひのと", 戊: "つちのえ",
  己: "つちのと", 庚: "かのえ", 辛: "かのと", 壬: "みずのえ", 癸: "みずのと",
};
const BRANCH_JA: Record<string, string> = {
  子: "ね", 丑: "うし", 寅: "とら", 卯: "う", 辰: "たつ", 巳: "み",
  午: "うま", 未: "ひつじ", 申: "さる", 酉: "とり", 戌: "いぬ", 亥: "い",
};
// 엔진의 공망은 한국어 지지명으로 반환 → 한자 표기로 변환
const BRANCH_HAN: Record<string, string> = {
  자: "子", 축: "丑", 인: "寅", 묘: "卯", 진: "辰", 사: "巳",
  오: "午", 미: "未", 신: "申", 유: "酉", 술: "戌", 해: "亥",
};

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

  // 1990-06-15 14:00 남 — 명식은 저장 HTML의 표와 동일하게, 엔진으로 직접 계산해 일치 보장
  // (이전 버전은 표지에 잘못 하드코딩된 기둥을 써서 본문 명식표와 불일치했다)
  const saju = calculateSaju(1990, 6, 15, 14, "남");
  const birthText = "1990年6月15日生まれ（14時）・男性";
  const pillarJa = (label: string, p: typeof saju.yearPillar) =>
    `${label}: ${p.stem.han}${p.branch.han}（${STEM_JA[p.stem.han] ?? p.stem.kor}・${BRANCH_JA[p.branch.han] ?? p.branch.kor}）`;
  const pillarsText = [
    pillarJa("年柱", saju.yearPillar),
    pillarJa("月柱", saju.monthPillar),
    pillarJa("日柱", saju.dayPillar),
    saju.hourPillar ? pillarJa("時柱", saju.hourPillar) : "時柱: （時間不明）",
    "",
    `空亡（うんそう）: ${saju.voidBranches.map((b) => BRANCH_HAN[b] ?? b).join("・")}`,
  ].join("\n");
  console.log("pillars (engine):", pillarsText.split("\n").slice(0, 4).join(" / "));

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
