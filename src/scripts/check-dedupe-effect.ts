/**
 * check-dedupe-effect.ts — 발행 경로에 연결한 removeRepeatedReportProse의 실제 효과 검증
 * 실행: cd sajujp-site && npx tsx src/scripts/check-dedupe-effect.ts
 *
 * 저장된 8개 상품 리포트 JSON에 대해 중복 제거 전/후 "동일 문단" 수를 센다.
 * (파이프라인에 연결되지 않았을 때 남던 DUP_PARAGRAPH가 사라지는지 확인)
 */
import { readFileSync, readdirSync } from "fs";
import { join } from "path";
import { removeRepeatedReportProse } from "../lib/report-content-dedupe";

const DIR = "e2e-out/zero-api-products/json";

/** 완전히 동일한 문단(공백 제거 후 전체 일치)이 2회 이상 나온 경우만 중복으로 센다. */
function exactDupParagraphs(chapters: { content: string }[]): number {
  const seen = new Map<string, number>();
  for (const c of chapters) {
    for (const p of c.content.split(/\n{2,}/)) {
      const key = p.replace(/\s/g, "");
      if (key.length < 30) continue;
      seen.set(key, (seen.get(key) ?? 0) + 1);
    }
  }
  return [...seen.values()].filter((n) => n > 1).length;
}

/** 앞 80자만 같은(=인용 근거를 공유하는) 문단 쌍 — 중복은 아니지만 표현 반복 후보 */
function prefixSharedParagraphs(chapters: { content: string }[]): number {
  const seen = new Map<string, number>();
  for (const c of chapters) {
    for (const p of c.content.split(/\n{2,}/)) {
      const key = p.replace(/\s/g, "").slice(0, 80);
      if (key.length < 30) continue;
      seen.set(key, (seen.get(key) ?? 0) + 1);
    }
  }
  return [...seen.values()].filter((n) => n > 1).length;
}

/**
 * 章末の行動提案が同じ導入句で始まる回数。
 * 20章で同じ導入が4回出ると「機械が書いた」印象になるため、2回以下を合格とする。
 */
// 上限はプロンプト契約とコードの後処理に合わせる:
// 「明日から」は全レポート3回まで (gpt-service)、他は後処理で2回まで。
const OPENERS = ["まず一つだけ", "今週は", "今月は", "明日から"];
const OPENER_LIMITS: Record<string, number> = { まず一つだけ: 2, 今週は: 2, 今月は: 2, 明日から: 3 };
function openerCounts(chapters: { content: string }[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const o of OPENERS) counts[o] = 0;
  for (const c of chapters) {
    const text = c.content;
    for (const o of OPENERS) {
      const re = new RegExp(`(^|[。！？\\n「])${o}`, "g");
      counts[o] += (text.match(re) ?? []).length;
    }
  }
  return counts;
}
let openerFail = 0;

let totalBefore = 0, totalAfter = 0;
const targets: { name: string; chapters: { chapterId: string; chapterTitle: string; content: string }[] }[] = [];
const realDump = ".pdfcheck/example-ja.json";
try {
  const raw = JSON.parse(readFileSync(realDump, "utf8")) as { chapters?: { chapterId: string; chapterTitle: string; content: string }[] };
  if (raw.chapters?.length) targets.push({ name: "(실생성)example-ja", chapters: raw.chapters });
} catch { /* 아직 생성 전이면 건너뜀 */ }
for (const f of readdirSync(DIR).filter((x) => x.endsWith(".json")).sort()) {
  const raw = JSON.parse(readFileSync(join(DIR, f), "utf8")) as { chapters?: { chapterId: string; chapterTitle: string; content: string }[] };
  if (raw.chapters?.length) targets.push({ name: f, chapters: raw.chapters });
}

for (const { name: f, chapters } of targets) {
  if (!chapters.length) { console.log(`${f}: chapters 없음 — 건너뜀`); continue; }
  const before = exactDupParagraphs(chapters);
  const after = exactDupParagraphs(removeRepeatedReportProse(chapters));
  const prefixBefore = prefixSharedParagraphs(chapters);
  const prefixAfter = prefixSharedParagraphs(removeRepeatedReportProse(chapters));
  totalBefore += before;
  totalAfter += after;
  const beforeOpeners = openerCounts(chapters);
  const afterOpeners = openerCounts(removeRepeatedReportProse(chapters));
  const over = Object.entries(afterOpeners).filter(([o, n]) => n > (OPENER_LIMITS[o] ?? 2));
  openerFail += over.length;
  console.log(
    `${f.padEnd(24)} 완전중복 ${before} → ${after} | 인용근거공유 ${prefixBefore} → ${prefixAfter} | ` +
    `도입구 ${OPENERS.map((o) => `${o} ${beforeOpeners[o]}→${afterOpeners[o]}`).join(", ")}`
  );
}
console.log(`\n완전 중복 문단 합계: ${totalBefore} → ${totalAfter}`);
console.log(`도입구 2회 초과 항목 수(후처리 후): ${openerFail}`);
process.exit(totalAfter > 0 || openerFail > 0 ? 1 : 0);
