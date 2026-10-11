/** 저장된 zero-api JSON의 명식 관련 주장과 엔진 계산값을 대조한다 (GPT 0회). */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { calculateSaju } from "../engine/saju-engine";

const saju = calculateSaju(1990, 6, 15, 14, "여");
const pair = (p: { stem: { han: string }; branch: { han: string } } | null) => p ? `${p.stem.han}${p.branch.han}` : "----";
const engine = {
  dayMaster: `${saju.dayMaster.han}(${saju.dayMaster.element})`,
  pillars: {
    year: pair(saju.yearPillar),
    month: pair(saju.monthPillar),
    day: pair(saju.dayPillar),
    hour: pair(saju.hourPillar),
  },
  elements: `木${saju.elementCount.목}・火${saju.elementCount.화}・土${saju.elementCount.토}・金${saju.elementCount.금}・水${saju.elementCount.수}`,
  majorLuck: saju.majorLuck.slice(0, 6).map((m) => `${m.startAge}〜${m.endAge}歳（${m.startYear}〜${m.endYear}年）${pair(m.pillar)}`),
};

const files = ["saju-light", "saju-standard", "saju-premium", "saju-full", "saju-compat", "saju-wealth", "saju-monthly", "saju-yearly"];
type Finding = { file: string; kind: string; detail: string };
const findings: Finding[] = [];
const seenParagraphs = new Map<string, string[]>();

for (const f of files) {
  const j = JSON.parse(readFileSync(join(process.cwd(), "e2e-out", "zero-api-products", "json", `${f}.json`), "utf8")) as {
    chapters: { chapterTitle: string; content: string }[];
  };
  const all = j.chapters.map((c) => c.content).join("\n");
  // 1) 엔진 값과 다른 명식 주장이 본문에 있는가 (예: 辛亥 아님却 辛巳 등)
  const pillarClaims = Array.from(all.matchAll(/(年柱|月柱|日柱|時柱)[はが「」『』\s]*([甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥])/g))
    .map((m) => `${m[1]}=${m[2]}`);
  const engineSet = new Set(Object.values(engine.pillars));
  for (const claim of new Set(pillarClaims)) {
    const [, pairStr] = claim.split("=");
    if (!engineSet.has(pairStr)) findings.push({ file: f, kind: "PILLAR_MISMATCH", detail: claim });
  }
  // 2) 일간/오행 분포 주장 확인
  const elemClaim = all.match(/五行(?:分布|は)「?木(\d+)・火(\d+)・土(\d+)・金(\d+)・水(\d+)/);
  if (elemClaim) {
    const claimed = `木${elemClaim[1]}・火${elemClaim[2]}・土${elemClaim[3]}・金${elemClaim[4]}・水${elemClaim[5]}`;
    if (claimed !== engine.elements) findings.push({ file: f, kind: "ELEMENT_MISMATCH", detail: `${claimed} vs engine ${engine.elements}` });
  }
  // 3) 중복 문단 (같은 문단이 두 번 이상)
  seenParagraphs.clear();
  j.chapters.forEach((c, ci) => {
    for (const p of c.content.split(/\n{2,}/)) {
      const key = p.replace(/\s/g, "").slice(0, 80);
      if (key.length < 30) continue;
      const prev = seenParagraphs.get(key);
      if (prev) prev.push(`${c.chapterTitle}#${ci}`); else seenParagraphs.set(key, [`${c.chapterTitle}#${ci}`]);
    }
  });
  for (const [key, locs] of seenParagraphs) {
    if (locs.length > 1) findings.push({ file: f, kind: "DUP_PARAGRAPH", detail: `${locs.join(" / ")} :: ${key.slice(0, 50)}` });
  }
  // 4) 고객용 오염 표식
  for (const bad of ["GPT API", "E2E", "저장된 JSON", "undefined", "null", "NaN", "[object"]) {
    if (all.includes(bad)) findings.push({ file: f, kind: "CONTAMINATION", detail: bad });
  }
}

console.log(JSON.stringify({ engine, findingCount: findings.length, findings: findings.slice(0, 60) }, null, 2));
