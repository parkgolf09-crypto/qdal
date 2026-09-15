import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";

export interface ReportChapter {
  id: string;
  title: string;
  content: string;
}

const A4W = 595.28;
const A4H = 841.89;
/** 모바일 가독성 최적화 수치 (2026-09-15): 넓은 여백·큰 본문·충분한 행간 */
const MARGIN = 56;
const BODY_SIZE = 13.5;
const LINE_H = 23;
const H1_SIZE = 17;
const H2_SIZE = 15;
const H3_SIZE = 14;

/**
 * 표지 이미지 로드 — JPEG 우선 (pdf-lib 네이티브 지원), PNG도 지원.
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

/**
 * 템플릿 풀 — public/templates의 .jpg 전부 (8종).
 * "항상 같은 템플릿"을 쓰지 않고 주문마다 돌아가면서 사용하기 위한 풀.
 */
async function loadTemplatePool(): Promise<string[]> {
  try {
    const dir = join(process.cwd(), "public", "templates");
    const files = await readdir(dir);
    return files
      .filter((f) => /\.(jpg|jpeg|png)$/i.test(f))
      .sort()
      .map((f) => join(dir, f));
  } catch {
    return [];
  }
}

/** 주문번호 기반 안정 해시 — 같은 주문은 항상 같은 템플릿 조합, 주문마다 다르게 회전 */
function stableHash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

let cachedFont: Uint8Array | null = null;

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

/** 마크다운 라인을 구조화 라인으로 정규화 */
interface Line { text: string; bold: boolean; size: number; bullet: boolean; quote: boolean; gap: number; h1: boolean; h2: boolean }
/** 마크다운 표 — 파이프 라인 묶음을 하나의 표 블록으로 */
interface TableBlock { kind: "table"; rows: string[][] }
type FlowItem = ({ kind: "line" } & Line) | TableBlock;

function isTableDivider(t: string): boolean {
  return /^\s*\|?[\s:\-|]+\|?\s*$/.test(t) && t.includes("-") && t.includes("|");
}

function splitTableRow(t: string): string[] {
  return t.replace(/^\s*\|/, "").replace(/\|\s*$/, "").split("|").map((c) => c.trim());
}

/** 마크다운 → FlowItem 스트림 — 인덱스 기반 단일 순회 (표는 연속 파이프 라인을 하나의 블록으로) */
function parseMarkdown(md: string): FlowItem[] {
  const items: FlowItem[] = [];
  const src = md.split("\n");
  let i = 0;
  while (i < src.length) {
    const t = src[i].trimEnd();
    if (!t.trim()) { items.push({ kind: "line", text: "", bold: false, size: BODY_SIZE, bullet: false, quote: false, gap: 8, h1: false, h2: false }); i++; continue; }
    // 표: | 로 둘러싸인 라인 연속 수집 (구분자 |---| 는 스킵)
    if (/^\s*\|.*\|/.test(t)) {
      const rows: string[][] = [];
      while (i < src.length && /^\s*\|.*\|/.test(src[i])) {
        if (!isTableDivider(src[i])) rows.push(splitTableRow(src[i]));
        i++;
      }
      if (rows.length) items.push({ kind: "table", rows });
      continue;
    }
    const h = t.match(/^(#{1,3})\s+(.*)$/);
    if (h) {
      const level = h[1].length;
      items.push({ kind: "line", text: h[2].trim(), bold: true, size: level === 1 ? H1_SIZE : level === 2 ? H2_SIZE : H3_SIZE, bullet: false, quote: false, gap: level === 1 ? 8 : 12, h1: level === 1, h2: level === 2 });
      i++; continue;
    }
    if (t.startsWith(">")) {
      items.push({ kind: "line", text: t.replace(/^>\s?/, "").replace(/\*\*/g, ""), bold: true, size: BODY_SIZE, bullet: false, quote: true, gap: 5, h1: false, h2: false });
      i++; continue;
    }
    const li = t.match(/^[-*·]\s+(.*)$/) || t.match(/^\d+[.)]\s+(.*)$/);
    if (li) {
      items.push({ kind: "line", text: li[1].replace(/\*\*/g, ""), bold: false, size: BODY_SIZE, bullet: true, quote: false, gap: 3, h1: false, h2: false });
      i++; continue;
    }
    items.push({ kind: "line", text: t.replace(/\*\*/g, "").replace(/`/g, ""), bold: false, size: BODY_SIZE, bullet: false, quote: false, gap: 5, h1: false, h2: false });
    i++;
  }
  return items;
}

interface FontLike { widthOfTextAtSize(t: string, s: number): number }

/**
 * 정확한 폰트 메트릭 기반 줄바꿈 (CJK 대응).
 * 기존 글자수 추정 방식은 라틴 문자가 섞이면 넘치거나 여백이 생겼다 — 폭을 직접 잰다.
 */
function wrapText(text: string, size: number, maxWidth: number, font: FontLike): string[] {
  if (!text) return [""];
  if (font.widthOfTextAtSize(text, size) <= maxWidth) return [text];
  const out: string[] = [];
  let rest = text;
  while (font.widthOfTextAtSize(rest, size) > maxWidth) {
    // 이진 탐색 대신 선형 축소 — CJK는 1글자 단위라 충분히 빠름
    let cut = rest.length;
    while (cut > 1 && font.widthOfTextAtSize(rest.slice(0, cut), size) > maxWidth) cut--;
    // 문장부호 앞 줄바꿈 회피 (닫는 괄호·구두점이 줄 끝에 안 오게)
    while (cut > 1 && "、。」！？）】」・".includes(rest[cut - 1]) === false && "、。」！？）】」".includes(rest[cut])) cut--;
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  if (rest) out.push(rest);
  return out;
}

export async function generateReportPdf(opts: {
  userName: string;
  productName: string;
  templatePngPath: string;
  chapters: ReportChapter[];
  pillarsText: string;
  birthText: string;
  detailText?: string;
  /** 템플릿 회전 시드 — 주문번호 (같은 주문은 동일 조합, 주문마다 다른 조합) */
  orderId?: string;
}): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const jpFont = await loadJapaneseFont();
  if (jpFont) pdf.registerFontkit(fontkit);
  const font = jpFont ? await pdf.embedFont(jpFont, { subset: true }) : await pdf.embedFont(StandardFonts.Helvetica);
  const fontB = jpFont ? font : await pdf.embedFont(StandardFonts.HelveticaBold);

  const TEXT = rgb(0.1, 0.1, 0.11);
  const GRAY = rgb(0.45, 0.45, 0.47);
  const ACCENT = rgb(0.72, 0.06, 0.06);
  const CREAM = rgb(0.985, 0.97, 0.94);
  const INK = rgb(0.09, 0.09, 0.14);
  const maxWidth = A4W - MARGIN * 2;

  // ── 템플릿 풀 로드 + 주문별 회전 선택 ──
  const pool = await loadTemplatePool();
  const seed = stableHash(opts.orderId ?? opts.userName ?? "default");
  // 표지: 풀에서 시드 선택 (상품 고정 매핑 대신 주문마다 회전 — "같은 템플릿만 사용" 방지)
  const coverIdx = pool.length ? seed % pool.length : -1;
  const coverPath = coverIdx >= 0 ? pool[coverIdx] : opts.templatePngPath ? join(process.cwd(), "public", opts.templatePngPath.replace(/^[\\/]/, "")) : "";

  const embedImage = async (path: string | null) => {
    if (!path) return null;
    const bytes = await loadCoverImage(path);
    if (!bytes) return null;
    try {
      const sig = bytes[0] === 0x89 ? "png" : "jpg";
      return sig === "png" ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
    } catch {
      return null;
    }
  };

  /** 전면 템플릿 페이지 + 하단 정보 밴드 (표지·구분 페이지 공용) */
  const drawTemplatePage = async (imgPath: string | null, bandLines: { text: string; size: number; bold?: boolean; color?: ReturnType<typeof rgb> }[], overlayOpacity = 0.45) => {
    const page = pdf.addPage([A4W, A4H]);
    const img = await embedImage(imgPath);
    if (img) {
      const scale = Math.max(A4W / img.width, A4H / img.height);
      const dw = img.width * scale, dh = img.height * scale;
      page.drawImage(img, { x: (A4W - dw) / 2, y: (A4H - dh) / 2, width: dw, height: dh });
    } else {
      page.drawRectangle({ x: 0, y: 0, width: A4W, height: A4H, color: INK });
    }
    const bandH = 64 + bandLines.reduce((a, l) => a + l.size * 1.5, 0);
    page.drawRectangle({ x: 0, y: 0, width: A4W, height: bandH, color: rgb(0.04, 0.04, 0.08), opacity: overlayOpacity + 0.25 });
    let by = bandH - 44;
    for (const l of bandLines) {
      page.drawText(l.text, { x: MARGIN, y: by, size: l.size, font: l.bold ? fontB : font, color: l.color ?? rgb(1, 1, 1) });
      by -= l.size * 1.5;
    }
    return page;
  };

  // ── 1) 표지: 회전된 템플릿 + 겹침 없는 정보 밴드 ──
  await drawTemplatePage(
    coverPath,
    [
      { text: opts.userName ? `${opts.userName} 様` : "お客様", size: 27, bold: true },
      { text: opts.productName, size: 15 },
      { text: opts.birthText, size: 11, color: rgb(0.88, 0.88, 0.9) },
      { text: "四柱推命◆ほしよみ堂の占い", size: 10, color: rgb(0.8, 0.8, 0.84) },
    ],
    0.3
  );

  // ── 2) 명식 페이지 (크림 배경, 여유 레이아웃) ──
  const chart = pdf.addPage([A4W, A4H]);
  chart.drawRectangle({ x: 0, y: 0, width: A4W, height: A4H, color: CREAM });
  chart.drawText("四柱推命　命式", { x: MARGIN, y: A4H - 92, size: 21, font: fontB, color: TEXT });
  chart.drawText(opts.birthText, { x: MARGIN, y: A4H - 122, size: 11.5, font, color: GRAY });
  let cy = A4H - 176;
  for (const line of opts.pillarsText.split("\n")) {
    if (line.trim()) {
      for (const w of wrapText(line, 14, maxWidth, font)) {
        chart.drawText(w, { x: MARGIN, y: cy, size: 14, font, color: TEXT });
        cy -= 27;
      }
    } else {
      cy -= 12;
    }
  }
  chart.drawText("本レポートは、韓国伝統・四柱推命の計算エンジンによる命式分析と、専門的な解釈を組み合わせたものです。", {
    x: MARGIN, y: 60, size: 9.5, font, color: GRAY,
  });

  // ── 3) 흐르는 본문 엔진 (수정: 새 페이지 참조 전환 버그 제거 — 모든 섹션이 동일 로직 사용) ──
  interface Ctx { page: ReturnType<PDFDocument["addPage"]>; y: number }
  const ctx: Partial<Ctx> = {};
  const pageOf = () => ctx.page as Ctx["page"];

  const newBodyPage = () => {
    ctx.page = pdf.addPage([A4W, A4H]);
    ctx.y = A4H - MARGIN - 14;
    // 페이지 번호는 생성 즉시 하단에 (누락·겹침 없음)
    ctx.page.drawText(`- ${pdf.getPageCount() - 1} -`, { x: A4W / 2 - 14, y: 26, size: 9, font, color: GRAY });
  };
  const ensure = (h: number) => {
    if (ctx.page === undefined || ctx.y! - h < MARGIN + 34) newBodyPage();
  };

  /** 구조화 라인 스트림을 흐르게 그린다 — 헤더/인용/불릿 스타일 포함 */
  const flowLines = (lines: Line[]) => {
    for (const line of lines) {
      if (line.gap > 0) ctx.y! -= line.gap;
      if (!line.text) continue;
      const wrapped = wrapText(line.text, line.size, maxWidth - (line.quote ? 18 : 0) - (line.bullet ? 14 : 0), font);
      for (let wi = 0; wi < wrapped.length; wi++) {
        ensure(LINE_H);
        const pg = pageOf();
        const indent = (line.bullet ? 14 : 0) + (line.quote ? 18 : 0);
        if (line.quote) {
          pg.drawRectangle({ x: MARGIN, y: ctx.y! - 4, width: 3, height: LINE_H - 5, color: ACCENT });
        }
        pg.drawText((line.bullet && wi === 0 ? "・" : "") + wrapped[wi], {
          x: MARGIN + indent,
          y: ctx.y!,
          size: line.size,
          font: line.bold ? fontB : font,
          color: line.quote ? ACCENT : TEXT,
        });
        ctx.y! -= LINE_H + (line.size > BODY_SIZE ? 4 : 0);
      }
    }
  };

  /**
   * 마크다운 표를 진짜 표로 렌더링 — 격자·헤더 행 음영·셀 패딩.
   * 셀 텍스트는 폭에 맞춰 줄바꿈되고, 표가 페이지에 안 들어가면 통째로 다음 페이지로.
   */
  const flowTable = (rows: string[][]) => {
    if (!rows.length) return;
    const colN = Math.max(...rows.map((r) => r.length));
    const gap = 6;
    const pad = 7;
    const cellSize = 10.5;
    const colW = (maxWidth - gap * (colN - 1)) / colN;
    const innerW = colW - pad * 2;
    // 각 셀 줄바꿈 미리 계산 → 행 높이 산출
    const cellLines = rows.map((r) =>
      Array.from({ length: colN }, (_, c) => wrapText(r[c] ?? "", cellSize, innerW, font))
    );
    const rowHs = cellLines.map((r) => Math.max(...r.map((cl) => cl.length)) * 15 + pad * 2);
    const tableH = rowHs.reduce((a, b) => a + b, 0) + gap * (rows.length - 1);
    // 표 전체가 현재 페이지에 들어가지 않으면 다음 페이지로 (분할 방지 — 명식 표는 짧다)
    if (ctx.page !== undefined && ctx.y! - tableH < MARGIN + 34) newBodyPage();
    ensure(tableH);
    let ty = ctx.y!;
    for (let ri = 0; ri < rows.length; ri++) {
      const rh = rowHs[ri];
      for (let ci = 0; ci < colN; ci++) {
        const cx = MARGIN + ci * (colW + gap);
        // 셀 배경: 헤더 행(첫 행)은 잉크, 나머지는 옅은 회색 교차
        const bg = ri === 0 ? INK : ri % 2 === 0 ? rgb(0.955, 0.955, 0.965) : rgb(0.985, 0.985, 0.99);
        pageOf().drawRectangle({ x: cx, y: ty - rh, width: colW, height: rh, color: bg });
        const txtColor = ri === 0 ? rgb(1, 1, 1) : TEXT;
        const ls = cellLines[ri][ci];
        let ly = ty - pad - 11;
        for (const w of ls) {
          pageOf().drawText(w, { x: cx + pad, y: ly, size: cellSize, font: ri === 0 ? fontB : font, color: txtColor });
          ly -= 15;
        }
      }
      ty -= rh + gap;
    }
    ctx.y = ty - 4; // 표 다음 여백
  };

  /** FlowItem 스트림 렌더링 — 라인과 표를 모두 처리 */
  const flowItems = (items: FlowItem[]) => {
    for (const it of items) {
      if (it.kind === "table") flowTable(it.rows);
      else flowLines([it]);
    }
  };

  /** 챕터 첫 페이지 상단 헤더 밴드 — 가독성·구조를 높인다 */
  const chapterHeader = (title: string) => {
    newBodyPage();
    const pg = pageOf();
    const h = 46;
    pg.drawRectangle({ x: 0, y: A4H - h, width: A4W, height: h, color: INK });
    // 제목이 밴드 폭을 넘으면 잘라버리지 말고 축소해 전부 표시 (겹침·잘림 방지)
    const bandMax = A4W - MARGIN * 2 - 24;
    const titleSize = font.widthOfTextAtSize(title, 13) > bandMax
      ? Math.max(9.5, 13 * (bandMax / font.widthOfTextAtSize(title, 13)))
      : 13;
    pg.drawText(title, { x: MARGIN, y: A4H - 30, size: titleSize, font: fontB, color: rgb(1, 1, 1) });
    ctx.y = A4H - h - 30;
  };

  // ── 4) 命式詳細 (버그 수정: 이전 코드는 새 페이지를 만들고도 이전 page에 그려 겹침 발생) ──
  if (opts.detailText) {
    chapterHeader("命式詳細と読み方");
    flowItems(parseMarkdown(opts.detailText));
  }

  // ── 5) 챕터 본문 + 5챕터마다 템플릿 구분 페이지 (회전) ──
  const dividerEvery = 5;
  let dividerCount = 0;
  for (let ci = 0; ci < opts.chapters.length; ci++) {
    const ch = opts.chapters[ci];
    chapterHeader(ch.title);
    flowItems(parseMarkdown(ch.content));

    if ((ci + 1) % dividerEvery === 0 && ci + 1 < opts.chapters.length) {
      // 구분 페이지: 풀에서 표지와 겹치지 않게 회전 선택
      const idx = pool.length ? (seed + ++dividerCount) % pool.length : -1;
      const nextStart = ci + 2;
      const nextEnd = Math.min(ci + dividerEvery, opts.chapters.length);
      await drawTemplatePage(
        idx >= 0 ? pool[idx] : null,
        [
          { text: `第${nextStart}章 〜 第${nextEnd}章`, size: 20, bold: true },
          { text: "四柱推命◆ほしよみ堂の占い", size: 10, color: rgb(0.85, 0.85, 0.88) },
        ],
        0.35
      );
    }
  }

  return await pdf.save();
}
