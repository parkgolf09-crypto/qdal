/**
 * test-hangul-font.ts — Noto Sans KR 임베드 + 한글 렌더 검증 (API 호출 없음)
 * 실행: cd sajujp-site && npx tsx src/scripts/test-hangul-font.ts
 */
import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { readFileSync, writeFileSync } from "node:fs";

async function main() {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const kr = await pdf.embedFont(readFileSync("public/fonts/NotoSansKR-Regular.ttf"), { subset: true });
  const jp = await pdf.embedFont(readFileSync("public/fonts/YuGothic-Regular.ttf"), { subset: true });
  const page = pdf.addPage([400, 200]);
  page.drawRectangle({ x: 0, y: 0, width: 400, height: 200, color: rgb(0.1, 0.1, 0.2) });
  page.drawText("김태광 様", { x: 40, y: 140, size: 24, font: kr, color: rgb(1, 1, 1) });
  page.drawText("四柱推命鑑定", { x: 40, y: 90, size: 20, font: jp, color: rgb(1, 1, 1) });
  const bytes = await pdf.save();
  writeFileSync("hangul-test.pdf", bytes);
  console.log("OK", bytes.length, "bytes");
}
main().catch((e) => { console.error("FAIL:", e instanceof Error ? e.message : e); process.exit(1); });
