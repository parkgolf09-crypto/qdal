/**
 * dump-example-ja.ts — 사용자 제공 예시(1999-01-01 11:11 여)로 GPT 리포트를 생성해
 * 일본어 원문과 챕터 제목을 텍스트로 덤프한다. (PDF 생성 없음 · 검수용)
 *
 * 실행: cd sajujp-site && npx tsx src/scripts/dump-example-ja.ts saju-light
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
try {
  const env = readFileSync(`${process.cwd()}/.env.local`, "utf8");
  for (const line of env.split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
  }
} catch { /* env 없이도 시도 */ }

import { calculateSaju, calcYearlyLuckRange } from "../engine/saju-engine";
import { selectYongSin, judgeDayMasterStrength } from "../engine/yong-sin-calculator";
import { generateFullReport } from "../lib/gpt-service";
import { planIdFromProduct, getPlan, toSajuDataBlock, buildMonthCalendar, buildYearCalendar } from "../lib/prompts";
import type { YearlyLuckItem } from "../lib/prompts";

async function main() {
  const productId = process.argv[2] ?? "saju-light";
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY 미설정");

  const year = 1999, month = 1, day = 1, hour: number | null = 11;
  const gender = "여" as const;
  const planId = planIdFromProduct(productId);
  const planDef = getPlan(planId, productId);

  const saju = calculateSaju(year, month, day, hour, gender);
  const input = { yearPillar: saju.yearPillar, monthPillar: saju.monthPillar, dayPillar: saju.dayPillar, hourPillar: saju.hourPillar, gender };
  const yongSin = selectYongSin(input);
  const strength = judgeDayMasterStrength(input);
  const targetYear = 2026, targetMonth = 10;
  const yearlyLuck = calcYearlyLuckRange(targetYear - 1, targetYear + 2, saju.dayMaster.index);
  const yearlyLuckItems: YearlyLuckItem[] = yearlyLuck.map((y) => ({
    year: y.year, stem: { han: y.stem.han }, branch: { han: y.branch.han },
    tenGod: { name: y.tenGod.name }, twelveStage: { stage: y.twelveStage.stage, han: y.twelveStage.han },
  }));

  const extras: { yearlyLuck: YearlyLuckItem[]; monthCalendar?: ReturnType<typeof buildMonthCalendar>; yearCalendar?: ReturnType<typeof buildYearCalendar> } = { yearlyLuck: yearlyLuckItems };
  if (planDef.needsMonthCalendar) extras.monthCalendar = buildMonthCalendar(targetYear, targetMonth, saju.dayMaster.index, saju.dayMaster.han);
  if (planDef.needsYearCalendar) extras.yearCalendar = buildYearCalendar(targetYear, saju.dayMaster.index);

  const data = toSajuDataBlock(saju, yongSin, strength, { year, month, day, hour, gender }, extras);

  const t0 = Date.now();
  const report = await generateFullReport({ apiKey, planId, data, userName: "お客様", productId });
  const genMs = Date.now() - t0;

  const P = (p: { stem: { han: string }; branch: { han: string } } | null) => (p ? `${p.stem.han}${p.branch.han}` : "없음");
  const lines: string[] = [];
  lines.push(`# 생성 검수 덤프 — ${productId} (plan=${planId})`);
  lines.push(`입력: ${year}-${month}-${day} ${hour}:11 ${gender} (경도 보정 없음)`);
  lines.push(`원국: 년 ${P(saju.yearPillar)} / 월 ${P(saju.monthPillar)} / 일 ${P(saju.dayPillar)} / 시 ${P(saju.hourPillar)}`);
  lines.push(`용신: ${yongSin.yongSinHan}(${yongSin.yongSin}) / 희신 ${yongSin.heeSin.join(",")} / 기신 ${yongSin.giSin.join(",")}`);
  lines.push(`신강약: ${strength?.grade} (${strength?.ratio}%)`);
  lines.push(`챕터: ${report.chapters.length} / 총문자: ${report.chapters.reduce((a, c) => a + c.content.length, 0)} / 생성시간: ${(genMs / 1000).toFixed(1)}s`);
  lines.push("");
  report.chapters.forEach((c, i) => {
    lines.push(`\n===== [${i + 1}] ${c.chapterTitle} (${c.content.length}자) =====`);
    lines.push(c.content);
  });

  mkdirSync(`${process.cwd()}/.pdfcheck`, { recursive: true });
  const out = `${process.cwd()}/.pdfcheck/example-ja.txt`;
  writeFileSync(out, lines.join("\n"), "utf8");
  // check-dedupe-effect.ts가 이 실생성 결과를 검사할 수 있도록 JSON도 남긴다.
  writeFileSync(
    `${process.cwd()}/.pdfcheck/example-ja.json`,
    JSON.stringify({ productId, planId, chapters: report.chapters }, null, 2),
    "utf8"
  );
  console.log(`\n✅ 저장: ${out}`);
  console.log(`챕터 ${report.chapters.length} / ${(genMs / 1000).toFixed(1)}s`);
}

main().catch((e) => { console.error(e); process.exit(1); });
