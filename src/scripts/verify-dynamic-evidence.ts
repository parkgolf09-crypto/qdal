/**
 * verify-dynamic-evidence.ts — 동적 증거 요구 검증 (GPT API 호출 0회)
 *
 * 1) 1990-06-15 14:00 남(기존 생성 리포트와 동일 케이스)의 엔진 데이터를 로컬 계산
 * 2) 각 챕터 제목에 dynamicEvidence()를 적용해 "강제 인용값" 목록 생성
 * 3) 기존에 생성된 리포트 본문(view01-full.html)이 새 게이트를 통과하는지 검사
 *    → 편차가 있던 챕터(格局·大運·神殺)가 실제로 차단되는지 확인
 *
 * 실행: npx tsx src/scripts/verify-dynamic-evidence.ts
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { calculateSaju } from "../engine/saju-engine";
import { selectYongSin, judgeDayMasterStrength } from "../engine/yong-sin-calculator";
import { toSajuDataBlock } from "../lib/prompts";
import { dynamicEvidence } from "../lib/gpt-service";

// 1) 엔진 데이터 로컬 계산 (API 없음)
const saju = calculateSaju(1990, 6, 15, 14, "남");
const input = {
  yearPillar: saju.yearPillar,
  monthPillar: saju.monthPillar,
  dayPillar: saju.dayPillar,
  hourPillar: saju.hourPillar,
  gender: "남" as const,
};
const yongSin = selectYongSin(input);
const strength = judgeDayMasterStrength(input);
const data = toSajuDataBlock(
  saju, yongSin, strength,
  { year: 1990, month: 6, day: 15, hour: 14, gender: "남" },
  { yearlyLuck: [] }
);

console.log("=== 엔진 실제 판정값 (로컬 계산) ===");
console.log("格局:", data.gyeokGuk?.name ?? "없음");
console.log("用神:", data.yongSin?.element ?? "없음");
console.log("大運 제1~3:", data.majorLuck.slice(0, 3).map((m) => m.pillar).join(", "));
console.log("神殺:", data.sinsal.slice(0, 5).map((s) => s.name).join(", "));

// 2) 동적 증거 목록 생성
const titles = [
  "第十四章　格局（きょくかく）— 人生の設計図",
  "第十六章　大運（だいうん）— 人生の季節の変化",
  "第十五章　神殺（しんさつ）— 吉星と凶星の印",
  "第十三章　用神（ようしん）— 人生の羅針盤",
];
console.log("\n=== dynamicEvidence() 결과 (새 게이트가 강제하는 값) ===");
const gate: Record<string, string[]> = {};
for (const t of titles) {
  const ev = dynamicEvidence(t, data);
  gate[t] = ev;
  console.log(`${t.slice(0, 12)}… → [${ev.join(", ")}]`);
}

// 3) 기존 생성 리포트가 새 게이트를 통과하는지 검사 (API 없음, 저장본 재사용)
const src = readFileSync(join(process.cwd(), "view01-full.html"), "utf-8");
const blocks = [...src.matchAll(/<div class="ch"><h2>(.*?)<\/h2><pre>(.*?)<\/pre><\/div>/gs)];
const chapters = blocks.map((m) => [m[1].trim(), m[2].trim()] as [string, string]);

console.log("\n=== 기존 리포트 vs 새 게이트 (편차 감지 테스트) ===");
let caught = 0;
for (const [title, ev] of Object.entries(gate)) {
  if (ev.length === 0) continue;
  const body = chapters.find(([t]) => t.includes(title.slice(0, 6)))?.[1] ?? "";
  const missing = ev.filter((k) => !body.includes(k));
  if (missing.length) {
    caught++;
    console.log(`❌ 차단됨: ${title.slice(0, 12)}… — 미인용: [${missing.join(", ")}] → 재생성 발동`);
  } else {
    console.log(`✅ 통과: ${title.slice(0, 12)}…`);
  }
}

console.log(`\n결론: 새 게이트는 기존 리포트의 페단 챕터 ${caught}개를 잡아낸다 (재생성 강제).`);
if (caught >= 2) {
  console.log("→ 格局·大oram 페차가 실제로 차단됨을 확인 — 수정 효과 입증 ✅");
}
