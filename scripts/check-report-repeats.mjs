/** 저장된 해석지 JSON의 반복도를 측정한다 (API 호출 없음). */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

// 인자가 없으면 저장된 해석지 전체를 검사한다.
const files = process.argv.length > 2
  ? process.argv.slice(2)
  : readdirSync("e2e-out")
      .filter((f) => f.endsWith(".json") && !f.includes("manifest"))
      .map((f) => join("e2e-out", f));
const norm = (s) =>
  s
    .replace(/第[一二三四五六七八九十百0-9]+章/g, "")
    .replace(/[\s\u3000。、，,．.！？!?「」『』（）()【】#*|`\-・:：]/g, "");

function shingles(text, n = 4) {
  const out = new Set();
  const t = norm(text);
  for (let i = 0; i + n <= t.length; i++) out.add(t.slice(i, i + n));
  return out;
}
function jaccard(a, b) {
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter || 1);
}

for (const file of files) {
  const j = JSON.parse(readFileSync(file, "utf8"));
  const chapters = j.chapters ?? [];
  const all = [];
  const perChapter = [];
  for (const c of chapters) {
    const text = String(c.content ?? "");
    const sents = text
      .split(/(?<=[。！？!?])\s*|\n+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 12 && !s.startsWith("|") && !s.startsWith("#"));
    perChapter.push({ title: c.chapterTitle ?? c.title ?? "", sents });
    for (const s of sents) all.push(s);
  }
  const total = all.length;

  // 1) 완전 동일 문장(정규화)
  const seen = new Map();
  let exactDup = 0;
  for (const s of all) {
    const k = norm(s);
    if (!k) continue;
    if (seen.has(k)) exactDup++;
    else seen.set(k, s);
  }

  // 2) 유사 문장(3-gram 자카드 ≥ 0.8) — 서로 다른 문장인데 거의 같은 경우
  const sh = all.map((s) => shingles(s, 3));
  let nearDup = 0;
  const nearSamples = [];
  for (let i = 0; i < all.length; i++) {
    for (let k = i + 1; k < all.length; k++) {
      if (Math.abs(all[i].length - all[k].length) > 40) continue;
      const sim = jaccard(sh[i], sh[k]);
      if (sim >= 0.8) {
        nearDup++;
        if (nearSamples.length < 3) nearSamples.push([all[i].slice(0, 40), all[k].slice(0, 40), sim.toFixed(2)]);
        break; // 한 문장당 1건만 센다
      }
    }
  }

  // 3) 같은 도입부(앞 8자) 문장 수
  const heads = new Map();
  for (const s of all) {
    const h = norm(s).slice(0, 8);
    if (h.length < 8) continue;
    heads.set(h, (heads.get(h) ?? 0) + 1);
  }
  const repeatedHeads = [...heads.entries()].filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1]);

  // 4) 12자 n-gram 반복(같은 표현 재사용)
  const grams = new Map();
  for (const s of all) {
    const t = norm(s);
    for (let i = 0; i + 12 <= t.length; i++) {
      const g = t.slice(i, i + 12);
      grams.set(g, (grams.get(g) ?? 0) + 1);
    }
  }
  const topGrams = [...grams.entries()].filter(([, n]) => n >= 4).sort((a, b) => b[1] - a[1]).slice(0, 6);

  // 5) 챕터 첫 문장이 서로 비슷한지
  const firsts = perChapter.map((c) => c.sents[0] ?? "");
  let similarFirsts = 0;
  for (let i = 0; i < firsts.length; i++) {
    for (let k = i + 1; k < firsts.length; k++) {
      if (firsts[i] && firsts[k] && jaccard(shingles(firsts[i], 3), shingles(firsts[k], 3)) >= 0.6) similarFirsts++;
    }
  }

  console.log(`\n=== ${file} ===`);
  console.log(`chapters=${chapters.length} sentences=${total} exactDup=${exactDup} nearDup=${nearDup} (${((nearDup / (total || 1)) * 100).toFixed(1)}%)`);
  console.log(`반복 도입부(≥3회)=${repeatedHeads.length}`, repeatedHeads.slice(0, 5).map(([h, n]) => `${h}:${n}`).join(" "));
  console.log(`12자 반복구(≥4회)=${topGrams.length}`, topGrams.map(([g, n]) => `${g}:${n}`).join(" "));
  console.log(`챕터 첫문장 유사쌍=${similarFirsts}`);
  if (nearSamples.length) console.log("근접중복 예:", JSON.stringify(nearSamples, null, 0));
}
