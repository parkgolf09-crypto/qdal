import { PDFDocument, PDFFont, rgb, StandardFonts } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { sanitizeForPDF } from "./report-pipeline-sanitize";

export interface ReportChapter {
  id: string;
  title: string;
  content: string;
}

/** PDF 명식 페이지에 표시할 계산 엔진의 원본 값. 챕터 텍스트를 파싱하지 않는다. */
export interface MeishikiComputed {
  dayMaster: string;
  usefulGod: string;
  pillars: { label: string; pair: string; tenGod: string; stage: string; nayin: string }[];
  elements: { kanji: string; count: number }[];
  currentDaeyun: { ageRange: string; pillarHan: string; tenGod: string } | null;
}

const A4W = 595.28;
const A4H = 841.89;
/** 가독성 우선 레이아웃 (2026-10-27 수정): 본문 12pt, 행간 1.85배(22.2pt).
 *  이전 4.3배(51.6pt) 행간은 문장마다 거대한 공백을 만들어 "한 줄 걸러 읽히는" 지면이 됐고,
 *  같은 분량이 3배 가까운 페이지로 늘어나 내용이 끊겨 보였다(사용자 지적).
 *  실제 단행본·감정서와 같은 밀도로 조정하고, 연속된 본문 줄은 한 문단으로 병합한다. */
const MARGIN = 60;
const MARGIN_TOP = 72;
const MARGIN_BOTTOM = 64;
const BODY_SIZE = 12;
const LINE_H = BODY_SIZE * 1.85; // 22.2pt — 책 본문 수준 행간
/** 문단 첫 줄 들여쓰기(전각 1자) — 일본어 조판 관례 */
const PARAGRAPH_INDENT = BODY_SIZE;
/** 문단 사이 여백 */
const PARAGRAPH_GAP = 10;
const H1_SIZE = 19;
const H2_SIZE = 16;
const H3_SIZE = 14.5;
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
interface Line { text: string; bold: boolean; size: number; bullet: boolean; quote: boolean; gap: number; h1: boolean; h2: boolean; divider?: boolean }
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
    const h = t.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      const level = Math.min(h[1].length, 3); // 4~6단계는 h3 크기로 통일 (본문 대비 약한 강조)
      items.push({ kind: "line", text: h[2].trim(), bold: true, size: level === 1 ? H1_SIZE : level === 2 ? H2_SIZE : H3_SIZE, bullet: false, quote: false, gap: level === 1 ? 8 : 12, h1: level === 1, h2: level === 2 });
      i++; continue;
    }
    // 수평선(---): GPT가 섹션 구분에 사용 — 가는 구분선으로 렌더링
    if (/^\s*-{3,}\s*$/.test(t)) {
      items.push({ kind: "line", text: "", bold: false, size: BODY_SIZE, bullet: false, quote: false, gap: 4, h1: false, h2: false, divider: true });
      i++; continue;
    }
    // ■소제목: 파트 구조의 섹션 헤더 — h3 스타일로 강조
    if (/^■/.test(t)) {
      items.push({ kind: "line", text: t.replace(/^■\s*/, ""), bold: true, size: H3_SIZE, bullet: false, quote: false, gap: 12, h1: false, h2: false });
      i++; continue;
    }
    // Q&A 형식: Q는 강조(accent색은 렌더링 단계에서 bold+h2로 처리)
    const qa = t.match(/^(Q[:.：)]\s*.+)$/);
    if (qa) {
      items.push({ kind: "line", text: qa[1].trim(), bold: true, size: BODY_SIZE + 0.5, bullet: false, quote: false, gap: 10, h1: false, h2: false });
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
    const bodyText = t.replace(/\*\*/g, "").replace(/`/g, "");
    const prevItem = items[items.length - 1];
    if (
      prevItem && prevItem.kind === "line" && prevItem.text && !prevItem.bold &&
      !prevItem.bullet && !prevItem.quote && !prevItem.h1 && !prevItem.h2 && prevItem.size === BODY_SIZE
    ) {
      // 빈 줄 없이 이어진 본문 줄은 하나의 문단으로 병합한다.
      // (GPT가 문장마다 줄을 바꾸면 줄마다 별도 문단이 되어 문장이 끊겨 읽힌다)
      const joiner = /[。、！？）」』】]$/.test(prevItem.text) ? "" : /[A-Za-z0-9]$/.test(prevItem.text) ? " " : "";
      prevItem.text = `${prevItem.text}${joiner}${bodyText}`;
    } else {
      items.push({ kind: "line", text: bodyText, bold: false, size: BODY_SIZE, bullet: false, quote: false, gap: PARAGRAPH_GAP, h1: false, h2: false });
    }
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
  /** 계산 엔진에서 직접 계산된 명식 값 — meishiki 페이지의 하이라이트 원천 */
  meishiki?: MeishikiComputed;
  /** 템플릿 회전 시드 — 주문번호 (같은 주문은 동일 조합, 주문마다 다른 조합) */
  orderId?: string;
}): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  // 테스트용 고객명이 실발행 PDF의 표지·명식·본문에 새지 않도록 최종 출력에서 제거한다.
  // 실제 고객명은 그대로 유지하며, 알려진 테스트 표식만 고객 표시용 문구로 치환한다.
  const scrubCustomerText = (text: string): string => sanitizeForPDF(text);
  const stripProductMeta = (text: string): string => scrubCustomerText(text)
    .replace(/[（(]\s*\d+章(?:構成)?(?:・[^）)]*)?[）)]/g, "")
    .replace(/[（(]\s*約\d+ページ\s*[）)]/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  const safeUserName = scrubCustomerText(opts.userName ?? "");
  const safeProductName = stripProductMeta(opts.productName ?? "四柱推命鑑定");
  const safeBirthText = scrubCustomerText(opts.birthText ?? "");
  const safePillarsText = scrubCustomerText(opts.pillarsText ?? "");
  const safeDetailText = opts.detailText ? scrubCustomerText(opts.detailText) : opts.detailText;
  // 본문 첫 줄이 챕터 제목을 그대로 반복하면 삭제한다 — 헤더 박스 바로 아래에
  // 같은 제목이 한 번 더 인쇄되던 중복(사용자 지적).
  const stripLeadingTitle = (content: string, title: string): string => {
    const lines = content.split("\n");
    const norm = (s: string) => s.replace(/[\s\u3000#*「」『』]/g, "");
    let idx = 0;
    while (idx < lines.length && !lines[idx].trim()) idx++;
    if (idx < lines.length && norm(lines[idx]) === norm(title)) {
      return lines.slice(idx + 1).join("\n").replace(/^\s+/, "");
    }
    return content;
  };
  const safeChapters = opts.chapters.map((chapter) => {
    const cleanTitle = scrubCustomerText(chapter.title);
    return {
      ...chapter,
      title: cleanTitle,
      content: stripLeadingTitle(scrubCustomerText(chapter.content), cleanTitle),
    };
  });
  const jpFont = await loadJapaneseFont();
  const krFont = jpFont ? await loadKoreanFont() : null;
  if (jpFont) pdf.registerFontkit(fontkit);
  const font = jpFont ? await pdf.embedFont(jpFont, { subset: true }) : await pdf.embedFont(StandardFonts.Helvetica);
  const fontB = jpFont ? font : await pdf.embedFont(StandardFonts.HelveticaBold);
  // 고객명에 한글이 있으면 한글 폰트를 추가 임베드 (없으면 기본 폰트로 폴백)
  const nameHasHangul = containsHangul(safeUserName);
  const fontKr = krFont && nameHasHangul ? await pdf.embedFont(krFont, { subset: true }) : font;

  const INK = rgb(0.09, 0.09, 0.14);
  const maxWidth = A4W - MARGIN * 2;

  // ── 템플릿 풀 로드 + 주문별 회전 선택 ──
  const pool = await loadTemplatePool();
  const seed = stableHash(opts.orderId ?? (safeUserName || "default"));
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
        panel: { color: rgb(1, 1, 1), opacity: 0.94, border: rgb(0.6, 0.5, 0.3) },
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
        panel: { color: rgb(0.035, 0.045, 0.085), opacity: 0.94, border: rgb(0.83, 0.65, 0.35) },
        pageNum: rgb(0.72, 0.72, 0.76),
        body: rgb(1, 1, 1),
        muted: rgb(0.88, 0.86, 0.82),
        accent: rgb(0.9, 0.72, 0.38),
        headerBox: { color: rgb(1, 1, 1), opacity: 0.15 },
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

  /**
   * 표지 중앙 밴드 — 템플릿의 빈 금 프레임 안을 리포트 구성으로 채운다 (빈 템플릿 방지).
   * 중복 없는 문구: 상품명·챕터 수·3편 구성은 엔진 데이터에서 자동 생성 (GPT 호출 0회).
   */
  const nChapters = safeChapters.length;
  const chTitles = safeChapters.map((c) => c.title);
  const partRanges = [
    { label: "第一部", desc: "命式の構造とあなたの本質", from: 1, to: Math.min(10, nChapters) },
    { label: "第二部", desc: "恋愛・仕事・金運・健康の諸運", from: 11, to: Math.min(22, nChapters) },
    { label: "第三部", desc: "大運・実践プランと総括", from: 23, to: nChapters },
  ].filter((p) => p.from <= nChapters);
  const drawCoverCenter = async () => {
    if (pdf.getPageCount() < 1) return;
    const page = pdf.getPage(0);
    const bandX = 90;
    const bandW = A4W - bandX * 2;
    const bandY = 250;
    const bandHc = 400;
    page.drawRectangle({ x: bandX, y: bandY, width: bandW, height: bandHc, color: rgb(0.04, 0.04, 0.08), opacity: 0.55, borderColor: rgb(0.83, 0.65, 0.35), borderWidth: 1, borderOpacity: 0.55 });
    let yy = bandY + bandHc - 46;
    page.drawText("四柱推命　鑑定結果", { x: bandX + 24, y: yy, size: 16, font: fontB, color: rgb(0.95, 0.8, 0.45) });
    yy -= 16;
    page.drawLine({ start: { x: bandX + 24, y: yy }, end: { x: bandX + bandW - 24, y: yy }, thickness: 0.7, color: rgb(0.9, 0.72, 0.38), opacity: 0.7 });
    yy -= 34;
    for (const p of partRanges) {
      page.drawText(`■ ${p.label}（第${p.from}章〜第${p.to}章）`, { x: bandX + 24, y: yy, size: 12.5, font: fontB, color: rgb(1, 1, 1) });
      yy -= 20;
      page.drawText(p.desc, { x: bandX + 44, y: yy, size: 10.5, font, color: rgb(0.88, 0.88, 0.9) });
      yy -= 32;
    }
    // 리포트 이용 가이드 1줄
    page.drawText("※ 目次（次ページ）から各章のページに直接移動できます。", { x: bandX + 24, y: yy, size: 9.5, font, color: rgb(0.78, 0.78, 0.82) });
    // 하단에는 고객이 읽을 수 있는 브랜드명만 표시한다. 페이지 수·챕터 수 같은 내부 메타정보는 표지에서 제외한다.
    page.drawText("四柱推命◆ほしよみ堂の占い", { x: bandX + 24, y: bandY + 22, size: 9.5, font, color: rgb(0.85, 0.72, 0.4) });
  };

  // ── 1) 표지: 회전된 템플릿 + 겹침 없는 정보 밴드 (한글명은 전용 폰트) + 중앙 구성 밴드 ──
  await drawTemplatePage(
    coverPath,
    [
      { text: safeUserName ? safeUserName : "お客様", size: 27, bold: true, font: fontKr, suffix: safeUserName && safeUserName !== "お客様" ? "様" : "", suffixFont: fontB },
      { text: safeProductName, size: 15 },
      { text: safeBirthText, size: 11, color: rgb(0.88, 0.88, 0.9) },
    ],
    0.3
  );
  await drawCoverCenter();

  // ── 2) 명식 페이지 (크림 배경 + 4주 격자 박스 — ☐ 깨짐 없는 실제 박스 렌더링) ──
  const chart = pdf.addPage([A4W, A4H]);
  drawContentBackground(chart);
  chart.drawText("四柱推命　命式", { x: MARGIN, y: A4H - 92, size: 21, font: fontB, color: theme.headerTitle });
  chart.drawText(safeBirthText, { x: MARGIN, y: A4H - 122, size: 11.5, font, color: theme.chart.sub });

  // 4주 격자: 天干/地支 가 글자를 박스 안에 배치 + 십성·십이운성·납음 라벨 (빈 공간 없이)
  const pillarRe = /^(年柱|月柱|日柱|時柱)[:：]\s*([^（\n(]+)(?:（([^）]*)）)?/;
  const pillRows = safePillarsText.split("\n").map((l) => l.match(pillarRe)).filter(Boolean) as RegExpMatchArray[];
  if (pillRows.length >= 3) {
    const gridTop = A4H - 156;
    const cellN = pillRows.length;
    const cellW = 108;
    const gridW = cellN * cellW + (cellN - 1) * 14;
    const gridX = (A4W - gridW) / 2;
    pillRows.forEach((m, i) => {
      const x = gridX + i * (cellW + 14);
      const cw = cellW;
      chart.drawText(m[1], { x: x + cw / 2 - font.widthOfTextAtSize(m[1], 11) / 2, y: gridTop + 6, size: 11, font: fontB, color: theme.chart.label });
      // 天干 박스 + 십성 라벨 (박스 하단에)
      const stem = (m[2] ?? "").trim().charAt(0);
      chart.drawRectangle({ x, y: gridTop - 76, width: cw, height: 64, color: rgb(1, 1, 1), borderColor: COL_BORDER, borderWidth: 0.8 });
      chart.drawText(stem, { x: x + cw / 2 - font.widthOfTextAtSize(stem, 30) / 2, y: gridTop - 54, size: 30, font: fontB, color: GRID_INK });
      // 地支 박스
      const branch = (m[2] ?? "").trim().charAt(1);
      chart.drawRectangle({ x, y: gridTop - 144, width: cw, height: 64, color: rgb(1, 1, 1), borderColor: COL_BORDER, borderWidth: 0.8 });
      chart.drawText(branch, { x: x + cw / 2 - font.widthOfTextAtSize(branch, 30) / 2, y: gridTop - 122, size: 30, font: fontB, color: GRID_INK });
      // 읽기 (天干·地支 사이)
      if (m[3]) {
        const read = m[3].slice(0, 14);
        chart.drawText(read, { x: x + cw / 2 - font.widthOfTextAtSize(read, 7.5) / 2, y: gridTop - 80, size: 7.5, font, color: theme.chart.note });
      }
    });
  }

  // ── 명식 페이지 정보 밴드 + 계산 엔진 해석 요약 (GPT 0회) ──
  // 챕터 텍스트를 파싱하지 않고, 동일한 SajuResult에서 계산된 값을 직접 표시한다.
  const computed = opts.meishiki;

  const dayMasterJa = computed?.dayMaster ?? "計算値を命式表で確認";
  const elementJa = computed?.elements.length
    ? computed.elements.map((e) => `${e.kanji}${e.count}個`).join("・")
    : "五行の分布は命式表で確認できます";
  const yongJa = computed?.usefulGod ?? "調整軸";
  const strengthJa = "五行の分布と季節・通根を分けて判定";

  let cy = A4H - 356;
  // 1) 원국 한 줄 요약 — 계산값이 없어도 빈 공간을 만들지 않고 읽을 근거를 제공
  const summaryLine = computed
    ? `日干は「${dayMasterJa}」。${strengthJa}します。五行は${elementJa}として計算され、用神「${yongJa}」を判断軸に四柱の関係と現在の大運を生活場面へつなげて読み解きます。`
    : "四柱の配置を、日干・五行・格局・大運の順に確認し、用語の説明だけで終わらない生活上の意味へつなげます。";
  chart.drawText("◆ 命式のポイント", { x: MARGIN, y: cy, size: 13, font: fontB, color: theme.headerTitle });
  cy -= 24;
  for (const w of wrapText(summaryLine, 11.5, maxWidth, font)) {
    chart.drawText(w, { x: MARGIN, y: cy, size: 11.5, font, color: theme.body });
    cy -= 19;
  }
  cy -= 8;
  // 2) 3하이라이트 박스 (십성 구조 / 오행 / 대운 현재) — 챕터 1 텍스트에서 발췌한 값 사용
  const tenGodLine = computed?.pillars.length
    ? computed.pillars.map((p) => `${p.label} ${p.tenGod}`).join("・")
    : "十神は命式表と本文で確認します";
  const daeyunLine = computed?.currentDaeyun
    ? `${computed.currentDaeyun.ageRange}「${computed.currentDaeyun.pillarHan}」・${computed.currentDaeyun.tenGod}。現在の人生テーマとして本文で詳しく読みます。`
    : "現在の大運は本文の大運表で確認します";
  const highlights: { label: string; text: string }[] = [
    { label: "十神の配置", text: tenGodLine },
    { label: "五行分布", text: `${elementJa}。日干を中心に十神との関係を読み、数と強さを分けて確認します。` },
    { label: "現在の大運", text: daeyunLine },
  ];
  const boxW3 = (maxWidth - 24) / 3;
  const boxTop3 = cy;
  highlights.forEach((h, i) => {
    const bx = MARGIN + i * (boxW3 + 12);
    chart.drawRectangle({ x: bx, y: boxTop3 - 118, width: boxW3, height: 110, color: theme.panel.color, opacity: 0.55, borderColor: theme.panel.border, borderWidth: 0.7, borderOpacity: 0.5 });
    chart.drawText(h.label, { x: bx + 10, y: boxTop3 - 24, size: 10.5, font: fontB, color: theme.accent });
    let by3 = boxTop3 - 46;
    for (const w of wrapText(h.text, 9.5, boxW3 - 20, font)) {
      chart.drawText(w, { x: bx + 10, y: by3, size: 9.5, font, color: theme.body });
      by3 -= 15;
    }
  });
  cy = boxTop3 - 136;
  // 3) 리포트 안내 1줄
  const guideLine = `本鑑定は全${safeChapters.length}章構成。命式の基本から実践プランまで、段階的に深く解説します（目次は次ページ）。`;
  for (const w of wrapText(guideLine, 10.5, maxWidth, font)) {
    chart.drawText(w, { x: MARGIN, y: cy, size: 10.5, font, color: theme.muted });
    cy -= 17;
  }
  chart.drawText("本レポートは、韓国伝統・四柱推命の計算エンジンによる命式分析と、専門的な解釈を組み合わせたものです。", {
    x: MARGIN, y: 60, size: 9.5, font, color: theme.muted,
  });

  // ── 3) 목차 (TOC) 페이지 — 실제 페이지 번호를 넣기 위해 2-pass 빌드를 사용한다.
  // pass 1: 목차 자리 표시자 1페이지를 두고 전체를 렌더링해 챕터 시작 페이지를 기록
  // pass 2: 같은 PDFDocument를 새로 만들어, 기록된 페이지 번호로 목차를 채우고 본문을 다시 렌더링.
  // (렌더링이 결정적이므로 두 pass의 페이지 배치는 동일하게 유지된다)
  interface Ctx { page: ReturnType<PDFDocument["addPage"]>; y: number }
  const chapterPages: number[] = []; // 각 챕터의 시작 페이지 (1-based 표시 번호)

  const ctx: Partial<Ctx> = {};
  const pageOf = () => ctx.page as Ctx["page"];

  const newBodyPage = () => {
    ctx.page = pdf.addPage([A4W, A4H]);
    drawContentBackground(ctx.page);
    ctx.y = A4H - MARGIN_TOP - 6;
    // 페이지 번호는 생성 즉시 하단에 (누락·겹침 없음) — 본문 번호는 표지(1)·명식(2)·목차(3) 다음부터
    ctx.page.drawText(`- ${pdf.getPageCount() - 1} -`, { x: A4W / 2 - 14, y: 30, size: 9, font, color: theme.pageNum });
    // 러닝 헤더 — 상단에 상품명 (풀백: 없으면 브랜드명)
    const runHead = safeProductName || "四柱推命◆ほしよみ堂の占い";
    const rhSize = font.widthOfTextAtSize(runHead, 8.5) > maxWidth ? 7.5 : 8.5;
    ctx.page.drawText(runHead, { x: MARGIN, y: A4H - 40, size: rhSize, font, color: theme.muted, opacity: 0.85 });
    ctx.page.drawLine({ start: { x: MARGIN, y: A4H - 47 }, end: { x: A4W - MARGIN, y: A4H - 47 }, thickness: 0.5, color: theme.divider, opacity: theme.dividerOpacity });
  };
  const ensure = (h: number) => {
    if (ctx.page === undefined || ctx.y! - h < MARGIN_BOTTOM + 8) newBodyPage();
  };

  /** 고객용 PDF에서 해석 본문과 명식 근거를 시각적으로 분리하는 소제목 밴드. */
  const drawCustomerSectionHeading = (line: Line): boolean => {
    if (!line.text || !line.bold || line.size < H3_SIZE) return false;
    const isEvidence = /命式の根拠から読む本文|命式詳細と読み方|計算根拠|命式データ/.test(line.text);
    const isReading = /生まれ持った輪郭|この章の読み|個別解釈|詳しい背景/.test(line.text);
    if (!isEvidence && !isReading) return false;
    const height = 34;
    ensure(height + 10);
    const pg = pageOf();
    const top = ctx.y! - 4;
    const bg = isEvidence ? rgb(0.18, 0.19, 0.23) : theme.headerBox.color;
    const opacity = isEvidence ? 0.78 : theme.headerBox.opacity;
    pg.drawRectangle({
      x: MARGIN, y: top - height, width: maxWidth, height,
      color: bg, opacity, borderColor: theme.divider, borderWidth: 0.6, borderOpacity: 0.55,
    });
    pg.drawRectangle({
      x: MARGIN, y: top - height, width: 4, height,
      color: isEvidence ? theme.muted : theme.accent,
    });
    pg.drawText(line.text, {
      x: MARGIN + 14, y: top - 23, size: 12.5, font: fontB,
      color: isEvidence ? rgb(0.9, 0.9, 0.93) : theme.headerTitle,
    });
    ctx.y = top - height - 16;
    return true;
  };

  /** 구조화 라인 스트림을 흐르게 그린다 — 헤더/인용/불릿/구분선 스타일 포함 */
  const flowLines = (lines: Line[]) => {
    for (const line of lines) {
      if (drawCustomerSectionHeading(line)) continue;
      if (line.gap > 0) ctx.y! -= line.gap;
      if (!line.text) {
        if (line.divider) {
          ensure(14);
          pageOf().drawLine({ start: { x: MARGIN, y: ctx.y! }, end: { x: A4W - MARGIN, y: ctx.y! }, thickness: 0.5, color: theme.divider, opacity: theme.dividerOpacity });
          ctx.y! -= 14;
        }
        continue;
      }
      const isBodyParagraph = !line.bullet && !line.quote && !line.bold && line.size === BODY_SIZE;
      const wrapped = wrapText(line.text, line.size, maxWidth - (line.quote ? 18 : 0) - (line.bullet ? 14 : 0) - (isBodyParagraph ? PARAGRAPH_INDENT : 0), font);
      for (let wi = 0; wi < wrapped.length; wi++) {
        ensure(LINE_H);
        const pg = pageOf();
        const indent = (line.bullet ? 14 : 0) + (line.quote ? 18 : 0) + (wi === 0 && isBodyParagraph ? PARAGRAPH_INDENT : 0);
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
   * 셀 텍스트는 폭에 맞춰 줄바꿈되고, 표가 페이지에 안 들어가면:
   *  - 남은 공간에 행 높이의 60% 이상이 들어가면 → 현재 페이지에서 시작해 행 단위로 분할
   *    (장 절 끝 헤더+표 조합이 고아 페이지를 만드는 것 방지 — 2026-09-16)
   *  - 아니면 통째로 다음 페이지로.
   * 분할 시 두 번째 조각 위에 헤더 행을 반복해 표가 이어지는지 알 수 있게 한다.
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
    // 첫 열 헤더가 비어 있으면 "項目"으로 채운다 — 빈 머리칸이 결손처럼 보이던 문제.
    if (rows.length && !(rows[0][0] ?? "").trim()) rows[0][0] = "項目";
    const cellLines = rows.map((r) =>
      Array.from({ length: colN }, (_, c) => wrapText(r[c] ?? "", cellSize, innerW, font))
    );
    const rowHs = cellLines.map((r) => Math.max(...r.map((cl) => cl.length)) * 15 + pad * 2);
    const gapTotal = (n: number) => gap * Math.max(0, n - 1);
    const renderRows = (startIdx: number, endIdx: number, withHeader: boolean) => {
      const slice = (withHeader ? [rows[0], ...rows.slice(startIdx, endIdx)] : rows.slice(startIdx, endIdx));
      const sliceLines = (withHeader ? [cellLines[0], ...cellLines.slice(startIdx, endIdx)] : cellLines.slice(startIdx, endIdx));
      const sliceHs = sliceLines.map((r) => Math.max(...r.map((cl) => cl.length)) * 15 + pad * 2);
      const total = sliceHs.reduce((a, b) => a + b, 0) + gapTotal(slice.length);
      ensure(total);
      let ty = ctx.y!;
      for (let ri = 0; ri < slice.length; ri++) {
        const rh = sliceHs[ri];
        for (let ci = 0; ci < colN; ci++) {
          const cx = MARGIN + ci * (colW + gap);
          const isHeader = withHeader ? ri === 0 : startIdx === 0 && ri === 0;
          const fill = isHeader ? theme.table.headerBg : ri % 2 === 0 ? theme.table.zebra : theme.table.alt;
          const fillOp = isHeader ? theme.table.headerBgOpacity : ri % 2 === 0 ? theme.table.zebraOpacity : theme.table.altOpacity;
          pageOf().drawRectangle({ x: cx, y: ty - rh, width: colW, height: rh, color: fill, opacity: fillOp, borderColor: theme.table.border, borderWidth: 0.5, borderOpacity: theme.table.borderOpacity });
          const txtColor = isHeader ? theme.table.headerText : theme.table.text;
          const ls = sliceLines[ri][ci];
          let ly = ty - pad - 11;
          for (const w of ls) {
            pageOf().drawText(w, { x: cx + pad, y: ly, size: cellSize, font: isHeader ? fontB : font, color: txtColor });
            ly -= 15;
          }
        }
        ty -= rh + gap;
      }
      ctx.y = ty - 4;
    };

    const fullH = rowHs.reduce((a, b) => a + b, 0) + gapTotal(rows.length);
    if (ctx.page !== undefined) {
      const remaining = ctx.y! - (MARGIN + 34);
      if (remaining >= fullH) {
        renderRows(0, rows.length, false);
        return;
      }
      // 남은 공간에 "헤더+최소 2행"이 들어가면 분할 렌더링 — 아니면 통째 이월
      const headH = rowHs[0] + gap;
      let fit = 0;
      let acc = headH;
      for (let ri = 1; ri < rows.length; ri++) {
        if (acc + rowHs[ri] > remaining) break;
        acc += rowHs[ri] + gap;
        fit++;
      }
      if (fit >= 2) {
        renderRows(1, 1 + fit, true); // 헤더 반복 + 첫 fit개 행
        newBodyPage();
        renderRows(1 + fit, rows.length, true); // 나머지 행 + 헤더 반복
        return;
      }
      newBodyPage();
    }
    renderRows(0, rows.length, false);
  };

  /** FlowItem 스트림 렌더링 — 라인과 표를 모두 처리 */
  const flowItems = (items: FlowItem[]) => {
    for (const it of items) {
      if (it.kind === "table") flowTable(it.rows);
      // 긴 문단(3줄 이상 예상)은 통째 이월 대상 — 고아 1~2줄 방지
      else if (it.text && it.size >= BODY_SIZE) flowLinesKeepTogether(it);
      else flowLines([it]);
    }
  };

  /**
   * 문단 고아 방지 (2026-09-16): 한 문단(라인 묶음)이 페이지에 다 들어가지 않아
   * 1~2줄만 다음 페이지로 넘어가게 되면, 이전 줄들과 함께 통째로 다음 페이지로 이동시킨다.
   * 페이지 하단에 최소 3줄(LINE_H*3)의 여유가 없으면 문단 전체를 새 페이지로.
   */
  const flowLinesKeepTogether = (line: Line) => {
    if (drawCustomerSectionHeading(line)) return;
    const isBodyParagraph = !line.bullet && !line.quote && !line.bold && line.size === BODY_SIZE;
    const wrapped = wrapText(line.text, line.size, maxWidth - (line.quote ? 18 : 0) - (line.bullet ? 14 : 0) - (isBodyParagraph ? PARAGRAPH_INDENT : 0), font);
    // 소제목은 뒤에 본문 3줄이 따라올 공간까지 확보한다 — 페이지 맨 아래에 소제목만 남는 고아 방지.
    const keepWithNext = line.bold && line.size >= H3_SIZE ? LINE_H * 3 : 0;
    const need = line.gap + keepWithNext + wrapped.length * (LINE_H + (line.size > BODY_SIZE ? 4 : 0));
    // 문단 통째 이월: 페이지 상단(첫 줄 위치)이 아니고, 이 문단이 현재 페이지에 끝까지 들어가지
    // 않으면(2줄 이상 넘침) 문단 전체를 새 페이지로 — 1~2줄 고아 방지.
    const pageTopY = A4H - MARGIN_TOP - 6;
    const isPageStart = ctx.y! > pageTopY - 40;
    const overflow = need - (ctx.y! - (MARGIN_BOTTOM + 8));
    if (ctx.page !== undefined && !isPageStart && overflow > LINE_H * 0.6) {
      newBodyPage();
    }
    if (line.gap > 0) ctx.y! -= line.gap;
    for (let wi = 0; wi < wrapped.length; wi++) {
      const w = wrapped[wi];
      ensure(LINE_H);
      const pg = pageOf();
      pg.drawText(w, {
        x: MARGIN + (line.bullet ? 14 : 0) + (line.quote ? 18 : 0) + (wi === 0 && isBodyParagraph ? PARAGRAPH_INDENT : 0),
        y: ctx.y!,
        size: line.size,
        font: line.bold ? fontB : font,
        color: line.quote ? theme.accent : line.bold && line.size >= H2_SIZE ? theme.headerTitle : theme.body,
      });
      ctx.y! -= LINE_H + (line.size > BODY_SIZE ? 4 : 0);
    }
  };

  /**
   * 챕터 헤더 — 배경 박스 안에 챕터 번호(11pt) + 제목(볼드), 하단 0.5pt 구분선.
   * 가독성 사양 (2026-09-15 3차): 모든 챕터는 항상 새 페이지에서 시작하고,
   * 시작 페이지를 chapterPages에 기록해 목차의 실제 페이지 번호로 쓴다.
   */
  const chapterHeader = (title: string, isFirst: boolean, chapterIdx = -1) => {
    const boxMax = A4W - MARGIN * 2 - 20;
    const titleSize = font.widthOfTextAtSize(title, 18) > boxMax
      ? Math.max(12, 18 * (boxMax / font.widthOfTextAtSize(title, 18)))
      : 18;
    const hasNum = /^第[一二三四五六七八九十百]+章/.test(title);
    // 박스 높이: 2단(번호+제목)은 상하 패딩 포함 산출, 1단은 기존 식
    const boxH = hasNum ? Math.ceil(14 + 12 + titleSize * 0.78 + 8 + 10) : Math.ceil(titleSize * 1.8 + 16);
    // 챕터는 앞 챕터 뒤에 이어서 배치한다(책과 같은 흐름).
    // 이전에는 챕터마다 새 페이지를 강제해, 분량이 짧은 장이 끝나면 페이지 절반이
    // 비는 지면이 생겼다(사용자 지적). 헤더 + 첫 5줄이 들어갈 공간이 없을 때만 새 페이지.
    const headerNeeds = boxH + 22 + LINE_H * 5;
    if (ctx.page === undefined || ctx.y! - headerNeeds < MARGIN_BOTTOM + 8) newBodyPage();
    else ctx.y! -= 16; // 앞 본문과 헤더 사이 여백
    if (chapterIdx >= 0) chapterPages[chapterIdx] = pdf.getPageCount() - 1; // 표시 번호(페이지 인덱스+1)는 하단에서 통일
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
    pg.drawLine({ start: { x: MARGIN, y: boxTop - boxH - 5 }, end: { x: A4W - MARGIN, y: boxTop - boxH - 5 }, thickness: 0.5, color: theme.divider, opacity: theme.dividerOpacity });
    ctx.y = boxTop - boxH - 22;
  };

  // ── 4+5) 본문 렌더링 ──
  const renderAll = async () => {
    if (safeDetailText) {
      chapterHeader("命式詳細と読み方", true);
      flowItems(parseMarkdown(safeDetailText));
    }

    // 챕터마다 새 페이지 + 5챕터마다 목차·원국이 들어간 구분 페이지
    const dividerEvery = 5;
    for (let ci = 0; ci < safeChapters.length; ci++) {
      const ch = safeChapters[ci];
      chapterHeader(ch.title, ctx.page === undefined, ci);
      flowItems(parseMarkdown(ch.content));

      if ((ci + 1) % dividerEvery === 0 && ci + 1 < safeChapters.length) {
        // 구분 페이지: 다음 섹션의 챕터 목록 + 원국 격자를 넣어 "빈 템플릿"이 되지 않게 한다
        // 한 주문 안에서는 표지에서 선택한 하나의 템플릿만 사용한다.
        // 이전에는 섹션 구분 페이지마다 pool의 다른 이미지를 선택해 고객 문서가
        // 여러 상품처럼 보이는 문제가 있었다.
        const nextStart = ci + 2;
        const nextEnd = Math.min(ci + dividerEvery, safeChapters.length);
        const sectionChapters = safeChapters.slice(ci + 1, Math.min(ci + dividerEvery, safeChapters.length));
        await drawSectionPage(coverPath, `第${nextStart}章 〜 第${nextEnd}章`, sectionChapters);
        ctx.page = undefined; // 구분 페이지 뒤 다음 챕터는 새 본문 페이지에서 시작
      }
    }
  };

  // ── 본문 렌더링: 챕터 시작 페이지를 기록하며 전체를 그린다 (목차는 이후 insertPage로 삽입) ──
  await renderAll();

  // 챕터 시작 페이지 기록 완료. 목차 페이지를 만들고 본문 앞에 삽입한다.
  // pdf-lib의 insertPage로 본문 페이지들 앞에 끼워 넣는다.
  // 표시 번호 = 하단에 찍힌 번호 = "페이지 추가 시점의 getPageCount()-1".
  // chapterPages에는 렌더링 당시의 그 값을 기록해 두었으므로 그대로 사용하면
  // 목차 번호 == 실제 하단 번호가 된다 (렌더링은 결정적이므로 위치 변동 없음).
  const tocEntries = safeChapters.map((ch, i) => ({
    num: (ch.title.match(/^(第[一二三四五六七八九十百]+章)/)?.[1] ?? `第${i + 1}章`),
    title: ch.title.replace(/^(第[一二三四五六七八九十百]+章)[\s\u3000]*/, ""),
    page: chapterPages[i] ?? 0,
  }));
  await buildTocPage(tocEntries);
  // addPage는 항상 맨 뒤에 추가하므로, 방금 만든 목차 페이지를 본문 시작 위치로 이동시킨다.
  // pdf-lib은 insertPage가 실제 순서를 바꾸지 않을 수 있어 removePage+insert 조합 대신
  // 페이지 객체를 직접 재배치한다 (표지0 · 명식1 · 목차2 · 본문3...).
  const pages = pdf.getPages();
  const toc = pages[pages.length - 1];
  pdf.removePage(pages.length - 1);
  const moved = await pdf.insertPage(2, toc);
  void moved;

  return await pdf.save();

  /** 목차 페이지 — 챕터 번호·제목·실제 페이지 번호 + 리더 안내 (장식 템플릿 배경 사용) */
  async function buildTocPage(entries: { num: string; title: string; page: number }[]): Promise<ReturnType<PDFDocument["addPage"]>> {
    const pg = pdf.addPage([A4W, A4H]);
    // 목차는 마지막에 insertPage로 위치가 조정되므로 배경도 여기서 그린다.
    // 목차 페이지 번호는 따로 표기하지 않는다 (본문 번호 체계와 충돌 방지)
    drawContentBackground(pg);
    pg.drawText("目次", { x: MARGIN, y: A4H - 96, size: 24, font: fontB, color: theme.headerTitle });
    pg.drawText("この鑑定書の構成", { x: MARGIN, y: A4H - 124, size: 11, font, color: theme.muted });
    pg.drawLine({ start: { x: MARGIN, y: A4H - 138 }, end: { x: A4W - MARGIN, y: A4H - 138 }, thickness: 1, color: theme.accent });
    let ty = A4H - 168;
    // 30개 챕터까지 한 목차 페이지에 수용하되, 본문보다 작은 행간으로
    // 제목·페이지 번호가 서로 겹치지 않게 한다.
    const rowH = 18.5;
    for (const e of entries) {
      if (ty < MARGIN_BOTTOM + 30) break; // 20~24챕터는 1페이지에 들어감
      pg.drawText(e.num, { x: MARGIN, y: ty, size: 10.5, font, color: theme.accent });
      const numW = font.widthOfTextAtSize(e.num, 10.5);
      const maxTitleW = maxWidth - numW - 46;
      const tSize = font.widthOfTextAtSize(e.title, 11.5) > maxTitleW
        ? Math.max(9.5, 11.5 * (maxTitleW / font.widthOfTextAtSize(e.title, 11.5)))
        : 11.5;
      pg.drawText(e.title, { x: MARGIN + numW + 10, y: ty, size: tSize, font, color: theme.body });
      // 점선 리더 + 페이지 번호
      const tW = font.widthOfTextAtSize(e.title, tSize);
      const dotStart = MARGIN + numW + 10 + tW + 8;
      const pageW = font.widthOfTextAtSize(String(e.page), 10.5);
      const dotEnd = A4W - MARGIN - pageW - 8;
      if (dotEnd > dotStart) {
        pg.drawLine({ start: { x: dotStart, y: ty + 3 }, end: { x: dotEnd, y: ty + 3 }, thickness: 0.7, color: theme.muted, opacity: 0.5, dashArray: [1.5, 3] });
      }
      pg.drawText(String(e.page), { x: A4W - MARGIN - pageW, y: ty, size: 10.5, font: fontB, color: theme.body });

      // 목차 행 전체를 내부 링크로 만든다. chapterPages는 목차 삽입 전
      // 본문 PDF 배열 인덱스이며, 목차는 그 배열의 index 2에 삽입된다.
      // pdf-lib의 페이지 객체 참조는 삽입 후에도 유지되므로, chapterPages의
      // 인덱스 자체가 실제 챕터 destination을 가리킨다.
      // 페이지를 다시 만들지 않고 PDF 내부 destination annotation만 추가하므로
      // 페이지 수·레이아웃·TOC 숫자는 변하지 않는다.
      const targetIndex = e.page;
      if (targetIndex >= 0 && targetIndex < pdf.getPageCount()) {
        const target = pdf.getPage(targetIndex);
        const link = pdf.context.obj({
          Type: "Annot",
          Subtype: "Link",
          Rect: [MARGIN - 6, ty - 6, A4W - MARGIN + 6, ty + rowH + 4],
          Border: [0, 0, 0],
          Dest: [target.ref, "Fit"],
        });
        const linkRef = pdf.context.register(link);
        pg.node.addAnnot(linkRef);
      }
      ty -= rowH;
    }
    pg.drawText("※ 命式詳細と読み方 は最初の章に先立って掲載されています。", { x: MARGIN, y: MARGIN_BOTTOM + 6, size: 9, font, color: theme.muted });
    return pg;
  }

  /** 구분 페이지 — 템플릿 아트 + 섹션 챕터 목록 + 원국 격자 (빈 템플릿 방지) */
  async function drawSectionPage(imgPath: string | null, sectionLabel: string, sectionChapters: ReportChapter[]): Promise<void> {
    const page = pdf.addPage([A4W, A4H]);
    const img = await embedImageCached(imgPath);
    if (img) {
      const scale = Math.max(A4W / img.width, A4H / img.height);
      const dw = img.width * scale, dh = img.height * scale;
      page.drawImage(img, { x: (A4W - dw) / 2, y: (A4H - dh) / 2, width: dw, height: dh });
    } else {
      page.drawRectangle({ x: 0, y: 0, width: A4W, height: A4H, color: INK });
    }
    // 중앙 반투명 패널 — 섹션 정보를 담는다
    page.drawRectangle({ x: 48, y: 120, width: A4W - 96, height: A4H - 300, color: theme.panel.color, opacity: 0.86, borderColor: theme.panel.border, borderWidth: 1, borderOpacity: 0.45 });
    let sy = A4H - 190;
    page.drawText(sectionLabel, { x: MARGIN + 8, y: sy, size: 21, font: fontB, color: theme.headerTitle });
    sy -= 14;
    page.drawLine({ start: { x: MARGIN + 8, y: sy }, end: { x: A4W - MARGIN - 8, y: sy }, thickness: 1, color: theme.accent });
    sy -= 30;
    page.drawText("この章では", { x: MARGIN + 8, y: sy, size: 11, font, color: theme.muted });
    sy -= 24;
    for (const ch of sectionChapters) {
      const num = ch.title.match(/^(第[一二三四五六七八九十百]+章)/)?.[1] ?? "";
      const rest = ch.title.replace(/^(第[一二三四五六七八九十百]+章)[\s\u3000]*/, "");
      page.drawText(num, { x: MARGIN + 8, y: sy, size: 11.5, font, color: theme.accent });
      const numW = font.widthOfTextAtSize(num, 11.5);
      const maxW = A4W - MARGIN * 2 - numW - 40;
      const rSize = font.widthOfTextAtSize(rest, 13) > maxW ? Math.max(10, 13 * (maxW / font.widthOfTextAtSize(rest, 13))) : 13;
      page.drawText(rest, { x: MARGIN + 8 + numW + 10, y: sy, size: rSize, font: fontB, color: theme.body });
      sy -= 27;
    }
    // 원국 (표지 데이터 재활용 — 무료 결과 페이지에서 보던 값)
    sy -= 12;
    page.drawText("あなたの四柱原局", { x: MARGIN + 8, y: sy, size: 11, font, color: theme.muted });
    sy -= 26;
    const pillarRe2 = /^(年柱|月柱|日柱|時柱)[:：]\s*([^（\n(]+)/;
    const rows = safePillarsText.split("\n").map((l) => l.match(pillarRe2)).filter(Boolean) as RegExpMatchArray[];
    if (rows.length >= 3) {
      const cw = 62, gap2 = 8;
      const gx = (A4W - (rows.length * cw + (rows.length - 1) * gap2)) / 2;
      rows.forEach((m, i) => {
        const x = gx + i * (cw + gap2);
        page.drawText(m[1], { x: x + cw / 2 - font.widthOfTextAtSize(m[1], 9.5) / 2, y: sy, size: 9.5, font: fontB, color: theme.chart.label });
        const pair = (m[2] ?? "").trim();
        page.drawRectangle({ x, y: sy - 52, width: cw, height: 48, color: rgb(1, 1, 1), opacity: 0.92, borderColor: COL_BORDER, borderWidth: 0.8 });
        page.drawText(pair, { x: x + cw / 2 - font.widthOfTextAtSize(pair, 20) / 2, y: sy - 40, size: 20, font: fontB, color: GRID_INK });
      });
    }
    // テンプレートの余白は「空白の装飾」にせず、この部で得られる読みどころに変える。
    // 本文の転載ではなく各章の冒頭一文を短く要約するため、章本文との重複も最小限にする。
    const overviewY = 342;
    page.drawRectangle({ x: MARGIN + 8, y: 108, width: A4W - MARGIN * 2 - 16, height: 218, color: theme.panel.color, opacity: 0.46, borderColor: theme.panel.border, borderWidth: 0.6, borderOpacity: 0.35 });
    page.drawText("この部の読みどころ", { x: MARGIN + 20, y: overviewY, size: 11, font: fontB, color: theme.accent });
    let oy = overviewY - 22;
    for (const ch of sectionChapters) {
      const raw = ch.content.replace(/^#{1,6}\\s+/gm, "").replace(/\\*\\*/g, "").split(/[。！？]/).map((s) => s.trim()).find((s) => s.length >= 20) ?? "命式データをもとに、日常の場面へ解釈をつなげます";
      const summary = raw.slice(0, 78) + (raw.length > 78 ? "…" : "");
      const num = ch.title.match(/^(第[一二三四五六七八九十百]+章)/)?.[1] ?? "";
      const overviewLines = wrapText(`${num} ${summary}`, 9.2, A4W - MARGIN * 2 - 40, font);
      // 줄 수만큼 세로 공간을 소비해 섹션 요약 박스 내부의 텍스트가 겹치지 않게 한다.
      for (const line of overviewLines) {
        if (oy < 128) break;
        page.drawText(line, { x: MARGIN + 20, y: oy, size: 9.2, font, color: theme.body });
        oy -= 18;
      }
      // 요약 항목 사이에 충분한 호흡을 둬 긴 문장이 다음 항목 제목과 만나지 않게 한다.
      oy -= 24;
      if (oy < 128) break;
    }
    page.drawText("四柱推命◆ほしよみ堂の占い", { x: MARGIN + 8, y: 88, size: 9.5, font, color: theme.muted });
  }
}
