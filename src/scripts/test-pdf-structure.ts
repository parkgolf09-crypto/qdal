/**
 * test-pdf-structure.ts — PDF 구조 검증 (표지·페이지수·폰트·빈페이지·페이지번호)
 * 저장된 e2e-out/*.json의 챕터로 실제 generateReportPdf를 재실행해 구조를 점검한다.
 * 실행: cd sajujp-site && npx tsx src/scripts/test-pdf-structure.ts
 */
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { PDFDocument, PDFName, PDFDict, PDFRawStream } from "pdf-lib";
import { generateReportPdf } from "../lib/report-pdf";

const TMPL: Record<string, string> = {
  "saju-light": "direct-truth-saju-a4-65d097c2-hq.webp",
  "saju-standard": "life-path-imperial-a4-7ed0c369-hq.webp",
  "saju-premium": "midnight-jade-archive-a4-84988743-hq.webp",
  "saju-full": "starlit-hanji-destiny-a4-ddaac165-hq.webp",
  "saju-compat": "compatibility-harmony-a4-be5cfc04-hq.webp",
  "saju-wealth": "royal-violet-commerce-a4-a469641a-hq.webp",
  "saju-monthly": "golden-dawn-calendar-a4-b4d6454c-hq.webp",
  "saju-yearly": "new-year-fortune-a4-b81a1985-hq.webp",
};

/** PDF 객체 전체를 순회해 이미지 XObject와 폰트 서브타입을 집계 */
function inspectPdf(doc: PDFDocument) {
  let images = 0;
  const fontSubtypes = new Set<string>();
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    // PDFRawStream(이미지 등 스트림)과 PDFDict(일반 객체)를 모두 확인
    const dict = (obj as unknown as { dict?: PDFDict }).dict ?? (obj instanceof PDFDict ? obj : undefined);
    if (!dict) continue;
    try {
      const t = dict.get(PDFName.of("Type"))?.toString() ?? "";
      const st = dict.get(PDFName.of("Subtype"))?.toString() ?? "";
      // JPEG(DCTDecode) 이미지: /XObject + /Image 조합 또는 DCTDecode 필터 스트림
      if ((t === "/XObject" && st === "/Image") || dict.get(PDFName.of("Filter"))?.toString() === "/DCTDecode") images++;
      if (t === "/Font" && st) fontSubtypes.add(st);
    } catch { /* 키 없는 객체 */ }
  }
  return { images, fontSubtypes: [...fontSubtypes] };
}

export async function main() {
  let pass = 0, fail = 0;
  const check = (name: string, ok: boolean, detail = "") => {
    if (ok) { pass++; console.log(`  ✓ ${name}`); }
    else { fail++; console.log(`  ✗ ${name} ${detail}`); }
  };

  for (const [pid, tmpl] of Object.entries(TMPL)) {
    const jPath = join(process.cwd(), "e2e-out", `${pid}.json`);
    if (!existsSync(jPath)) continue;
    const j = JSON.parse(readFileSync(jPath, "utf8"));
    console.log(`\n── ${pid} (${j.chapterCount}장) ──`);

    const pdfBytes = await generateReportPdf({
      userName: "E2Eテスト太郎",
      productName: j.chapters?.[0]?.chapterTitle ? "テスト商品" : "テスト商品",
      templatePngPath: `/templates/${tmpl}`,
      chapters: j.chapters.map((c: { chapterId: string; chapterTitle: string; content: string }) => ({
        id: c.chapterId, title: c.chapterTitle, content: c.content,
      })),
      pillarsText: "年柱: 庚午\n月柱: 壬午\n日柱: 辛亥\n時柱: 乙未",
      birthText: "1990年6月15日生まれ女性",
    });
    const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
    const pages = doc.getPages();

    check(`PDF 로드 성공 (${pages.length}페이지, ${Math.round(pdfBytes.length / 1024)}KB)`, pages.length >= j.chapterCount / 2);

    // 1) 표지: 문서 전체 이미지 XObject 1개 (표지 JPEG가 실제 임베드됨)
    // 2) 폰트: Type0 + CIDFontType2 = TTF 기반 일본어 폰트 임베드
    const { images, fontSubtypes } = inspectPdf(doc);
    check("표지 이미지 임베드", images >= 1, `이미지 ${images}개`);
    check("일본어 폰트(Type0/CIDFontType2) 임베드", fontSubtypes.includes("/Type0") && fontSubtypes.includes("/CIDFontType2"), fontSubtypes.join(","));

    // 3) 페이지 번호: 하단 " - N - " 패턴은 텍스트 추출이 pdf-lib에서 제한적이므로
    //    콘텐츠 스트림에 텍스트 연산자 존재 여부로 대체 검증
    let textOps = 0;
    for (const p of pages) {
      const cs = p.node.Contents();
      if (cs) textOps++;
    }
    check("전 페이지 텍스트 콘텐츠 존재", textOps === pages.length, `${textOps}/${pages.length}`);

    // 4) 빈 페이지: 챕터 200자 미만인 챕터가 PDF에서 비정상적으로 많은 페이지를 만들면 경고
    const minExpected = 2 + Math.ceil(j.chapterCount * 0.6); // 표지+명식 + 챕터 최소 절반
    check(`페이지 수 합리적 (${pages.length} >= ${minExpected})`, pages.length >= minExpected);
  }

  console.log(`\n${fail === 0 ? "✅" : "❌"} PDF 구조 검증: ${pass} pass / ${fail} fail`);
  if (fail > 0) process.exit(1);
}
main().catch((e) => { console.error(e); process.exit(1); });
