/** 저장된 zero-api JSON 1개를 실제 발행용 렌더러로 PDF 재조립 (GPT 0회, 분량 보강 없음).
 *  실행: npx tsx src/scripts/render-one-product-pdf.ts <productId>   예: saju-light
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { PDFDocument } from "pdf-lib";
import { generateReportPdf } from "../lib/report-pdf";
import { sanitizeForPDF } from "../lib/report-pipeline-sanitize";
import { calculateSaju, calcYearlyLuckRange } from "../engine/saju-engine";
import { selectYongSin } from "../engine/yong-sin-calculator";
import type { ZeroApiChapter } from "../lib/zero-api-content";

const productId = process.argv[2] ?? "saju-light";
const TITLES: Record<string, { title: string; template: string }> = {
  "saju-light": { title: "ライト四柱推命・核心鑑定", template: "direct-truth-saju" },
};
const meta = TITLES[productId] ?? { title: productId, template: "" };
const srcPath = join(process.cwd(), "e2e-out", "zero-api-products", "json", `${productId}.json`);
if (!existsSync(srcPath)) { console.error(`missing ${srcPath}`); process.exit(1); }
const source = JSON.parse(readFileSync(srcPath, "utf8")) as { chapters: ZeroApiChapter[] };

async function main() {
  // rebuild-all-product-pdfs와 동일한 명식 사실 (1990-06-15 14시 여)
  const saju = calculateSaju(1990, 6, 15, 14, "여");
  const elementHan: Record<string, string> = { 목: "木", 화: "火", 토: "土", 금: "金", 수: "水" };
  const tenGodJa: Record<string, string> = {
    비견: "比肩", 겁재: "劫財", 식신: "食神", 상관: "傷官", 편재: "偏財", 정재: "正財",
    편관: "偏官", 정관: "正官", 편인: "偏印", 정인: "印綬",
  };
  const ageNow = new Date().getFullYear() - 1990;
  const currentLuck = saju.majorLuck.find((d) => d.startAge <= ageNow && ageNow <= d.endAge) ?? null;
  // 用神은 하드코딩하지 않고 엔진이 계산한 값을 그대로 쓴다(이전에는 "—"로 비어 있었다).
  const yongSinHan: Record<string, string> = { 목: "木", 화: "火", 토: "土", 금: "金", 수: "水" };
  const yongSin = selectYongSin({
    yearPillar: saju.yearPillar, monthPillar: saju.monthPillar, dayPillar: saju.dayPillar,
    hourPillar: saju.hourPillar, gender: "여",
  });
  const meishiki = {
    dayMaster: `${saju.dayMaster.han}（${elementHan[saju.dayMaster.element] ?? ""}）`,
    usefulGod: yongSinHan[yongSin.yongSin] ?? "木",
    pillars: [
      { label: "年柱", p: saju.yearPillar, tg: saju.tenGods.yearStem, stage: saju.twelveStages.year, nayin: saju.nayin.year },
      { label: "月柱", p: saju.monthPillar, tg: saju.tenGods.monthStem, stage: saju.twelveStages.month, nayin: saju.nayin.month },
      { label: "日柱", p: saju.dayPillar, tg: null, stage: saju.twelveStages.day, nayin: saju.nayin.day },
      ...(saju.hourPillar && saju.tenGods.hourStem && saju.twelveStages.hour && saju.nayin.hour
        ? [{ label: "時柱", p: saju.hourPillar, tg: saju.tenGods.hourStem, stage: saju.twelveStages.hour, nayin: saju.nayin.hour }] : []),
    ].map((x) => ({ label: x.label, pair: `${x.p.stem.han}${x.p.branch.han}`, tenGod: x.tg ? (tenGodJa[x.tg.name] ?? x.tg.name) : "日主", stage: x.stage.stage, nayin: x.nayin.label })),
    elements: (["목", "화", "토", "금", "수"] as const).map((k) => ({ kanji: elementHan[k], count: saju.elementCount[k] })),
    currentDaeyun: currentLuck ? { ageRange: `${currentLuck.startAge}〜${currentLuck.endAge}歳`, pillarHan: `${currentLuck.pillar.stem.han}${currentLuck.pillar.branch.han}`, tenGod: tenGodJa[currentLuck.tenGod.name] ?? currentLuck.tenGod.name } : null,
  };
  const line = (label: string, p: NonNullable<typeof saju.yearPillar>) => `${label}: ${p.stem.han}${p.branch.han}`;
  const pillarsText = [line("年柱", saju.yearPillar), line("月柱", saju.monthPillar), line("日柱", saju.dayPillar), saju.hourPillar ? line("時柱", saju.hourPillar) : "時柱: （時間不明）"].join("\n");
  const pdf = await generateReportPdf({
    userName: "お客様",
    productName: meta.title,
    templatePngPath: `/templates/${meta.template}`,
    chapters: source.chapters.map((c, i) => ({ id: c.chapterId ?? String(i + 1), title: sanitizeForPDF(c.chapterTitle), content: sanitizeForPDF(c.content) })),
    pillarsText,
    birthText: "1990年6月15日生まれ女性",
    meishiki,
    orderId: `render-one-${productId}`,
  });
  const doc = await PDFDocument.load(pdf);
  const out = join(process.cwd(), "e2e-out", `inspect-${productId}.pdf`);
  writeFileSync(out, pdf);
  console.log(JSON.stringify({ out, pages: doc.getPageCount(), bytes: pdf.length, chapters: source.chapters.length }));
}
main().catch((e) => { console.error(e); process.exit(1); });
