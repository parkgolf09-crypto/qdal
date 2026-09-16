// @ts-nocheck
/**
 * rebuild-premium-pdf.ts — 저장된 premium JSON으로 최종 PDF 재조립 (GPT API 0회)
 * ## 마크다운 제거 + report-pdf 엔진으로 재렌더. 실행: npx tsx src/scripts/rebuild-premium-pdf.ts
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { generateReportPdf } from "../lib/report-pdf";
import { calculateSaju } from "../engine/saju-engine";
import { selectYongSin, judgeDayMasterStrength } from "../engine/yong-sin-calculator";
import { buildPdfEngineNarrative } from "../lib/personal-summary";

async function main() {
const d = JSON.parse(readFileSync(join(process.cwd(), "e2e-out/saju-premium.json"), "utf8"));
// 파이프라인과 동일한 sanitize 적용 (rebuild가 실제 발행물과 같아지도록)
const { sanitizeChapterTextForTest } = await import("../lib/report-pipeline-sanitize");
const rawChapters = d.chapters.map((c: { chapterTitle: string; content: string }, i: number) => ({
  id: String(i + 1),
  title: c.chapterTitle.replace(/[貴贵]人/g, "援助者"),
  content: sanitizeChapterTextForTest(c.content),
}));
// Zero-API customer rebuild: remove exact long sentence reuse across later chapters.
// Short headings and common labels are retained; only repeated 25+ character sentences are deduplicated.
const seenSentences = new Set<string>();
const chapters = rawChapters.map((chapter: { id: string; title: string; content: string }) => ({
  ...chapter,
  content: chapter.content
    .split(/(?<=[。！？])/)
    .filter((sentence: string) => {
      const key = sentence.replace(/\s+/g, " ").trim();
      if (key.length < 25) return true;
      if (seenSentences.has(key)) return false;
      seenSentences.add(key);
      return true;
    })
    .join("")
    .trim(),
}));
const gender = "여" as const;
const saju = calculateSaju(1990, 6, 15, 14, gender);
const pillarInput = { yearPillar: saju.yearPillar, monthPillar: saju.monthPillar, dayPillar: saju.dayPillar, hourPillar: saju.hourPillar, gender };
const yongSin = selectYongSin(pillarInput);
const strength = judgeDayMasterStrength(pillarInput);
const pillarsText = [saju.yearPillar, saju.monthPillar, saju.dayPillar, saju.hourPillar]
  .map((p, i) => `${["年柱", "月柱", "日柱", "時柱"][i]}: ${p?.stem.han ?? ""}${p?.branch.han ?? ""}`).join("\n")
  + `\n日干: ${saju.dayMaster.han}`
  + `\n用神: ${yongSin.yongSinHan}　格局: 特別格なし`
  + "\n五行: 命式表と本文の強弱分析で確認";
const engineNarrative = buildPdfEngineNarrative({ saju, yongSin, strength, userName: "お客様", gender });
const tenGodJa: Record<string, string> = { 비견: "比肩", 겁재: "劫財", 식신: "食神", 상관: "傷官", 편재: "偏財", 정재: "正財", 편관: "偏官", 정관: "正官", 편인: "偏印", 정인: "印綬" };
const elementJa: Record<string, string> = { 목: "木", 화: "火", 토: "土", 금: "金", 수: "水" };
const ageNow = new Date().getFullYear() - (saju.solarDate?.year ?? saju.lunarDate.year);
const currentLuck = saju.majorLuck.find((d) => d.startAge <= ageNow && ageNow <= d.endAge) ?? null;
const meishiki = {
  dayMaster: `${saju.dayMaster.han}（${elementJa[saju.dayMaster.element]}）`,
  usefulGod: elementJa[yongSin.yongSin],
  pillars: [
    { label: "年柱", p: saju.yearPillar, tg: saju.tenGods.yearStem, stage: saju.twelveStages.year, nayin: saju.nayin.year },
    { label: "月柱", p: saju.monthPillar, tg: saju.tenGods.monthStem, stage: saju.twelveStages.month, nayin: saju.nayin.month },
    { label: "日柱", p: saju.dayPillar, tg: null, stage: saju.twelveStages.day, nayin: saju.nayin.day },
    ...(saju.hourPillar && saju.tenGods.hourStem && saju.twelveStages.hour && saju.nayin.hour ? [{ label: "時柱", p: saju.hourPillar, tg: saju.tenGods.hourStem, stage: saju.twelveStages.hour, nayin: saju.nayin.hour }] : []),
  ].map((x) => ({ label: x.label, pair: `${x.p.stem.han}${x.p.branch.han}`, tenGod: x.tg ? (tenGodJa[x.tg.name] ?? x.tg.name) : "日主", stage: x.stage.stage, nayin: x.nayin.label })),
  elements: (["목", "화", "토", "금", "수"] as const).map((k) => ({ kanji: elementJa[k], count: saju.elementCount[k] })),
  currentDaeyun: currentLuck ? { ageRange: `${currentLuck.startAge}〜${currentLuck.endAge}歳`, pillarHan: `${currentLuck.pillar.stem.han}${currentLuck.pillar.branch.han}`, tenGod: tenGodJa[currentLuck.tenGod.name] ?? currentLuck.tenGod.name } : null,
};
writeFileSync(join(process.cwd(), "e2e-out/saju-premium-customer.json"), JSON.stringify({
  customer: { name: "お客様", birth: "1990年6月15日", gender: "女性" },
  product: "プレミアム四柱鑑定",
  meishiki,
  chapters,
  generatedWithoutGPT: true,
}, null, 2), "utf8");
console.log("written e2e-out/saju-premium-customer.json");
const pdf = await generateReportPdf({
  userName: "お客様",
  productName: "プレミアム四柱鑑定（30章構成・約200ページ）",
  templatePngPath: "/templates/midnight-jade-archive-a4.webp",
  chapters,
  pillarsText,
  birthText: "1990年6月15日生まれ女性",
  detailText: engineNarrative,
  meishiki,
  orderId: "SJ-PREMIUM-200P",
});
writeFileSync(join(process.cwd(), "e2e-out/saju-premium-final.pdf"), pdf);
console.log("written e2e-out/saju-premium-final.pdf", Math.round(pdf.length / 1024), "KB");
}
main().catch((e: unknown) => { console.error(e); process.exit(1); });
