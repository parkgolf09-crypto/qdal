import { PDFDocument, PDFFont, rgb, StandardFonts } from "pdf-lib";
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
/** 사용자 지정 레이아웃 수치 (2026-09-15 2차): 상60/하50/좌우40pt, 본문 10.5pt·행간 1.8배 */
const MARGIN = 56;
const MARGIN_TOP = 60;
const MARGIN_BOTTOM = 50;
const BODY_SIZE = 10.5;
const LINE_H = BODY_SIZE * 1.8; // 18.9 — 일본어 표준 행간 1.8배
const H1_SIZE = 17;
const H2_SIZE = 15;
const H3_SIZE = 14;
/** 명식 격자 박스 공용 (어두운 패널 위에도 흰 종이 카드로 읽히게) */
const COL_BORDER = rgb(0.8, 0.8, 0.8);    // 격자 박스 테두리
const GRID_INK = rgb(0.09, 0.09, 0.14);   // 격자 박스 안 한자 잉크

/**
 * 콘텐츠 페이지 테마 — 템플릿(그림 바탕)을 전면 깔고 그 위에 반투명 패널을 얹고
 * 해석 글자를 패널 안에 넣는 구조. 어두운 그림 템플릿엔 다크 패널+밝은 글자,
 * 밝은 그림 템플릿엔 라이트 패널+어두운 글자.
 */
interface PdfTheme {
  panel: { color: ReturnType<typeof rgb>; opacity: number; border: ReturnType<typeof rgb> };
  pageNum: ReturnType<typeof rgb>;
  body: ReturnType<typeof rgb>;
  muted: ReturnType<typeof rgb>;
  accent: ReturnType<typeof rgb>;
  headerBox: { color: ReturnType<typeof rgb>; opacity: number };
  headerNum: ReturnType<typeof rgb>;
  headerTitle: ReturnType<typeof rgb>;
  divider: ReturnType<typeof rgb>; dividerOpacity: number;
  table: {
    headerBg: ReturnType<typeof rgb>; headerBgOpacity: number; headerText: ReturnType<typeof rgb>;
    zebra: ReturnType<typeof rgb>; zebraOpacity: number;
    alt: ReturnType<typeof rgb>; altOpacity: number;
    border: ReturnType<typeof rgb>; borderOpacity: number; text: ReturnType<typeof rgb>;
  };
  chart: { sub: ReturnType<typeof rgb>; label: ReturnType<typeof rgb>; note: ReturnType<typeof rgb> };
}

/** 밝은 배경 템플릿 — 파일명에 이 이름이 있으면 라이트 테마(어두운 글자)로 렌더링 */
const LIGHT_TEMPLATES = ["golden-dawn"];
function isLightTemplate(path: string): boolean {
  return LIGHT_TEMPLATES.some((n) => path.toLowerCase().includes(n));
}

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
 * 템플릿 풀 — public/templates의 디자인 템플릿 이미지 전부.
 * "항상 같은 템플릿"을 쓰지 않고 주문마다 돌아가면서 사용하기 위한 풀.
 */
/**
 * 리포트에 절대 사용 금지 이미지 — 웹페이지 전체 스크린샷·프로모션 카드 등
 * A4 디자인 템플릿이 아닌 파일. 파일명 일부라도 매치되면 풀에서 제외되고
 * 개별 지정(templatePngPath)으로도 차단된다 (2026-09-15: 19페이지 다음
 * 청월당 웹페이지 캡처가 구분 페이지로 인쇄된 사고의 재발 방지).
 */
const FORBIDDEN_TEMPLATE_PATTERNS = [
  /screencapture/i,
  /cheongwoldang/i,
  /screenshot/i,
  /capture-?\d{4}/i,
];
function isForbiddenTemplate(path: string): boolean {
  return FORBIDDEN_TEMPLATE_PATTERNS.some((re) => re.test(path));
}

async function loadTemplatePool(): Promise<string[]> {
  try {
    const dir = join(process.cwd(), "public", "templates");
    const files = await readdir(dir);
    return files
      .filter((f) => /\.(jpg|jpeg|png)$/i.test(f) && !isForbiddenTemplate(f))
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
let cachedKrFont: Uint8Array | null = null;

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

/**
 * 한글 폰트 (Noto Sans KR TTF) — 표지 고객명이 한국어(김태광 등)일 때 사용.
 * YuGothic에는 한글 글리프가 없어 표지 이름이 □□□로 깨지던 문제 수정 (2026-09-15).
 */
async function loadKoreanFont(): Promise<Uint8Array | null> {
  if (cachedKrFont) return cachedKrFont;
  try {
    const data = await readFile(join(process.cwd(), "public", "fonts", "NotoSansKR-Regular.ttf"));
    cachedKrFont = new Uint8Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
    return cachedKrFont;
  } catch {
    return null;
  }
}

/** 텍스트에 한글(가-힣)이 포함돼 있는지 — 폰트 선택용 */
function containsHangul(s: string): boolean {
  return /[가-힣]/.test(s);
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
  const krFont = jpFont ? await loadKoreanFont() : null;
  if (jpFont) pdf.registerFontkit(fontkit);
  const font = jpFont ? await pdf.embedFont(jpFont, { subset: true }) : await pdf.embedFont(StandardFonts.Helvetica);
  const fontB = jpFont ? font : await pdf.embedFont(StandardFonts.HelveticaBold);
  // 고객명에 한글이 있으면 한글 폰트를 추가 임베드 (없으면 기본 폰트로 폴백)
  const nameHasHangul = containsHangul(opts.userName ?? "");
  const fontKr = krFont && nameHasHangul ? await pdf.embedFont(krFont, { subset: true }) : font;

  const INK = rgb(0.09, 0.09, 0.14);
  const maxWidth = A4W - MARGIN * 2;

  // ── 템플릿 풀 로드 + 주문별 회전 선택 ──
  const pool = await loadTemplatePool();
  const seed = stableHash(opts.orderId ?? opts.userName ?? "default");
  // 표지: 풀에서 시드 선택 (상품 고정 매핑 대신 주문마다 회전 — "같은 템플릿만 사용" 방지)
  const coverIdx = pool.length ? seed % pool.length : -1;
  // 금지 패턴이 걸린 개별 지정은 무시하고 풀에서 대체 선택 (이중 방어)
  const requestedPath = opts.templatePngPath && !isForbiddenTemplate(opts.templatePngPath)
    ? join(process.cwd(), "public", opts.templatePngPath.replace(/^[\\/]/, ""))
    : "";
  const coverPath = coverIdx >= 0 && !isForbiddenTemplate(pool[coverIdx]) ? pool[coverIdx] : requestedPath;

  // ── 콘텐츠 페이지 테마: 표지로 선택된 템플릿의 톤에 따라 다크/라이트 ──
  const lightBg = isLightTemplate(coverPath);
  const theme: PdfTheme = lightBg
    ? {
        panel: { color: rgb(1, 1, 1), opacity: 0.88, border: rgb(0.6, 0.5, 0.3) },
        pageNum: rgb(0.45, 0.45, 0.45),
        body: rgb(0.1, 0.1, 0.1),
        muted: rgb(0.42, 0.42, 0.42),
        accent: rgb(0.72, 0.06, 0.06),
        headerBox: { color: rgb(0.955, 0.958, 0.965), opacity: 1 },
        headerNum: rgb(0.4, 0.4, 0.4),
        headerTitle: rgb(0.173, 0.243, 0.314),
        divider: rgb(0.878, 0.878, 0.878), dividerOpacity: 1,
        table: {
          headerBg: rgb(0.09, 0.09, 0.14), headerBgOpacity: 1, headerText: rgb(1, 1, 1),
          zebra: rgb(0.973, 0.976, 0.98), zebraOpacity: 1,
          alt: rgb(1, 1, 1), altOpacity: 1,
          border: rgb(0.8, 0.8, 0.8), borderOpacity: 1, text: rgb(0.1, 0.1, 0.1),
        },
        chart: { sub: rgb(0.45, 0.45, 0.45), label: rgb(0.173, 0.243, 0.314), note: rgb(0.4, 0.4, 0.4) },
      }
    : {
        panel: { color: rgb(0.05, 0.06, 0.1), opacity: 0.82, border: rgb(0.83, 0.65, 0.35) },
        pageNum: rgb(0.72, 0.72, 0.76),
        body: rgb(0.96, 0.95, 0.92),
        muted: rgb(0.78, 0.76, 0.72),
        accent: rgb(0.9, 0.72, 0.38),
        headerBox: { color: rgb(1, 1, 1), opacity: 0.1 },
        headerNum: rgb(0.8, 0.78, 0.74),
        headerTitle: rgb(0.95, 0.8, 0.45),
        divider: rgb(1, 1, 1), dividerOpacity: 0.25,
        table: {
          headerBg: rgb(1, 1, 1), headerBgOpacity: 0.16, headerText: rgb(1, 1, 1),
          zebra: rgb(1, 1, 1), zebraOpacity: 0.07,
          alt: rgb(1, 1, 1), altOpacity: 0,
          border: rgb(1, 1, 1), borderOpacity: 0.28, text: rgb(0.96, 0.95, 0.92),
        },
        chart: { sub: rgb(0.8, 0.78, 0.74), label: rgb(0.95, 0.8, 0.45), note: rgb(0.72, 0.7, 0.66) },
      };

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

  const embedCache = new Map<string, Awaited<ReturnType<typeof embedImage>>>();
  const embedImageCached = async (path: string | null) => {
    if (!path) return null;
    const hit = embedCache.get(path);
    if (hit !== undefined) return hit;
    const img = await embedImage(path);
    embedCache.set(path, img);
    return img;
  };

  /**
   * 콘텐츠 페이지 바탕 — 표지와 같은 그림 템플릿을 전면 깔고, 그 위에 반투명 패널을 얹는다.
   * 그림의 프레임·장식은 패널 바깥에 그대로 보이고, 해석 글자는 패널 안에서 읽힌다.
   */
  const bgImg = await embedImageCached(coverPath);
  const drawContentBackground = (page: ReturnType<PDFDocument["addPage"]>) => {
    if (bgImg) {
      const scale = Math.max(A4W / bgImg.width, A4H / bgImg.height);
      const dw = bgImg.width * scale, dh = bgImg.height * scale;
      page.drawImage(bgImg, { x: (A4W - dw) / 2, y: (A4H - dh) / 2, width: dw, height: dh });
    } else {
      page.drawRectangle({ x: 0, y: 0, width: A4W, height: A4H, color: theme.panel.color });
    }
    page.drawRectangle({
      x: 28, y: 28, width: A4W - 56, height: A4H - 56,
      color: theme.panel.color, opacity: theme.panel.opacity,
      borderColor: theme.panel.border, borderWidth: 1, borderOpacity: 0.4,
    });
  };

  /** 전면 템플릿 페이지 + 하단 정보 밴드 (표지·구분 페이지 공용) — nameFont로 한글명 대응 */
  const drawTemplatePage = async (imgPath: string | null, bandLines: { text: string; size: number; bold?: boolean; color?: ReturnType<typeof rgb>; font?: PDFFont; suffix?: string; suffixFont?: PDFFont }[], overlayOpacity = 0.45) => {
    const page = pdf.addPage([A4W, A4H]);
    const img = await embedImageCached(imgPath);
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
      page.drawText(l.text, { x: MARGIN, y: by, size: l.size, font: l.font ?? (l.bold ? fontB : font), color: l.color ?? rgb(1, 1, 1) });
      // 접미사(樣 등)는 별도 폰트로 — 한글 폰트에 様 글리프가 없어 □로 깨지던 것 수정
      if (l.suffix) {
        const w = (l.font ?? (l.bold ? fontB : font)).widthOfTextAtSize(l.text, l.size);
        page.drawText(l.suffix, { x: MARGIN + w + l.size * 0.3, y: by, size: l.size, font: l.suffixFont ?? fontB, color: l.color ?? rgb(1, 1, 1) });
      }
      by -= l.size * 1.5;
    }
    return page;
  };

  // ── 1) 표지: 회전된 템플릿 + 겹침 없는 정보 밴드 (한글명은 전용 폰트) ──
  await drawTemplatePage(
    coverPath,
    [
      { text: opts.userName ? opts.userName : "お客様", size: 27, bold: true, font: fontKr, suffix: "樣", suffixFont: fontB },
      { text: opts.productName, size: 15 },
      { text: opts.birthText, size: 11, color: rgb(0.88, 0.88, 0.9) },
      { text: "四柱推命◆ほしよみ堂の占い", size: 10, color: rgb(0.8, 0.8, 0.84) },
    ],
    0.3
  );

  // ── 2) 명식 페이지 (크림 배경 + 4주 격자 박스 — ☐ 깨짐 없는 실제 박스 렌더링) ──
  const chart = pdf.addPage([A4W, A4H]);
  drawContentBackground(chart);
  chart.drawText("四柱推命　命式", { x: MARGIN, y: A4H - 92, size: 21, font: fontB, color: theme.headerTitle });
  chart.drawText(opts.birthText, { x: MARGIN, y: A4H - 122, size: 11.5, font, color: theme.chart.sub });

  // 4주 격자: 天干/地支 각 글자를 박스 안에 배치 (사용자 지정 사양)
  const pillarRe = /^(年柱|月柱|日柱|時柱)[:：]\s*([^（\n(]+)(?:（([^）]*)）)?/;
  const pillRows = opts.pillarsText.split("\n").map((l) => l.match(pillarRe)).filter(Boolean) as RegExpMatchArray[];
  if (pillRows.length >= 3) {
    const gridTop = A4H - 156;
    const cellN = pillRows.length;
    const cellW = 72;
    const gridW = cellN * cellW + (cellN - 1) * 10;
    const gridX = (A4W - gridW) / 2;
    // 열 라벨 (年柱·月柱·日柱·時柱)
    pillRows.forEach((m, i) => {
      const x = gridX + i * (cellW + 10);
      const cw = cellW;
      chart.drawText(m[1], { x: x + cw / 2 - font.widthOfTextAtSize(m[1], 11) / 2, y: gridTop + 6, size: 11, font: fontB, color: theme.chart.label });
      // 天干 박스
      const stem = (m[2] ?? "").trim().charAt(0);
      chart.drawRectangle({ x, y: gridTop - 76, width: cw, height: 64, color: rgb(1, 1, 1), borderColor: COL_BORDER, borderWidth: 0.8 });
      chart.drawText(stem, { x: x + cw / 2 - font.widthOfTextAtSize(stem, 30) / 2, y: gridTop - 56, size: 30, font: fontB, color: GRID_INK });
      // 地支 박스
      const branch = (m[2] ?? "").trim().charAt(1);
      chart.drawRectangle({ x, y: gridTop - 144, width: cw, height: 64, color: rgb(1, 1, 1), borderColor: COL_BORDER, borderWidth: 0.8 });
      chart.drawText(branch, { x: x + cw / 2 - font.widthOfTextAtSize(branch, 30) / 2, y: gridTop - 124, size: 30, font: fontB, color: GRID_INK });
      // 읽기 (첫 행에만 읽기 데이터가 있으면 표기)
      if (m[3]) {
        const read = m[3].slice(0, 12);
        chart.drawText(read, { x: x + cw / 2 - font.widthOfTextAtSize(read, 8) / 2, y: gridTop - 158, size: 8, font, color: theme.chart.note });
      }
    });
  }

  // 격자 아래 텍스트 데이터 (용신·격국·오행·공망 등)
  let cy = A4H - 340;
  for (const line of opts.pillarsText.split("\n")) {
    if (!line.trim()) { cy -= 10; continue; }
    if (pillarRe.test(line)) continue; // 격자에 이미 표시됨
    for (const w of wrapText(line, 11.5, maxWidth, font)) {
      chart.drawText(w, { x: MARGIN, y: cy, size: 11.5, font, color: theme.body });
      cy -= 19;
    }
  }
  chart.drawText("本レポートは、韓国伝統・四柱推命の計算エンジンによる命式分析と、専門的な解釈を組み合わせたものです。", {
    x: MARGIN, y: 60, size: 9.5, font, color: theme.muted,
  });

  // ── 3) 흐르는 본문 엔진 (수정: 새 페이지 참조 전환 버그 제거 — 모든 섹션이 동일 로직 사용) ──
  interface Ctx { page: ReturnType<PDFDocument["addPage"]>; y: number }
  const ctx: Partial<Ctx> = {};
  const pageOf = () => ctx.page as Ctx["page"];

  const newBodyPage = () => {
    ctx.page = pdf.addPage([A4W, A4H]);
    drawContentBackground(ctx.page);
    ctx.y = A4H - MARGIN - 14;
    // 페이지 번호는 생성 즉시 하단에 (누락·겹침 없음)
    ctx.page.drawText(`- ${pdf.getPageCount() - 1} -`, { x: A4W / 2 - 14, y: 34, size: 9, font, color: theme.pageNum });
  };
  const ensure = (h: number) => {
    if (ctx.page === undefined || ctx.y! - h < MARGIN_BOTTOM) newBodyPage();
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
          pg.drawRectangle({ x: MARGIN, y: ctx.y! - 4, width: 3, height: LINE_H - 5, color: theme.accent });
        }
        pg.drawText((line.bullet && wi === 0 ? "・" : "") + wrapped[wi], {
          x: MARGIN + indent,
          y: ctx.y!,
          size: line.size,
          font: line.bold ? fontB : font,
          color: line.quote ? theme.accent : line.bold && line.size >= H2_SIZE ? theme.headerTitle : theme.body,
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
        // 셀 배경: 헤더 행 + 교차 음영 — 테마 팔레트(다크 템플릿 위에서도 읽히도록)
        const isHeader = ri === 0;
        const fill = isHeader ? theme.table.headerBg : ri % 2 === 0 ? theme.table.zebra : theme.table.alt;
        const fillOp = isHeader ? theme.table.headerBgOpacity : ri % 2 === 0 ? theme.table.zebraOpacity : theme.table.altOpacity;
        pageOf().drawRectangle({ x: cx, y: ty - rh, width: colW, height: rh, color: fill, opacity: fillOp, borderColor: theme.table.border, borderWidth: 0.5, borderOpacity: theme.table.borderOpacity });
        const txtColor = isHeader ? theme.table.headerText : theme.table.text;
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

  /**
   * 챕터 헤더 — 배경 박스(#F8F9FA) 안에 챕터 번호(11pt 회색) + 제목(16pt #2C3E50 볼드),
   * 하단 0.5pt 구분선. keep-with-content: 박스 + 본문 3줄이 현재 페이지에 안 들어가면
   * 제목만 덩그러니 남는 것을 막기 위해 통째로 다음 페이지로 넘긴다 (사용자 지정 사양).
   */
  const chapterHeader = (title: string, isFirst: boolean) => {
    const boxMax = A4W - MARGIN * 2 - 20;
    const titleSize = font.widthOfTextAtSize(title, 16) > boxMax
      ? Math.max(11, 16 * (boxMax / font.widthOfTextAtSize(title, 16)))
      : 16;
    const hasNum = /^第[一二三四五六七八九十百]+章/.test(title);
    // 박스 높이: 2단(번호+제목)은 상하 패딩 포함 산출, 1단은 기존 식
    const boxH = hasNum ? Math.ceil(12 + 11 + titleSize * 0.78 + 6 + 8) : Math.ceil(titleSize * 1.7 + 14);
    const keep = boxH + 26 + LINE_H * 3; // 박스 + 여백 + 본문 3줄
    if (isFirst || ctx.page === undefined) newBodyPage();
    else {
      if (ctx.y! - keep < MARGIN_BOTTOM) newBodyPage(); // 제목+3줄 keep-together
      else ctx.y! -= 20; // 챕터 사이 20pt 공백
    }
    const pg = pageOf();
    const boxTop = ctx.y!;
    pg.drawRectangle({ x: MARGIN, y: boxTop - boxH, width: A4W - MARGIN * 2, height: boxH, color: theme.headerBox.color, opacity: theme.headerBox.opacity });
    // 챕터 번호 (「第N章」이 제목에 있으면 그 앞부분을 회색으로 분리 표기)
    const numMatch = title.match(/^(第[一二三四五六七八九十百]+章)([\s\u3000]*)(.*)$/);
    if (numMatch) {
      const num = numMatch[1];
      const rest = numMatch[3];
      // 2단 배치: 번호(11pt) 위, 제목 아래 — 제목 베이스라인이 박스 안에 확실히 들어오게 산출
      const numBaseline = boxTop - 12 - 11;
      const titleBaseline = numBaseline - titleSize * 0.78 - 6;
      const numW = font.widthOfTextAtSize(num, 11);
      pg.drawText(num, { x: MARGIN + 10, y: numBaseline, size: 11, font, color: theme.headerNum });
      const restSize = font.widthOfTextAtSize(rest, titleSize) > boxMax - numW - 24
        ? Math.max(10, titleSize * ((boxMax - numW - 24) / font.widthOfTextAtSize(rest, titleSize)))
        : titleSize;
      pg.drawText(rest, { x: MARGIN + 10, y: titleBaseline, size: restSize, font: fontB, color: theme.headerTitle });
    } else {
      pg.drawText(title, { x: MARGIN + 10, y: boxTop - titleSize - 7, size: titleSize, font: fontB, color: theme.headerTitle });
    }
    // 챕터 간 구분선 0.5pt #E0E0E0
    pg.drawLine({ start: { x: MARGIN, y: boxTop - boxH - 4 }, end: { x: A4W - MARGIN, y: boxTop - boxH - 4 }, thickness: 0.5, color: theme.divider, opacity: theme.dividerOpacity });
    ctx.y = boxTop - boxH - 18;
  };

  // ── 4) 命式詳細 (버그 수정: 이전 코드는 새 페이지를 만들고도 이전 page에 그려 겹침 발생) ──
  if (opts.detailText) {
    chapterHeader("命式詳細と読み方", true);
    flowItems(parseMarkdown(opts.detailText));
  }

  // ── 5) 챕터 본문 + 5챕터마다 템플릿 구분 페이지 (회전) ──
  const dividerEvery = 5;
  let dividerCount = 0;
  for (let ci = 0; ci < opts.chapters.length; ci++) {
    const ch = opts.chapters[ci];
    chapterHeader(ch.title, ctx.page === undefined);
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
