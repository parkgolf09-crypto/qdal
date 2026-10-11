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

let totalBefore = 0, totalAfter = 0;
for (const f of readdirSync(DIR).filter((x) => x.endsWith(".json")).sort()) {
  const raw = JSON.parse(readFileSync(join(DIR, f), "utf8")) as { chapters?: { chapterId: string; chapterTitle: string; content: string }[] };
  const chapters = raw.chapters ?? [];
  if (!chapters.length) { console.log(`${f}: chapters 없음 — 건너뜀`); continue; }
  const before = exactDupParagraphs(chapters);
  const after = exactDupParagraphs(removeRepeatedReportProse(chapters));
  const prefixBefore = prefixSharedParagraphs(chapters);
  const prefixAfter = prefixSharedParagraphs(removeRepeatedReportProse(chapters));
  totalBefore += before;
  totalAfter += after;
  console.log(
    `${f.padEnd(22)} 완전중복 ${before} → ${after} | 인용근거공유 ${prefixBefore} → ${prefixAfter}`
  );
}
console.log(`\n완전 중복 문단 합계: ${totalBefore} → ${totalAfter}`);
process.exit(totalAfter > 0 ? 1 : 0);
