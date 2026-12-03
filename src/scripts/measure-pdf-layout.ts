/**
 * measure-pdf-layout.ts — 저장된 해석지 JSON으로 PDF 지면(페이지 수)을 측정한다. API 호출 없음.
 *
 * 사용: tsc로 컴파일한 뒤 프로젝트 루트에서 실행
 *   ./node_modules/.bin/tsc src/scripts/measure-pdf-layout.ts --outDir .laytest \
 *     --module commonjs --target es2020 --skipLibCheck --esModuleInterop --moduleResolution node
 *   node .laytest/scripts/measure-pdf-layout.js [productId ...]
 *
 * 목적: 본문 글자 크기·행간·자간을 바꿨을 때 "같은 글자 수로 몇 페이지가 되는지"를
 * 토큰 소비 없이 확인한다. 결과 PDF는 e2e-out/preview/layout-<product>.pdf 에 남긴다.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { PDFDocument } from "pdf-lib";
import { generateReportPdf } from "../lib/report-pdf";
import { sanitizeForPDF } from "../lib/report-pipeline-sanitize";
import { removeRepeatedReportProse } from "../lib/report-content-dedupe";

const PRODUCTS: { id: string; template: string; title: string; source: string; compat?: boolean }[] = [
  { id: "saju-light", template: "direct-truth-saju", title: "ライト四柱推命・核心鑑定", source: "saju-light.json" },
  { id: "saju-standard", template: "life-path-imperial", title: "スタンダード四柱推命・人生設計鑑定", source: "saju-standard.json" },
  { id: "saju-premium", template: "midnight-jade-archive", title: "プレミアム四柱推命・深層人生鑑定", source: "saju-premium-customer.json" },
  { id: "saju-full", template: "starlit-hanji-destiny", title: "フルパッケージ・総合人生鑑定", source: "saju-full.json" },
  { id: "saju-compat", template: "compatibility-harmony", title: "相性・再会リレーション鑑定", source: "saju-compat-customer.json", compat: true },
  { id: "saju-wealth", template: "royal-violet-commerce", title: "金運・仕事設計特化鑑定", source: "saju-wealth.json" },
  { id: "saju-monthly", template: "golden-dawn-calendar", title: "月間運勢・行動カレンダー鑑定", source: "saju-monthly.json" },
  { id: "saju-yearly", template: "new-year-fortune", title: "年間運勢・一年設計鑑定", source: "saju-yearly.json" },
];

const want = process.argv.slice(2);
// 프로파일링용 워치독 — PDF_WATCHDOG=10000 이면 10초 뒤 스스로 종료한다(행 지점 확인).
if (process.env.PDF_WATCHDOG) setTimeout(() => process.exit(3), Number(process.env.PDF_WATCHDOG));
const outDir = join(process.cwd(), "e2e-out", "preview");
mkdirSync(outDir, { recursive: true });

async function main() {
  for (const p of PRODUCTS) {
    if (want.length > 0 && !want.includes(p.id)) continue;
    const src = join(process.cwd(), "e2e-out", p.source);
    if (!existsSync(src)) {
      console.log(`${p.id}: 건너뜀 (${p.source} 없음)`);
      continue;
    }
    const json = JSON.parse(readFileSync(src, "utf8")) as {
      chapters: { chapterId?: string; id?: string; chapterTitle?: string; title?: string; content: string }[];
    };
    const base = json.chapters.map((c, i) => ({
      id: c.chapterId ?? c.id ?? `CH${String(i + 1).padStart(2, "0")}`,
      title: sanitizeForPDF(c.chapterTitle ?? c.title ?? `第${i + 1}章`),
      content: sanitizeForPDF(c.content),
    }));
    const t0 = Date.now();
    const chapters = removeRepeatedReportProse(removeRepeatedReportProse(base));
    const chars = chapters.reduce((s, c) => s + c.content.length, 0);
    console.log(`${p.id}: dedupe ${Date.now() - t0}ms (chars=${chars})`);
    const pdf = await generateReportPdf({
      userName: p.compat ? "Aさん" : "お客様",
      productName: p.title,
      templatePngPath: `/templates/${p.template}`,
      chapters: chapters.map((c) => ({ id: c.id, title: c.title, content: c.content })),
      pillarsText: "年柱: 庚午\n月柱: 壬午\n日柱: 辛亥\n時柱: 乙未",
      birthText: "1990年6月15日生まれ女性",
      orderId: `layout-${p.id}`,
    });
    const doc = await PDFDocument.load(pdf);
    const path = join(outDir, `layout-${p.id}.pdf`);
    writeFileSync(path, pdf);
    const kb = Math.round(statSync(path).size / 1024);
    const perPage = Math.round(chars / Math.max(1, doc.getPageCount()));
    console.log(`${p.id}: chapters=${chapters.length} chars=${chars} pages=${doc.getPageCount()} chars/page=${perPage} ${kb}KB`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
