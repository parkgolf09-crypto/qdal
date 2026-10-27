import { existsSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

type Chapter = { chapterId?: string; id?: string; chapterTitle?: string; title?: string; content?: string };
type Report = { chapters: Chapter[]; productTitle?: string };
const root = process.cwd();
// 관리자 검수용 비교 페이지이므로 public/(배포물)이 아니라 개발 산출물 폴더로 내놓는다.
// (public/에 쓰면 고객·검색엔진에 그대로 노출되고, 옛 표기·샘플 본문이 사이트에 남는다)
const outDir = join(root, "e2e-out");
mkdirSync(outDir, { recursive: true });

function read(path: string): Report {
  if (!existsSync(path)) throw new Error(`missing comparison input: ${path}`);
  return JSON.parse(readFileSync(path, "utf8")) as Report;
}
function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function title(c: Chapter, index: number): string {
  return String(c.chapterTitle ?? c.title ?? `第${index + 1}章`).trim();
}
function text(c: Chapter): string { return String(c.content ?? "").trim(); }
function paragraphs(value: string): string {
  return value.split(/\n{2,}/).filter(Boolean).map((p) => {
    const safe = esc(p).replace(/\n/g, "<br>");
    return /^#{1,6}\s/.test(p.trim()) ? `<h5>${safe.replace(/^#{1,6}\s*/, "")}</h5>` : `<p>${safe}</p>`;
  }).join("");
}
function flowHints(value: string): string[] {
  const hints: string[] = [];
  if (/[甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥]|日干|日主|五行|十神|大運|用神|命式/.test(value)) hints.push("計算根拠");
  if (/傾向|意味|表れ|読み|関係|相性|働き/.test(value)) hints.push("解釈");
  if (/例えば|たとえば|場面|日常|職場|家庭|連絡|会話|予定/.test(value)) hints.push("生活場面");
  if (/行動|実践するなら|試す|記録|整理|確認|始め|選んで|書いて|メモ/.test(value)) hints.push("行動");
  return hints.length ? hints : ["本文確認"];
}
function matchChapter(original: Report, improved: Report, index: number): Chapter {
  return improved.chapters[index] ?? { chapterTitle: title(original.chapters[index] ?? {}, index), content: "" };
}

const cases = [
  {
    id: "saju-light",
    label: "라이트 사주",
    source: join(root, "e2e-out", "saju-light.json"),
    improved: join(root, "e2e-out", "zero-api-products", "json", "saju-light.json"),
    questions: ["生まれ持った性質を一言で表すと何か", "人といるときと一人のときで何が違うか", "恋愛で繰り返しやすい失敗は何か", "自分に合う仕事の環境はどのようなものか", "お金を貯めにくくする習慣は何か", "生活で最初に変えるべき一つは何か"],
  },
  {
    id: "saju-compat",
    label: "궁합·재회",
    source: join(root, "e2e-out", "saju-compat-customer.json"),
    improved: join(root, "e2e-out", "zero-api-products", "json", "saju-compat.json"),
    questions: ["二人のうちどちらが先に気持ちを表しやすいか", "互いに安心できる生活のペースは何か", "連絡頻度と衝突を解く速さは合っているか", "結婚後のお金・家事・家族との境界をどう決めるか", "一緒に働くとき誰が決め、誰が調整するか", "復縁を望む前に確認すべき現実的な条件は何か", "返事がないときや関係が揺れたとき守る境界は何か"],
  },
];

const sections = cases.map((item) => {
  const original = read(item.source);
  const improved = read(item.improved);
  const count = Math.max(original.chapters.length, improved.chapters.length);
  const cards = Array.from({ length: count }, (_, index) => {
    const before = original.chapters[index] ?? {};
    const after = matchChapter(original, improved, index);
    const afterText = text(after);
    return `<article class="chapter">
      <header><span>${esc(after.chapterId ?? before.chapterId ?? before.id ?? `CH${index + 1}`)}</span><h3>${esc(title(after, index))}</h3></header>
      <div class="flow"><b>본문 흐름 확인</b><span>${flowHints(afterText).map(esc).join(" → ")}</span></div>
      <div class="question"><b>상품 질문</b><span>${esc(item.questions[index % item.questions.length])}</span></div>
      <div class="columns">
        <section class="before"><h4>저장 원문</h4>${paragraphs(text(before))}</section>
        <section class="after"><h4>제로 API 개선본</h4>${paragraphs(afterText)}</section>
      </div>
    </article>`;
  }).join("\n");
  return `<section class="product"><h2>${esc(item.label)}</h2><p class="note">동일 테스트 데이터의 저장 원문과 GPT를 호출하지 않고 상품별 질문·생활 영역·행동 제안 규칙을 적용한 개선본입니다.</p>${cards}</section>`;
}).join("\n");

const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>제로 API 원문·개선본 챕터 비교</title><style>
:root{color-scheme:light;--ink:#202431;--muted:#697184;--line:#dfe4ec;--paper:#fff;--bg:#f4f6fa;--accent:#6b4eff}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font-family:system-ui,-apple-system,"Noto Sans KR","Yu Gothic",sans-serif;line-height:1.75}main{max-width:1500px;margin:auto;padding:32px 18px 80px}h1{font-size:clamp(24px,3vw,40px);line-height:1.25;margin:0 0 12px}h2{font-size:28px;margin:42px 0 4px}.lead,.note{color:var(--muted)}.legend{display:flex;gap:10px;flex-wrap:wrap;margin:24px 0}.legend span,.flow span{background:#eef0ff;border-radius:999px;padding:3px 11px;font-size:13px}.chapter{background:var(--paper);border:1px solid var(--line);border-radius:16px;margin:20px 0;overflow:hidden;box-shadow:0 4px 18px #26334a0b}.chapter header{display:flex;align-items:center;gap:12px;padding:16px 20px;background:#fafbff;border-bottom:1px solid var(--line)}.chapter header span{color:var(--accent);font-weight:700;font-size:13px}.chapter h3{margin:0;font-size:20px}.flow,.question{display:flex;gap:12px;align-items:baseline;padding:11px 20px;border-bottom:1px solid #eef0f5;font-size:14px}.flow b,.question b{white-space:nowrap}.question{background:#fffaf0}.question b{color:#a56b00}.columns{display:grid;grid-template-columns:1fr 1fr;gap:0}.columns section{padding:18px 22px;min-width:0}.columns .before{background:#fafbfc;border-right:1px solid var(--line)}.columns .after{background:#fff}.columns h4{margin:0 0 12px;font-size:15px;color:var(--muted);border-bottom:2px solid var(--line);padding-bottom:7px}.after h4{color:#5843d7;border-color:#d9d3ff}.columns p{white-space:normal;overflow-wrap:anywhere;margin:0 0 14px;font-family:"Yu Gothic","Noto Sans JP",sans-serif;font-size:14px}.product{border-top:3px solid var(--accent);padding-top:8px}@media(max-width:800px){main{padding:24px 10px}.columns{grid-template-columns:1fr}.columns .before{border-right:0;border-bottom:1px solid var(--line)}.chapter header{align-items:flex-start;flex-direction:column;gap:2px}.flow,.question{display:block}.flow b,.question b{display:block;margin-bottom:3px}.columns section{padding:16px}.columns p{font-size:13px}}
</style></head><body><main><h1>제로 API 원문 · 개선본 챕터별 비교</h1><p class="lead">관리자 검수용입니다. 고객에게 이 화면을 노출하지 않습니다. GPT API 호출 없이 동일 테스트 데이터의 원문과 상품별 개선본을 비교합니다.</p><div class="legend"><span>계산 근거</span><span>해석</span><span>생활 장면</span><span>행동 제안</span></div>${sections}</main></body></html>`;
writeFileSync(join(outDir, "preview-zero-api-comparison.html"), html, "utf8");
console.log(`wrote preview-zero-api-comparison.html (${html.length} chars)`);
