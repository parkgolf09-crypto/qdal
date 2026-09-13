import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export interface ReportChapter {
  id: string;
  title: string;
  content: string;
}

const A4W = 595.28;
const A4H = 841.89;
const MARGIN = 48;
const BODY_SIZE = 12.5;
const LINE_H = 20;

/**
 * 표지 이미지 로드 — JPEG 우선 (pdf-lib 네이티브 지원), PNG도 지원.
 * 2026-09: 매니페스트 템플릿이 .webp인데 embedPng만 시도해 표지가 항상 텍스트 폴백이던 버그 수정.
 * ffmpeg로 변환한 동명 .jpg를 public/templates에 함께 배치한다.
 */
async function loadCoverImage(imagePath: string): Promise<Uint8Array | null> {
  const base = imagePath.replace(/\.(webp|png|jpg|jpeg)$/i, "");
  for (const p of [`${base}.jpg`, `${base}.jpeg`, `${base}.png`, imagePath]) {
    try {
      const data = await readFile(p);
      return new Uint8Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
    } catch { /* 다음 후보 */ }
  }
  return null;
}

let cachedFont: Uint8Array | null = null;

/**
 * 일본어 폰트 로드 — scripts/extract-font.mjs로 추출한 단일 TTF (TTC는 embed 불가)
 * subset:true로 임베드하므로 실제 PDF에는 쓰인 글리프만 포함 (약 10~30KB)
 */
async function loadJapaneseFont(): Promise<Uint8Array | null> {
  if (cachedFont) return cachedFont;
  const candidates = [
    join(process.cwd(), "public", "fonts", "YuGothic-Regular.ttf"),
    join(process.cwd(), "public", "fonts", "meiryo-regular.ttf"),
    join(process.cwd(), "public", "fonts", "msgothic-regular.ttf"),
  ];
  for (const p of candidates) {
    try {
      const data = await readFile(p);
      cachedFont = new Uint8Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
      return cachedFont;
    } catch { /* 다음 후보 */ }
  }
  return null;
}

/** 마크다운 라인을 {text, bold, size, bullet} 라인 배열로 정규화 */
interface Line { text: string; bold: boolean; size: number; bullet: boolean; quote: boolean; gap: number }

function parseMarkdown(md: string): Line[] {
  const lines: Line[] = [];
  for (const raw of md.split("\n")) {
    let t = raw.trimEnd();
    if (!t.trim()) { lines.push({ text: "", bold: false, size: BODY_SIZE, bullet: false, quote: false, gap: 6 }); continue; }
    // 헤더
    const h = t.match(/^(#{1,3})\s+(.*)$/);
    if (h) {
      const level = h[1].length;
      lines.push({ text: h[2].trim(), bold: true, size: level === 1 ? 19 : level === 2 ? 16.5 : 14.5, bullet: false, quote: false, gap: level === 1 ? 6 : 10 });
      continue;
    }
    // 인용(핵심요약)
    if (t.startsWith(">")) {
      lines.push({ text: t.replace(/^>\s?/, "").replace(/\*\*/g, ""), bold: true, size: BODY_SIZE, bullet: false, quote: true, gap: 4 });
      continue;
    }
    // 리스트
    const li = t.match(/^[-*·]\s+(.*)$/) || t.match(/^\d+[.)]\s+(.*)$/);
    if (li) {
      lines.push({ text: li[1].replace(/\*\*/g, ""), bold: false, size: BODY_SIZE, bullet: true, quote: false, gap: 2 });
      continue;
    }
    lines.push({ text: t.replace(/\*\*/g, "").replace(/`/g, ""), bold: false, size: BODY_SIZE, bullet: false, quote: false, gap: 4 });
  }
  return lines;
}

function wrapLine(line: Line, font: { widthOfTextAtSize(t: string, s: number): number }, maxWidth: number): string[] {
  const w = line.size;
  const per = Math.max(8, Math.floor(maxWidth / (w * 0.95))); // CJK 1글자 ≈ size
  const out: string[] = [];
  if (line.text.length <= per) return [line.text];
  let rest = line.text;
  while (rest.length > per) {
    let cut = per;
    // 문장부호 앞 줄바꿈 회피
    while (cut > 8 && "、。」！？）】」".includes(rest[cut - 1])) cut--;
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  if (rest) out.push(rest);
  void font;
  return out;
}

export async function generateReportPdf(opts: {
  userName: string;
  productName: string;
  templatePngPath: string;
  chapters: ReportChapter[];
  pillarsText: string;
  birthText: string;
  /** 만세력 상세（読み方＋紫微斗数 포함 3부 구성 일본어 텍스트）— 명식 다음 장에 삽입 */
  detailText?: string;
}): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const jpFont = await loadJapaneseFont();
  if (jpFont) pdf.registerFontkit(fontkit);
  // subset:true — 사용된 글리프만 포함되어 PDF가 수백 KB 수준으로 유지됨
  const font = jpFont
    ? await pdf.embedFont(jpFont, { subset: true })
    : await pdf.embedFont(StandardFonts.Helvetica);
  const fontB = jpFont ? font : await pdf.embedFont(StandardFonts.HelveticaBold);

  const TEXT = rgb(0.08, 0.08, 0.09);
  const GRAY = rgb(0.45, 0.45, 0.47);
  const ACCENT = rgb(0.72, 0.06, 0.06);
  const CREAM = rgb(0.985, 0.97, 0.94);

  // ── 표지 (고객이 고르지 않음: 상품별 자동 매칭 템플릿) ──
  // 웹 표시용 .webp 대신 PDF 임베드용 .jpg/.png를 자동 선택한다.
  const coverPath = opts.templatePngPath
    ? join(process.cwd(), "public", opts.templatePngPath.replace(/^[\\/]/, ""))
    : "";
  const coverBytes = coverPath ? await loadCoverImage(coverPath) : null;
  if (coverBytes) {
    try {
      const sig = coverBytes[0] === 0x89 ? "png" : "jpg";
      const img = sig === "png" ? await pdf.embedPng(coverBytes) : await pdf.embedJpg(coverBytes);
      const page = pdf.addPage([A4W, A4H]);
      const scale = Math.max(A4W / img.width, A4H / img.height);
      const dw = img.width * scale, dh = img.height * scale;
      page.drawImage(img, { x: (A4W - dw) / 2, y: (A4H - dh) / 2, width: dw, height: dh });

      // 하단 반투명 밴드 + 이름
      page.drawRectangle({ x: 0, y: 0, width: A4W, height: 170, color: rgb(0, 0, 0), opacity: 0.55 });
      page.drawText(opts.userName ? `${opts.userName} 様` : "お客様", {
        x: MARGIN, y: 108, size: 26, font: fontB, color: rgb(1, 1, 1),
      });
      page.drawText(opts.productName, { x: MARGIN, y: 78, size: 15, font, color: rgb(1, 1, 1) });
      page.drawText(opts.birthText, { x: MARGIN, y: 56, size: 11, font, color: rgb(0.9, 0.9, 0.9) });
      page.drawText("四柱推命◆ほしよみ堂の占い", { x: MARGIN, y: 30, size: 10, font, color: rgb(0.8, 0.8, 0.8) });
    } catch {
      // 임베드 실패 시 텍스트 표지
      const page = pdf.addPage([A4W, A4H]);
      page.drawRectangle({ x: 0, y: 0, width: A4W, height: A4H, color: rgb(0.1, 0.1, 0.16) });
      page.drawText(opts.userName ? `${opts.userName} 様` : "お客様", { x: MARGIN, y: A4H / 2 + 40, size: 26, font: fontB, color: rgb(1, 1, 1) });
      page.drawText(opts.productName, { x: MARGIN, y: A4H / 2, size: 15, font, color: rgb(1, 1, 1) });
    }
  } else {
    // 표지 이미지 부재 시 텍스트 표지
    const page = pdf.addPage([A4W, A4H]);
    page.drawRectangle({ x: 0, y: 0, width: A4W, height: A4H, color: rgb(0.1, 0.1, 0.16) });
    page.drawText(opts.userName ? `${opts.userName} 様` : "お客様", { x: MARGIN, y: A4H / 2 + 40, size: 26, font: fontB, color: rgb(1, 1, 1) });
    page.drawText(opts.productName, { x: MARGIN, y: A4H / 2, size: 15, font, color: rgb(1, 1, 1) });
  }

  // ── 명식 페이지 (4주 요약) ──
  const chart = pdf.addPage([A4W, A4H]);
  chart.drawRectangle({ x: 0, y: 0, width: A4W, height: A4H, color: CREAM });
  chart.drawText("四柱推命　命式", { x: MARGIN, y: A4H - 90, size: 20, font: fontB, color: TEXT });
  chart.drawText(opts.birthText, { x: MARGIN, y: A4H - 118, size: 11, font, color: GRAY });
  let cy = A4H - 170;
  for (const line of opts.pillarsText.split("\n")) {
    chart.drawText(line, { x: MARGIN, y: cy, size: 14, font, color: TEXT });
    cy -= 26;
  }

  chart.drawText("本レポートは、韓国伝統・四柱推命の計算エンジンによる命式分析と、専門的な解釈を組み合わせたものです。", {
    x: MARGIN, y: 60, size: 9.5, font, color: GRAY,
  });

  // ── 챕터 본문 (모바일 가독성 최적화: 큰 글자, 넓은 줄간격, 여백) ──
  const maxWidth = A4W - MARGIN * 2;

  // ── 命式詳細ページ（計算表 + 読み方 + 注意事項 + 紫微斗数）──
  // 챕터 본문과 같은 wrap/페이징 로직으로 흘려 넣어 가독성을 유지한다.
  if (opts.detailText) {
    const detail = pdf.addPage([A4W, A4H]);
    detail.drawRectangle({ x: 0, y: 0, width: A4W, height: A4H, color: rgb(1, 1, 1) });
    detail.drawText("命式詳細と読み方", { x: MARGIN, y: A4H - MARGIN - 10, size: 17, font: fontB, color: TEXT });
    let dy = A4H - MARGIN - 46;
    const dLines = parseMarkdown(opts.detailText);
    for (const line of dLines) {
      if (line.gap > 0) dy -= line.gap * 0.8;
      if (!line.text) continue;
      const wrapped = wrapLine(line, font, maxWidth);
      for (const w of wrapped) {
        if (dy < MARGIN + 30) {
          const np = pdf.addPage([A4W, A4H]);
          np.drawRectangle({ x: 0, y: 0, width: A4W, height: A4H, color: rgb(1, 1, 1) });
          dy = A4H - MARGIN - 20;
        }
        detail.drawText(w, { x: MARGIN + (line.bullet ? 16 : 0), y: dy, size: Math.min(line.size, 11), font: line.bold ? fontB : font, color: TEXT });
        dy -= 16;
        void detail;
      }
    }
    // 마지막 상세 페이지에 페이지 번호
    detail.drawText(`- ${pdf.getPageCount() - 1} -`, { x: A4W / 2 - 14, y: 24, size: 9, font, color: GRAY });
  }

  let page: ReturnType<typeof pdf.addPage> | null = null;
  let y = 0;

  const newPage = () => {
    page = pdf.addPage([A4W, A4H]);
    page!.drawRectangle({ x: 0, y: 0, width: A4W, height: A4H, color: rgb(1, 1, 1) });
    y = A4H - MARGIN - 20;
  };

  const ensure = (h: number) => {
    if (!page || y - h < MARGIN + 30) newPage();
    // 페이지 번호
    if (page && y === A4H - MARGIN - 20) {
      page.drawText(`- ${pdf.getPageCount() - 1} -`, { x: A4W / 2 - 14, y: 24, size: 9, font, color: GRAY });
    }
  };

  for (const ch of opts.chapters) {
    const lines = parseMarkdown(ch.content);
    for (const line of lines) {
      if (line.gap > 0 && page) y -= line.gap;
      if (!line.text) continue;
      const wrapped = wrapLine(line, font, maxWidth - (line.quote ? 20 : 0));
      for (let wi = 0; wi < wrapped.length; wi++) {
        ensure(LINE_H);
        const indent = (line.bullet ? 16 : 0) + (line.quote ? 20 : 0);
        if (line.quote) {
          page!.drawRectangle({ x: MARGIN, y: y - 4, width: 3, height: LINE_H - 4, color: ACCENT });
        }
        page!.drawText((line.bullet && wi === 0 ? "・" : "") + wrapped[wi], {
          x: MARGIN + indent,
          y,
          size: line.size,
          font: line.bold ? fontB : font,
          color: line.quote ? ACCENT : line.bold && line.size >= 14 ? TEXT : TEXT,
        });
        y -= line.quote ? LINE_H + 4 : LINE_H;
      }
    }
    // 챕터 사이 여백
    ensure(LINE_H * 2);
  }

  return await pdf.save();
}
