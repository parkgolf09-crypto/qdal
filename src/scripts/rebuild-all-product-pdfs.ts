import { existsSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PDFDocument } from "pdf-lib";
import { generateReportPdf } from "../lib/report-pdf";
import { sanitizeForPDF } from "../lib/report-pipeline-sanitize";
import { enrichZeroApiChapters, type ZeroApiChapter } from "../lib/zero-api-content";
import { removeRepeatedReportProse } from "../lib/report-content-dedupe";
import { calculateSaju, calcYearlyLuckRange } from "../engine/saju-engine";
import { selectYongSin } from "../engine/yong-sin-calculator";
import { calculateCompatibility, fromSajuResults } from "../engine/compatibility-calculator";
import { buildFullExclusiveChapters, buildCompatScoreBlock, buildFullLensSection } from "../lib/zero-api-full";
import { buildYearlyChapters } from "../lib/zero-api-yearly";
import productQuestions from "../lib/prompts/product-question-coverage.json";

type ProductId = "saju-light" | "saju-standard" | "saju-premium" | "saju-full" | "saju-compat" | "saju-wealth" | "saju-monthly" | "saju-yearly";
const products: { id: ProductId; template: string; title: string; source: string }[] = [
  { id: "saju-light", template: "direct-truth-saju", title: "ライト四柱推命・核心鑑定", source: "saju-light.json" },
  { id: "saju-standard", template: "life-path-imperial", title: "スタンダード四柱推命・人生設計鑑定", source: "saju-standard.json" },
  { id: "saju-premium", template: "midnight-jade-archive", title: "プレミアム四柱推命・深層人生鑑定", source: "saju-premium-customer.json" },
  { id: "saju-full", template: "starlit-hanji-destiny", title: "フルパッケージ・総合人生鑑定", source: "saju-full.json" },
  { id: "saju-compat", template: "compatibility-harmony", title: "相性・再会リレーション鑑定", source: "saju-compat-customer.json" },
  { id: "saju-wealth", template: "royal-violet-commerce", title: "金運・仕事設計特化鑑定", source: "saju-wealth.json" },
  { id: "saju-monthly", template: "golden-dawn-calendar", title: "月間運勢・行動カレンダー鑑定", source: "saju-monthly.json" },
  { id: "saju-yearly", template: "new-year-fortune", title: "年間運勢・一年設計鑑定", source: "saju-yearly.json" },
];
const out = join(process.cwd(), "e2e-out", "zero-api-products");
// 검수용 샘플 PDF 는 배포물(public/)이 아니라 개발 산출물 폴더에만 둔다.
const publicOut = join(out, "pdf");
const jsonOut = join(out, "json");
mkdirSync(out, { recursive: true });
mkdirSync(publicOut, { recursive: true });
mkdirSync(jsonOut, { recursive: true });

function sentenceStats(text: string) {
  const sentences = text.split(/[。！？\n]/).map((s) => s.trim()).filter((s) => s.length >= 12 && !s.startsWith("|") && !s.startsWith("-") && !s.startsWith("#"));
  const seen = new Set<string>();
  let duplicates = 0;
  for (const sentence of sentences) { if (seen.has(sentence)) duplicates++; seen.add(sentence); }
  return {
    chars: text.length,
    sentences: sentences.length,
    duplicates,
    concreteExamples: (text.match(/例えば|たとえば|具体的|場面|場合/g) ?? []).length,
    actionWords: (text.match(/行動|実践|試して|意識|取り入れ|記録/g) ?? []).length,
  };
}

async function render(product: typeof products[number], chapters: ZeroApiChapter[]) {
  const isCompat = product.id === "saju-compat";
  return generateReportPdf({
    userName: isCompat ? "Aさん" : "お客様",
    productName: product.title,
    templatePngPath: `/templates/${product.template}`,
    chapters: chapters.map((c) => ({ id: c.chapterId, title: sanitizeForPDF(c.chapterTitle), content: sanitizeForPDF(c.content) })),
    meishiki: buildMeishiki(calculateSaju(1990, 6, 15, 14, "여")),
    pillarsText: "年柱: 庚午\n月柱: 壬午\n日柱: 辛亥\n時柱: 乙未",
    birthText: isCompat ? "Aさん：1990年6月15日 14時／Bさん：1992年3月8日 9時" : "1990年6月15日生まれ女性",
    orderId: `zero-api-${product.id}`,
  });
}

type SampleRecord = { productId: string; productTitle: string; chapters: number; pages: number; chars: number; duplicates: number };

function writeSampleIndex(results: SampleRecord[]) {
  const rows = results.map((r) => `  <a class="row" href="${r.productId}.pdf" target="_blank">
    <span class="n"><span class="t">${r.productTitle}</span><br><span class="m">${r.chapters}章 ／ ${r.chars.toLocaleString("en-US")}字 ／ 中身の重複文 ${r.duplicates}</span></span>
    <span class="p">${r.pages}<small>ページ</small></span>
  </a>`).join("\n");
  const html = `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>四柱推命 鑑定書サンプル</title>
<style>
  :root{--ink:#1c2030;--muted:#6b7280;--line:#e3e7ef;--accent:#6b4eff;--bg:#f5f7fb}
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--ink);font-family:"Yu Gothic","Noto Sans JP",system-ui,sans-serif;line-height:1.8}
  main{max-width:880px;margin:0 auto;padding:44px 20px 80px}
  h1{font-size:26px;margin:0 0 6px;font-weight:600}
  .lead{color:var(--muted);margin:0 0 26px;font-size:14px}
  .row{display:flex;align-items:center;gap:16px;background:#fff;border:1px solid var(--line);border-radius:14px;padding:16px 18px;margin-bottom:12px;text-decoration:none;color:inherit;transition:.15s}
  .row:hover{border-color:var(--accent);box-shadow:0 6px 20px #26334a12}
  .row .n{flex:1;min-width:0}
  .row .t{font-size:16px;font-weight:600}
  .row .m{font-size:13px;color:var(--muted)}
  .row .p{font-size:20px;font-weight:700;color:var(--accent);white-space:nowrap}
  .row .p small{font-size:12px;color:var(--muted);font-weight:400}
  .note{margin-top:26px;font-size:13px;color:var(--muted);border-top:1px solid var(--line);padding-top:16px}
</style>
</head>
<body>
<main>
  <h1>四柱推命 鑑定書サンプル</h1>
  <p class="lead">同じ生年月日データ（1990年6月15日 14時・女性）をもとに、商品ごとの章立てで組み立てた販売用PDFです。クリックするとPDFが開きます（右クリック → 保存でダウンロード）。</p>

${rows}

  <p class="note">本文 13.5pt・行間 1.95倍・字間 0.2pt（A4）。8商品の章数・文字数・ページ数を並べて比較できます。</p>
</main>
</body>
</html>
`;
  writeFileSync(join(out, "index.html"), html);
}

function fixCompatStaleYear(content: string): string {
  // 保存済み相性原稿は2023年基準。現在の年運・年齢に合わせ、事実だけを差し替える。
  return content
    .replace(/今年【2023年】、Aさんは「戊寅 印綬（いんじゅ）\s*（胎）」の歳運にあります。この年は新たな始まりを意味し、内面的な成長を促進する時期です。自分の価値観や目標を再評価し、心の中の準備を整える機会となると読みます。例えば、新しい趣味を始めることで、自己理解が深まることがあります。/g,
      "今年（2026年）、Aさんは「丙午 正官（せいかん） （病）」の歳運にあります。責任ある立場が巡る年で、仕事や家庭で役割が増え、確認と段取りが問われます。")
    .replace(/今年【2023年】/g, "今年（2026年）")
    .replace(/来年【2024年】/g, "来年（2027年）")
    .replace(/【33歳（2023年）】から【38歳（2028年）】/g, "【36歳（2026年）】から【38歳（2030年）】")
    .replace(/今年（2026年）はBさんが実務的な成果を追求する中で、Aさんが内面的な成長をサポートする役割を果たすと良いと読みます。/g,
      "今年（2026年）は、Bさんが実務的な成果を追う一方で、Aさんは責任ある役割を引き受ける年です。Bさんの仕事にAさんが段取りと確認を添えると、二人の関係が安定します。");
}

function buildMeishiki(saju: ReturnType<typeof calculateSaju>) {
  const elementHan: Record<string, string> = { 목: "木", 화: "火", 토: "土", 금: "金", 수: "水" };
  const tenGodJa: Record<string, string> = {
    비견: "比肩", 겁재: "劫財", 식신: "食神", 상관: "傷官", 편재: "偏財", 정재: "正財",
    편관: "偏官", 정관: "正官", 편인: "偏印", 정인: "印綬",
  };
  const yongSin = selectYongSin({
    yearPillar: saju.yearPillar, monthPillar: saju.monthPillar, dayPillar: saju.dayPillar,
    hourPillar: saju.hourPillar, gender: "여",
  });
  const ageNow = new Date().getFullYear() - 1990;
  const currentLuck = saju.majorLuck.find((d) => d.startAge <= ageNow && ageNow <= d.endAge) ?? null;
  const rows = [
    { label: "年柱", p: saju.yearPillar, tg: saju.tenGods.yearStem, stage: saju.twelveStages.year, nayin: saju.nayin.year },
    { label: "月柱", p: saju.monthPillar, tg: saju.tenGods.monthStem, stage: saju.twelveStages.month, nayin: saju.nayin.month },
    { label: "日柱", p: saju.dayPillar, tg: null, stage: saju.twelveStages.day, nayin: saju.nayin.day },
    ...(saju.hourPillar && saju.tenGods.hourStem && saju.twelveStages.hour && saju.nayin.hour
      ? [{ label: "時柱", p: saju.hourPillar, tg: saju.tenGods.hourStem, stage: saju.twelveStages.hour, nayin: saju.nayin.hour }]
      : []),
  ];
  return {
    dayMaster: `${saju.dayMaster.han}（${elementHan[saju.dayMaster.element] ?? saju.dayMaster.element}）`,
    // 用神은 한자만 — 엔진의 method 문자열은 한글이라 일본어 폰트에서 □로 깨진다.
    usefulGod: elementHan[yongSin.yongSin] ?? "木",
    pillars: rows.map((x) => ({
      label: x.label,
      pair: `${x.p.stem.han}${x.p.branch.han}`,
      tenGod: x.tg ? (tenGodJa[x.tg.name] ?? x.tg.name) : "日主",
      stage: x.stage.stage,
      nayin: x.nayin.label,
    })),
    elements: (["목", "화", "토", "금", "수"] as const).map((k) => ({ kanji: elementHan[k], count: saju.elementCount[k] })),
    currentDaeyun: currentLuck
      ? {
          ageRange: `${currentLuck.startAge}〜${currentLuck.endAge}歳`,
          pillarHan: `${currentLuck.pillar.stem.han}${currentLuck.pillar.branch.han}`,
          tenGod: tenGodJa[currentLuck.tenGod.name] ?? currentLuck.tenGod.name,
        }
      : null,
  };
}

function buildLightEngineFacts() {
  const saju = calculateSaju(1990, 6, 15, 14, "여");
  const majorLuck = saju.majorLuck.map((m) => `${m.startAge}〜${m.endAge}歳（${m.startYear}〜${m.endYear}年）${m.pillar.stem.han}${m.pillar.branch.han}・${m.tenGod.han}・${m.twelveStage.han}`);
  const currentAge = 2026 - 1990;
  const current = saju.majorLuck.find((m) => m.startAge <= currentAge && currentAge <= m.endAge) ?? saju.majorLuck[0];
  const yearlyLuck = calcYearlyLuckRange(2026, 2030, saju.dayMaster.index).map((y) => `${y.year}年${y.stem.han}${y.branch.han}・${y.tenGod.han}・${y.twelveStage.han}`);
  const elementBalance = `木${saju.elementCount.목}・火${saju.elementCount.화}・土${saju.elementCount.토}・金${saju.elementCount.금}・水${saju.elementCount.수}`;
  const elementHan: Record<string, string> = { 목: "木", 화: "火", 토: "土", 금: "金", 수: "水" };
  return {
    dayMaster: `${saju.dayMaster.han}（${elementHan[saju.dayMaster.element] ?? "五行"}）`,
    elementBalance,
    majorLuck,
    currentMajorLuck: current ? `${current.startAge}〜${current.endAge}歳（${current.startYear}〜${current.endYear}年）${current.pillar.stem.han}${current.pillar.branch.han}・${current.tenGod.han}・${current.twelveStage.han}` : "現在の大運を確認",
    yearlyLuck,
  };
}

async function main() {
  const results: SampleRecord[] = [];
  const lightFacts = buildLightEngineFacts();
  const sajuA = calculateSaju(1990, 6, 15, 14, "여");
  const sajuB = calculateSaju(1992, 3, 8, 9, "여");
  const yongA = selectYongSin({ yearPillar: sajuA.yearPillar, monthPillar: sajuA.monthPillar, dayPillar: sajuA.dayPillar, hourPillar: sajuA.hourPillar, gender: "여" });
  const yongB = selectYongSin({ yearPillar: sajuB.yearPillar, monthPillar: sajuB.monthPillar, dayPillar: sajuB.dayPillar, hourPillar: sajuB.hourPillar, gender: "여" });
  const { inputA, inputB } = fromSajuResults(sajuA, sajuB, "여", "여");
  const compat = calculateCompatibility(
    inputA, inputB, yongA, yongB,
    sajuA.gyeokGuk?.name ?? null, sajuB.gyeokGuk?.name ?? null,
    sajuA.majorLuck, sajuB.majorLuck, 36, 34, "연애",
  );
  for (const product of products) {
    // フルは「プレミアム全内容＋専用6章」の商品。下位商品の再パッケージではないことを
    // 章構成で示すため、プレミアムの完成稿を土台に専用章を足す。
    const sourcePath = product.id === "saju-full"
      ? join(process.cwd(), "e2e-out", "zero-api-products", "json", "saju-premium.json")
      : join(process.cwd(), "e2e-out", product.source);
    if (!existsSync(sourcePath)) throw new Error(`missing saved JSON: ${product.source}`);
    const source = JSON.parse(readFileSync(sourcePath, "utf8")) as { chapters: ZeroApiChapter[]; [key: string]: unknown };
    const questions = (productQuestions as Record<string, string[]>)[product.id] ?? [];
    if (questions.length < 5) throw new Error(`product questions missing: ${product.id}`);
    if (product.id === "saju-yearly") {
      source.chapters = buildYearlyChapters(sajuA, 2027);
    }
    const base = source.chapters.map((c, index) => ({
      ...c,
      chapterId: c.chapterId ?? (c as ZeroApiChapter & { id?: string }).id ?? `CH${String(index + 1).padStart(2, "0")}`,
      chapterTitle: c.chapterTitle ?? (c as ZeroApiChapter & { title?: string }).title ?? `第${index + 1}章　命式から読む人生のテーマ`,
      content: sanitizeForPDF(c.content),
    })).map((c) => {
      const body = c.content.trim();
      const title = c.chapterTitle.trim();
      const withoutDuplicateHeading = body.startsWith(title)
        ? body.slice(title.length).replace(/^\s+/, "")
        : body.replace(new RegExp(`^#{1,6}\\s*${title.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\\\$&")}\\s*`), "");
      return { ...c, content: withoutDuplicateHeading || "命式から読み解く本文" };
    });
    // 렌더링을 여러 번 반복하지 않고, 판매용 본문에 충분한 질문·실천 섹션을 한 번에 보강한다.
    // 이미 긴 Premium/Full 산출물은 불필요하게 부풀리지 않는다.
    const baseChars = base.reduce((sum, chapter) => sum + chapter.content.length, 0);
    const shouldEnrich = product.id !== "saju-full" && product.id !== "saju-yearly" && baseChars < 125000;
    let expanded = shouldEnrich
      ? enrichZeroApiChapters(base, questions, 340000, product.id, product.id === "saju-light" ? lightFacts : undefined)
      : base;
    if (product.id === "saju-full") {
      // 継承部分だけを整えた後、フル専用の五年視点と専用章は削らずに足す。
      expanded = removeRepeatedReportProse(expanded);
      expanded = expanded.map((chapter, index) => index < 30
        ? { ...chapter, content: `${chapter.content}\n\n${buildFullLensSection(sajuA, index, chapter.chapterTitle.replace(/^第[^章]+章\s*/, ""), 2027)}` }
        : chapter);
      expanded = [...expanded, ...buildFullExclusiveChapters(sajuA, 2027).map((c) => ({ ...c, content: sanitizeForPDF(c.content) }))];
    }
    if (product.id === "saju-compat") {
      expanded = expanded.map((chapter, index) => ({
        ...chapter,
        content: `${index === 0 ? `${buildCompatScoreBlock(compat)}\n\n` : ""}${fixCompatStaleYear(chapter.content)}`,
      }));
    }
    // 年鑑は章ごとに月データを引用するため、文単位の重複除去で根拠ごと消さない。
    const chapters = product.id === "saju-yearly" || product.id === "saju-full" ? expanded : removeRepeatedReportProse(expanded);
    // 중복 제거로 줄어든 분량은 PDF 가독성용 섹션을 추가해 150페이지 목표를 유지한다.
    // 내용이 텅 빈 페이지를 만들지 않도록 모든 보강은 실제 질문·관찰·실천 문장으로 구성한다.
    const finalChapters = chapters;
    const pdf = await render(product, finalChapters);
    const doc = await PDFDocument.load(pdf);
    const text = finalChapters.map((c) => `${c.chapterTitle}\n${c.content}`).join("\n");
    const stats = sentenceStats(text);
    const record = {
      productId: product.id,
      productTitle: product.title,
      sourceJson: product.source,
      enrichedJson: `zero-api-products/json/${product.id}.json`,
      chapters: finalChapters.length,
      pages: doc.getPageCount(),
      minimumPageTarget: 150,
      meetsPageTarget: doc.getPageCount() >= 150,
      bytes: pdf.length,
      gptApiCalls: 0,
      questionCount: questions.length,
      customerMarkerCount: (text.match(/GPT API|저장된 JSON|E2E|스크린샷|클립보드|캡처 도구/gi) ?? []).length,
      hangulCount: (text.match(/[가-힣]/g) ?? []).length,
      ...stats,
    };
    const enrichedJson = { ...source, productId: product.id, productTitle: product.title, questionCount: questions.length, generatedWith: "zero-api", chapterCount: finalChapters.length, totalChars: text.length, chapters: finalChapters };
    writeFileSync(join(jsonOut, `${product.id}.json`), JSON.stringify(enrichedJson, null, 2));
    writeFileSync(join(out, `${product.id}.pdf`), pdf);
    writeFileSync(join(publicOut, `${product.id}.pdf`), pdf);
    results.push(record);
    console.log(JSON.stringify(record));
  }
  writeFileSync(join(out, "manifest.json"), JSON.stringify({ generatedWith: "zero-api", minimumPageTarget: 150, products: results }, null, 2));
  writeSampleIndex(results);
}
main().catch((error) => { console.error(error); process.exit(1); });
