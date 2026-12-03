/**
 * check-zero-api-output.mjs — GPT 호출 0회 산출물(해석지) 자체 점검
 *
 * 대상:
 *   e2e-out/zero-api-products/json/*.json  (제로 API 챕터 본문)
 *   e2e-out/zero-api-products/pdf/*.pdf    (같은 본문으로 조립한 PDF)
 *   public/zero-api-products/*.pdf         (이전 위치 — 남아 있으면 경고)
 *
 * 검사 항목:
 *   1) 챕터 수·총 글자수 (상품별 최소 분량)
 *   2) 문장 중복률 (같은 문장 반복 = 해석지 품질 저하)
 *   3) 한글 누출 (일본어 고객에게 한글이 나가면 치명적)
 *   4) 필수 구성(계산 근거·해석·생활 장면·행동) 존재
 *   5) PDF 페이지 수·용량 (pdf-lib 로 메타데이터만 읽는다 — API 불필요)
 *
 * 실행: node scripts/check-zero-api-output.mjs
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { PDFDocument } from "pdf-lib";

const ROOT = process.cwd();
const JSON_DIR = join(ROOT, "e2e-out", "zero-api-products", "json");
const PDF_DIR = join(ROOT, "e2e-out", "zero-api-products", "pdf");
const LEGACY_PDF_DIR = join(ROOT, "public", "zero-api-products");

const HANGUL = /[\uac00-\ud7a3]/;
const REQUIREMENTS = [
  { key: "계산 근거", re: /計算根拠|命式|日干|五行|十神|大運|用神/ },
  { key: "해석", re: /傾向|意味|読み|関係|相性|働き/ },
  { key: "생활 장면", re: /例えば|たとえば|場面|日常|職場|家庭|連絡|会話|予定/ },
  { key: "행동", re: /行動|実践|試す|記録|整理|確認|始め|選んで|メモ/ },
];

let errors = 0;
let warnings = 0;
const fail = (m) => { errors++; console.log(`  FAIL ${m}`); };
const warn = (m) => { warnings++; console.log(`  WARN ${m}`); };

function stats(text) {
  const sentences = text
    .split(/[。！？\n]/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 12 && !s.startsWith("|") && !s.startsWith("-") && !s.startsWith("#"));
  const seen = new Set();
  let dup = 0;
  for (const s of sentences) {
    if (seen.has(s)) dup++;
    seen.add(s);
  }
  return { chars: text.length, sentences: sentences.length, dup };
}

console.log("=== zero-API report JSON ===");
if (!existsSync(JSON_DIR)) {
  console.log("  (no JSON output — e2e-out/zero-api-products/json 없음)");
} else {
  for (const f of readdirSync(JSON_DIR).filter((n) => n.endsWith(".json"))) {
    const j = JSON.parse(readFileSync(join(JSON_DIR, f), "utf8"));
    const chapters = j.chapters ?? [];
    const text = chapters.map((c) => c.content ?? "").join("\n");
    const { chars, sentences, dup } = stats(text);
    const dupRate = sentences ? (dup / sentences) * 100 : 0;
    const missing = REQUIREMENTS.filter((r) => !r.re.test(text)).map((r) => r.key);
    const hangul = HANGUL.test(text);
    console.log(
      `${f}: chapters=${chapters.length} chars=${chars} dup=${dupRate.toFixed(1)}% ${hangul ? "HANGUL!" : "ja-ok"}`
    );
    if (chapters.length < 12) fail(`${f}: 챕터 ${chapters.length}개 (<12)`);
    if (chars < 8000) warn(`${f}: 본문 ${chars}자 — 상품 분량 기준 미달 가능`);
    if (dupRate > 6) fail(`${f}: 문장 중복 ${dupRate.toFixed(1)}% (>6%)`);
    if (hangul) fail(`${f}: 한글 누출`);
    if (missing.length) fail(`${f}: 누락 섹션 ${missing.join(", ")}`);
  }
}

console.log("=== zero-API report PDF ===");
// 새 위치(e2e-out/.../pdf)와 이전 위치(public/zero-api-products)를 모두 검사한다.
const pdfDirs = [PDF_DIR, LEGACY_PDF_DIR].filter((d) => existsSync(d));
if (!pdfDirs.length) {
  console.log("  (no PDF output)");
}
for (const dir of pdfDirs) {
  console.log(` [${dir.replace(ROOT + "/", "")}]`);
  for (const f of readdirSync(dir).filter((n) => n.endsWith(".pdf"))) {
    const abs = join(dir, f);
    const bytes = readFileSync(abs);
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const pages = doc.getPageCount();
    const kb = statSync(abs).size / 1024;
    console.log(`${f}: pages=${pages} ${Math.round(kb)}KB`);
    if (pages < 20) fail(`${f}: ${pages}페이지 (<20)`);
    if (kb < 100) warn(`${f}: ${Math.round(kb)}KB — 표지/폰트 누락 가능`);
  }
}

if (existsSync(LEGACY_PDF_DIR) && readdirSync(LEGACY_PDF_DIR).length) {
  warn(
    `public/zero-api-products 가 남아 있음 — 배포물에 샘플 PDF가 포함된다 (.vercelignore 로 제외됨)`
  );
}

console.log(`\n=== result: ${errors} fail, ${warnings} warn ===`);
process.exit(errors ? 1 : 0);
