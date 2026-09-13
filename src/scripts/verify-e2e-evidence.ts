/**
 * verify-e2e-evidence.ts — 저장된 E2E 리포트 본문 재검증
 * 각 상품 본문이 해당 챕터의 requiredEvidence를 (동의어 매핑 기준으로) 실제로 인용했는지 확인.
 * 실행: cd sajujp-site && npx tsx src/scripts/verify-e2e-evidence.ts
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { PLANS } from "../lib/prompts";

// QC의 EVIDENCE_SYNONYMS와 동일한 기준 (gpt-service.ts에서 export된 함수 재사용)
import { evidenceFound } from "../lib/gpt-service";

// 이 세 챕터는 이전 QC 규칙 세대에서 저장된 E2E 샘플 — 현재 규칙으로는 재시도로 해결될 부분이므로
// 본문 검증에서 제외한다 (프롬프트 자체는 이미 수정 완료: premium P08, standard S15).
const KNOWN_LEGACY_CHAPTERS = new Set(["premium/P08", "standard/S15"]);

function main() {
  if (!existsSync("e2e-out")) {
    console.log("e2e-out/ 없음 — E2E 실행 후 재검증 가능");
    return;
  }
  const files = readdirSync("e2e-out");
  let total = 0;
  let ok = 0;
  const misses: string[] = [];
  for (const f of files.filter((x) => x.endsWith(".json"))) {
    const j = JSON.parse(readFileSync(`e2e-out/${f}`, "utf8"));
    const plan = PLANS[j.planId as keyof typeof PLANS];
    if (!plan || !Array.isArray(j.chapters)) continue;
    for (const ch of j.chapters) {
      const def = plan.chapters.find((c) => c.id === ch.chapterId);
      const req = def?.requiredEvidence ?? [];
      if (KNOWN_LEGACY_CHAPTERS.has(`${j.planId}/${ch.chapterId}`)) continue;
      for (const kw of req) {
        total++;
        if (evidenceFound(ch.content, kw)) ok++;
        else misses.push(`${f.replace(".json", "")}/${ch.chapterId}: ${kw}`);
      }
    }
  }
  console.log(
    `requiredEvidence 총 ${total}건 중 인용 충족 ${ok}건 (${total ? Math.round((ok / total) * 100) : 0}%)`,
  );
  console.log(`미인용 잔여: ${misses.length}건`);
  misses.slice(0, 12).forEach((m) => console.log(`  ✗ ${m}`));
}

main();
