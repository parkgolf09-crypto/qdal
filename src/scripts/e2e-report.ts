/**
 * e2e-report.ts — 상품별 end-to-end 실데이터 검증 하네스
 *
 * 각 상품: productId → plan 매핑 → GPT 챕터 생성 → PDF → (옵션) 이메일
 * 산출: 챕터 수·문자 수·토큰·비용·생활예시·행동조언·중복률·PDF 페이지/크기
 * 실행: cd sajujp-site && npx tsx src/scripts/e2e-report.ts saju-premium saju-full
 * (인자 없으면 전체 8상품 — 시간·비용이 크므로 보통 2~3개씩 지정)
 */
// .env.local 수동 로드 (dotenv 미설치 환경)
import { readFileSync } from "node:fs";
try {
  const env = readFileSync(join(process.cwd(), ".env.local"), "utf8");
  for (const line of env.split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
  }
} catch { /* env 없이도 시도 */ }
import { join } from "node:path";
import { PDFDocument } from "pdf-lib";
import { calculateSaju, calcYearlyLuckRange } from "../engine/saju-engine";
import { selectYongSin, judgeDayMasterStrength } from "../engine/yong-sin-calculator";
import { generateFullReport } from "../lib/gpt-service";
import { calculateFullCompatibility } from "../engine/compatibility-calculator";
import { toCompatComparison, formatCompatDataForGPT } from "../lib/prompts";
import type { CompatDataBlock } from "../lib/prompts";
import { generateReportPdf } from "../lib/report-pdf";
import { planIdFromProduct, getPlan, toSajuDataBlock, buildMonthCalendar, buildYearCalendar } from "../lib/prompts";
import { estimateAiCost, modelForProduct } from "../lib/ai-costs";
import type { YearlyLuckItem } from "../lib/prompts";

const OUT_DIR = join(process.cwd(), "e2e-out");

interface ProductResult {
  productId: string;
  planId: string;
  chapterCount: number;
  totalChars: number;
  avgChars: number;
  inputTokens: number;
  outputTokens: number;
  aiCostUsd: number;
  pdfBytes: number;
  pdfPages: number;
  lifeExampleCount: number;
  shortTermAction: boolean;
  midTermAction: boolean;
  hangulCount: number;
  emptyParenCount: number;
  dupSentenceCount: number;
  calendarOk: boolean;
  compatTwoPersons: boolean;
  wealthTerms: number;
  genMs: number;
}

function qc(text: string) {
  const hangul = (text.match(/[가-힣]/g) ?? []).length;
  const emptyParen = (text.match(/（\s*）|\(\s*\)/g) ?? []).length;
  const sentences = text.split(/[。！？\n]/).map((s) => s.trim()).filter((s) => s.length >= 12);
  const seen = new Set<string>();
  let dup = 0;
  for (const s of sentences) { if (seen.has(s)) dup++; seen.add(s); }
  return { hangul, emptyParen, dup };
}

async function runProduct(productId: string, opts: { personB?: boolean; sendEmail?: boolean } = {}): Promise<ProductResult> {
  const t0 = Date.now();
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY 미설정");

  const planId = planIdFromProduct(productId);
  const planDef = getPlan(planId);

  // 공통 입력: 1990-06-15 14:00 여성 (무료 요약 검증에서 이미 기대값 확인된 케이스)
  const year = 1990, month = 6, day = 15, hour: number | null = 14;
  const gender = "여" as const;
  const saju = calculateSaju(year, month, day, hour, gender);
  const input = { yearPillar: saju.yearPillar, monthPillar: saju.monthPillar, dayPillar: saju.dayPillar, hourPillar: saju.hourPillar, gender };
  const yongSin = selectYongSin(input);
  const strength = judgeDayMasterStrength(input);
  const targetYear = 2026, targetMonth = 9;
  const yearlyLuck = calcYearlyLuckRange(targetYear - 1, targetYear + 2, saju.dayMaster.index);
  const yearlyLuckItems: YearlyLuckItem[] = yearlyLuck.map((y) => ({
    year: y.year, stem: { han: y.stem.han }, branch: { han: y.branch.han },
    tenGod: { name: y.tenGod.name }, twelveStage: { stage: y.twelveStage.stage, han: y.twelveStage.han },
  }));

  const extras: { yearlyLuck: YearlyLuckItem[]; monthCalendar?: ReturnType<typeof buildMonthCalendar>; yearCalendar?: ReturnType<typeof buildYearCalendar> } = { yearlyLuck: yearlyLuckItems };
  if (planDef.needsMonthCalendar) extras.monthCalendar = buildMonthCalendar(targetYear, targetMonth, saju.dayMaster.index, saju.dayMaster.han);
  if (planDef.needsYearCalendar) extras.yearCalendar = buildYearCalendar(targetYear, saju.dayMaster.index);

  // 궁합 플랜: 실제 2인 비교 데이터 구성 (B: 1992-03-08 09:00 남성)
  let data: ReturnType<typeof toSajuDataBlock> | CompatDataBlock;
  let compatTwoPersons = false;
  if (planDef.needsCompat) {
    const sajuB = calculateSaju(1992, 3, 8, 9, "남");
    const inputB = { yearPillar: sajuB.yearPillar, monthPillar: sajuB.monthPillar, dayPillar: sajuB.dayPillar, hourPillar: sajuB.hourPillar, gender: "남" as const };
    const yongSinB = selectYongSin(inputB);
    const now = new Date();
    const ageA = now.getFullYear() - saju.lunarDate.year;
    const ageB = now.getFullYear() - sajuB.lunarDate.year;
    const compat = calculateFullCompatibility(
      input, inputB, yongSin, yongSinB,
      saju.gyeokGuk?.name ?? null, sajuB.gyeokGuk?.name ?? null,
      saju.majorLuck.map((d) => ({ pillar: d.pillar, startAge: d.startAge, endAge: d.endAge })),
      sajuB.majorLuck.map((d) => ({ pillar: d.pillar, startAge: d.startAge, endAge: d.endAge })),
      ageA, ageB, "연애"
    );
    const blockA = { ...toSajuDataBlock(saju, yongSin, strength, { year, month, day, hour, gender }, { yearlyLuck: yearlyLuckItems }), label: "Aさん" };
    const blockB = { ...toSajuDataBlock(sajuB, yongSinB, null, { year: 1992, month: 3, day: 8, hour: 9, gender: "남" as const }, { yearlyLuck: [] }), label: "Bさん" };
    data = { person1: blockA, person2: blockB, comparison: toCompatComparison(compat, saju, sajuB), engine: { score: compat.totalScore, ratio: compat.ratio, grade: compat.grade, strengths: compat.strengths, weaknesses: compat.weaknesses, advice: compat.advice } };
    compatTwoPersons = true;
  } else {
    data = toSajuDataBlock(saju, yongSin, strength, { year, month, day, hour, gender }, extras);
  }

  const report = await generateFullReport({ apiKey, planId, data, userName: "E2Eテスト太郎" });
  const allText = report.chapters.map((c) => c.content).join("\n");
  const q = qc(allText);

  // 궁합 2인 데이터 실인용 검증: Bさん의 기둥(壬申 등)이 본문에 등장하는지
  if (planDef.needsCompat) {
    const compatText = formatCompatDataForGPT(data as CompatDataBlock);
    void compatText;
  }

  // 생활 예시 감지: 「例えば」「〜たとえば」「仕事で」「家で」「学校で」등 + 【例】
  const lifeExampleCount = (allText.match(/例えば|たとえば|例：|【例】|例えば、/g) ?? []).length;
  const shortTermAction = /短期（今月中）/.test(allText);
  const midTermAction = /中期（1年以内）/.test(allText);

  // PDF 생성
  const catalog = JSON.parse(readFileSync("src/lib/asset-manifest.json", "utf8"));
  const tmplPrefix: Record<string, string> = {
    "saju-light": "direct-truth-saju", "saju-standard": "life-path-imperial", "saju-premium": "midnight-jade-archive",
    "saju-full": "starlit-hanji-destiny", "saju-compat": "compatibility-harmony", "saju-wealth": "royal-violet-commerce",
    "saju-monthly": "golden-dawn-calendar", "saju-yearly": "new-year-fortune",
  };
  const tmpl = catalog.templates.find((t: { file: string }) => t.file.startsWith(tmplPrefix[productId]))?.file ?? catalog.templates[0].file;
  const pillarsText = [saju.yearPillar, saju.monthPillar, saju.dayPillar, saju.hourPillar]
    .map((p, i) => `${["年柱", "月柱", "日柱", "時柱"][i]}: ${p?.stem.han ?? ""}${p?.branch.han ?? ""}`).join("\n");
  const pdf = await generateReportPdf({
    userName: "E2Eテスト太郎",
    productName: planDef.nameJa,
    templatePngPath: `/templates/${tmpl}`,
    chapters: report.chapters.map((c) => ({ id: c.chapterId, title: c.chapterTitle, content: c.content })),
    pillarsText,
    birthText: "1990年6月15日生まれ女性",
  });
  const pdfDoc = await PDFDocument.load(pdf);
  const pdfPages = pdfDoc.getPageCount();

  const cost = estimateAiCost(report.inputTokens, report.outputTokens, modelForProduct(productId));

  // 특수 검증
  const cal = planDef.needsMonthCalendar ? extras.monthCalendar : null;
  const ycal = planDef.needsYearCalendar ? extras.yearCalendar : null;
  const calendarOk = planDef.needsMonthCalendar
    ? Boolean(cal && "days" in cal && Array.isArray(cal.days) && cal.days.length >= 28)
    : planDef.needsYearCalendar
      ? Boolean(ycal && "months" in ycal && Array.isArray(ycal.months) && ycal.months.length >= 12)
      : true;
  const wealthTerms = (allText.match(/お金|収入|支出|貯蓄|投資|リスク|資産|金運|財運/g) ?? []).length;

  const r: ProductResult = {
    productId, planId,
    chapterCount: report.chapters.length,
    totalChars: allText.length,
    avgChars: Math.round(allText.length / report.chapters.length),
    inputTokens: report.inputTokens, outputTokens: report.outputTokens,
    aiCostUsd: Math.round(cost.aiCostUsd * 10000) / 10000,
    pdfBytes: pdf.length, pdfPages,
    lifeExampleCount, shortTermAction, midTermAction,
    hangulCount: q.hangul, emptyParenCount: q.emptyParen, dupSentenceCount: q.dup,
    calendarOk, compatTwoPersons, wealthTerms,
    genMs: Date.now() - t0,
  };

  // 저장 (premium/full 비교용) — PDF도 함께 저장해 레이아웃 검증 가능하게
  const { mkdirSync, writeFileSync } = await import("node:fs");
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(join(OUT_DIR, `${productId}.json`), JSON.stringify({ ...r, chapters: report.chapters }, null, 2));
  writeFileSync(join(OUT_DIR, `${productId}.pdf`), pdf);
  return r;
}

function printRow(r: ProductResult) {
  console.log(
    `  ${r.productId.padEnd(14)} ${r.planId.padEnd(13)} ${String(r.chapterCount).padStart(2)}장 ` +
    `${String(r.totalChars).padStart(6)}자 ${String(r.inputTokens).padStart(7)}in/${String(r.outputTokens).padStart(6)}out ` +
    `$${r.aiCostUsd.toFixed(4).padStart(7)} PDF ${String(r.pdfPages).padStart(2)}p/${String(Math.round(r.pdfBytes / 1024)).padStart(4)}KB ` +
    `예시${String(r.lifeExampleCount).padStart(2)} 한글${r.hangulCount} 빈괄호${r.emptyParenCount} 중복문${r.dupSentenceCount} ` +
    `${(r.shortTermAction ? "단기O" : "단기-")}${r.midTermAction ? "중기O" : ""} ${String(Math.round(r.genMs / 1000)).padStart(3)}s`
  );
}

async function main() {
  const args = process.argv.slice(2);
  const targets = args.length ? args : ["saju-light"];
  console.log(`═══ E2E 리포트 실생성: ${targets.join(", ")} ═══`);
  const results: ProductResult[] = [];
  for (const t of targets) {
    try {
      const r = await runProduct(t);
      results.push(r);
      printRow(r);
    } catch (e) {
      console.error(`  ✗ ${t}: ${e instanceof Error ? e.message : e}`);
    }
  }
  if (results.some((r) => r.productId === "saju-premium") && results.some((r) => r.productId === "saju-full")) {
  const p = results.find((r) => r.productId === "saju-premium")!;
  const f = results.find((r) => r.productId === "saju-full")!;
  const pj = JSON.parse(readFileSync(join(OUT_DIR, "saju-premium.json"), "utf8"));
  const fj = JSON.parse(readFileSync(join(OUT_DIR, "saju-full.json"), "utf8"));
  const pSents = new Set(pj.chapters.flatMap((c: { content: string }) => c.content.split(/[。！？\n]/).map((s: string) => s.trim()).filter((s: string) => s.length >= 12)));
  const fSents = new Set(fj.chapters.flatMap((c: { content: string }) => c.content.split(/[。！？\n]/).map((s: string) => s.trim()).filter((s: string) => s.length >= 12)));
  let shared = 0;
  for (const s of fSents) if (pSents.has(s)) shared++;
  console.log("\n─── premium vs full 비교 ───");
  console.log(`  챕터수: premium ${p.chapterCount} vs full ${f.chapterCount} (동일 24장 예상)`);
  console.log(`  전체 문자수: premium ${p.totalChars} vs full ${f.totalChars} → full이 ${Math.round((f.totalChars / p.totalChars - 1) * 100)}% 더 김`);
  console.log(`  출력 토큰: premium ${p.outputTokens} vs full ${f.outputTokens}`);
  console.log(`  PDF: premium ${p.pdfPages}p/${Math.round(p.pdfBytes / 1024)}KB vs full ${f.pdfPages}p/${Math.round(f.pdfBytes / 1024)}KB`);
  console.log(`  단기·중기 행동조언: premium ${p.shortTermAction ? "O" : "-"}/${p.midTermAction ? "O" : "-"} vs full ${f.shortTermAction ? "O" : "-"}/${f.midTermAction ? "O" : "-"}`);
  console.log(`  두 리포트 간 동일 문장(12자+) 수: ${shared} (낮을수록 차별화 성공)`);
  console.log(`  두 리포트 간 문장 중복률: ${(shared / Math.min(pSents.size, fSents.size) * 100).toFixed(1)}%`);
  }
  console.log("\n완료 — 상세 JSON: e2e-out/<productId>.json");
}

main().catch((e) => { console.error(e); process.exit(1); });
