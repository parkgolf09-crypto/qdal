/**
 * report-cleaning.ts — GPT 챕터 후처리 공유 모듈 (2026-12-04)
 *
 * report-pipeline.ts의 4.7~4.9 블록(정제 → 중복 제거 → 마무리 섹션 → 원국 일치 게이트)을
 * 추출해, Workers 파이프라인과 Cloud Run pdf-service가 동일 로직을 공유한다.
 *
 * 잘못된 챕터가 PDF·이메일에 들어가지 않도록 하는 마지막 품질 게이트이므로
 * 두 경로의 결과가 항상 동일해야 한다 — 로직 변경 시 반드시 이 모듈만 수정할 것.
 */
import { removeRepeatedReportProse } from "./report-content-dedupe";

/** cleaning이 실제로 필요로 하는 사주 부분집합 — 엔진 전체 타입에 의존하지 않는다 */
export interface CleaningSajuSubset {
  solarDate?: { year?: number } | null;
  lunarDate: { year: number };
  dayMaster: { element: string; han: string };
  majorLuck: {
    startAge: number;
    endAge: number;
    pillar: { stem: { han: string }; branch: { han: string } };
    tenGod: { han: string };
  }[];
}

export interface ChapterForPublish {
  chapterId: string;
  chapterTitle: string;
  content: string;
  tokensUsed?: number;
}

export interface PrepareChaptersInput {
  chapters: ChapterForPublish[];
  /** planId ("compatibility"면 원국 일치 게이트 생략) */
  planId: string;
  /** planDef.chapters.length — 스키마 게이트는 파이프라인이 먼저 수행, 여기서는 상한 안전밸브만 */
  expectedChapterCount: number;
  userName: string;
  orderId: string;
  pillarsText: string;
  saju: CleaningSajuSubset;
  /** 용신 오행 (yongSin.yongSin) — 마무리 섹션의 용신 표현에 사용 */
  yongSinElement?: string | null;
}

const SIMPLIFIED_TO_JP: Record<string, string> = {
  转入: "移行", 転入: "移行", 人间: "人間", 恋爱: "恋愛", 运势: "運勢",
  职业: "職業", 财运: "財運", 财運: "財運", 事业: "事業",
  命运: "運命", 关系: "関係", 関系: "関係", 占卜: "占い",
  这是: "これは", 这里: "ここ", 感觉: "感覚", 活动: "活動", 观光: "観光",
  华盖: "華蓋", 华蓋: "華蓋", 时运: "時運", 时間: "時間", 入間関係: "人間関係",
};

/**
 * GPT 출력 정제 — 간체자·오자·마크다운 잔재·시스템 캡처 알림 등을 기계적으로 제거.
 * (report-pipeline.ts에서 이관 — 로직 동일)
 */
export const sanitizeChapterForPDF = (text: string): string =>
  text
    // 시스템 캡처/개발자 도구 알림은 고객 문서에 절대 노출하지 않는다.
    .replace(/스크린샤[이히][^\n]*(?:복사됨|저장됨)/g, "")
    .replace(/캡처\s*도구|hardt\s*도구/gi, "")
    .replace(/클립보드에\s*복사됨|폴더에\s*자동으로\s*저장됨/g, "")
    .replace(/^\s*-?\s*p\d+\s*-?\s*$/gim, "")
    // OCR/폰트 오류 정규화.
    .replace(/ブレtnアム|ブランチアム/g, "プレミアム")
    .replace(/30金構成/g, "30章構成")
    .replace(/紀定|四画定/g, "鑑定")
    .replace(/はじゅうさき/g, "四柱推命")
    .replace(/横版/g, "構成")
    // HTML 태그 제거 — GPT가 <table><tbody><tr><td> 등을 출력하면 태그 텍스트로 그려지던 원인
    .replace(/<[^>]*>/g, "")
    // 마크다운 잔재 제거 (헤더 #, 볼드, 이탤릭, 인라인 코드)
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    // 화살표 요약·행동 라인을 일본어 서적식 마커로 변환
    .replace(/^[ \t]*→[ \t]*まとめ[：:]?[ \t]*/gm, "【まとめ】")
    .replace(/^[ \t]*→[ \t]*行動[：:]?[ \t]*/gm, "【行動】")
    .replace(/^[ \t]*→[ \t]*具体例[：:]?[ \t]*/gm, "【具体例】")
    .replace(/^[ \t]*→[ \t]*/gm, "")
    .replace(/→/g, "、")
    // 중복 요약 정리: 3중 요약은 본문과 반복 — 제거하고 마지막 【まとめ】만 남긴다
    .replace(/^##\s*本章のまとめ[\s\S]*?(?=\n##\s|\n###\s|\n【|$)/gm, "")
    .replace(/^###\s*新しい視点のまとめ[\s\S]*?(?=\n##\s|\n###\s|\n【|$)/gm, "")
    // 낯익은 오기·치환 맵 일괄 적용
    .replace(/釵釧金|敘釧金|鍊釦金|釧釵金|釧鈨金/g, "釵釧金")
    .replace(/转入/g, "移行")
    .replace(/入間関係/g, "人間関係")
    // Yu Gothic에 없는 희귀 글리프가 □/NUL로 렌더링되지 않도록 일반 표현으로 치환
    .replace(/[貴贵]人/g, "援助者")
    .replace(/E2E(?:テスト|테스트)(?:太郎)?/gi, "お客様")
    .replace(/\bE2E\b/gi, "お客様")
    .replace(/お客様\s*(?:様|さん|さま)/g, "お客様")
    .replace(/人间|恋爱|运势|职业|财运|财運|事业|命运|关系|関系|占卜|这是|这里|感觉|活动|观光|华盖|华蓋|时运|时間/g, (m) => SIMPLIFIED_TO_JP[m] ?? m)
    // 고아 줄 병합 — 문장이 。！？로 끝나지 않고 다음 줄이 새 단락이 아니면 이어 붙인다
    .replace(/([^。！？\n])\n(?![\n\-#■|>\d【\s])([^\n]+)/g, "$1$2")
    // 연속 공백·과도한 개행 정리
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();

/** 플랜별 안전 상한 — 목표 분량의 약 1.6~2배 (과다 생성 안전밸브) */
const SAFETY_CAP: Record<string, number> = {
  light: 2600, standard: 8000, premium: 9000, full: 13000,
  compatibility: 2600, business: 2600, monthly: 2600, yearly: 2600,
};

const enforceCharLimit = (text: string, plan: string): string => {
  const limit = SAFETY_CAP[plan] ?? 2600;
  if (text.length <= limit) return text;
  const trimmed = text.substring(0, limit);
  const lastPeriod = Math.max(trimmed.lastIndexOf("。"), trimmed.lastIndexOf("！"), trimmed.lastIndexOf("？"));
  return lastPeriod > limit * 0.5 ? trimmed.substring(0, lastPeriod + 1) : trimmed;
};

/**
 * 발행용 챕터 최종본을 만든다 — 정제 → 분량 상한 → 중복 문단 제거 → 마무리 섹션 → 원국 일치 게이트.
 * 오류 시 Error를 throw한다 (OUTPUT_SCHEMA_INVALID / ORIGIN_MISMATCH — 파이프라인 catch가 해석).
 */
export function prepareChaptersForPublish(input: PrepareChaptersInput): ChapterForPublish[] {
  const { chapters, planId, expectedChapterCount, userName, orderId, pillarsText, saju, yongSinElement } = input;

  const cleanedChapters: ChapterForPublish[] = removeRepeatedReportProse(
    chapters.map((c) => ({
      ...c,
      content: enforceCharLimit(sanitizeChapterForPDF(c.content), planId),
    }))
  );

  // ── 마지막 장 마무리 섹션 — GPT 없이 계산값으로 결정론적 클로징을 붙인다.
  if (cleanedChapters.length > 0) {
    const solarY = saju.solarDate?.year ?? saju.lunarDate.year;
    const ageNow = solarY ? new Date().getFullYear() - solarY : 0;
    const currentLuck = saju.majorLuck.find((d) => d.startAge <= ageNow && ageNow <= d.endAge) ?? null;
    const elementJaMap: Record<string, string> = { 목: "木", 화: "火", 토: "土", 금: "金", 수: "水" };
    const elementMeaningJa: Record<string, string> = {
      목: "成長と創造", 화: "情熱と表現", 토: "安定と信頼", 금: "決断と秩序", 수: "知性と柔軟さ",
    };
    const dmElementJa = elementJaMap[saju.dayMaster.element] ?? "";
    const dmMeaningJa = elementMeaningJa[saju.dayMaster.element] ?? "";
    const yongElementJa = yongSinElement ? (elementJaMap[yongSinElement] ?? yongSinElement) : "";
    const luckText = currentLuck
      ? `今の大運は${currentLuck.pillar.stem.han}${currentLuck.pillar.branch.han}（${currentLuck.startAge}〜${currentLuck.endAge}歳の時期）で、${currentLuck.tenGod.han}の気が流れています。`
      : "";
    const closing = [
      `### 最後に — あなたへの贈る言葉`,
      ``,
      `${userName ? `${userName}さん、` : ""}ここまで長い鑑定書にお付き合いいただき、ありがとうございました。`,
      ``,
      `改めて整理すると、あなたの日主は${saju.dayMaster.han}（${dmElementJa}の気）です。${dmElementJa}は${dmMeaningJa}を司るエネルギーで、${yongElementJa ? `この命式では${yongElementJa}が全体を支える流れとして読み解きました。` : "命式全体のバランスを踏まえて読み解いてきました。"}`,
      luckText,
      `この鑑定が伝えたいのは「こうあるべき」という答えではなく、「あなたらしく力を発揮しやすい流れ」です。命式そのものは変わりませんが、流れは季節のように巡ります。今の時期に合った選択を一つずつ重ねるほど、あなたの強みは確かなものになっていきます。`,
      ``,
      `今日からできることは、一つだけで十分です。まずは自分の「得意なこと」を一つ書き出し、今週の中でそれを使う場面を一度だけ作ってみてください。小さな実践の積み重ねが、命式の示す本来の輝きを引き出します。`,
      ``,
      `また、大切な節目——仕事の転換、人間関係の節目、新しい一年の始まり——にこの鑑定書を見返すと、同じ命式でも景色が違って見えるはずです。そのときは、どうぞもう一度このサイトであなたの命式を開いてみてください。`,
      ``,
      `ご不明な点や、鑑定内容についてのご質問は、カスタマーセンター（unmeisaju@gmail.com）までお気軽にご連絡ください。あなたのこれからの道が、少しでも明るく見えますように。`,
    ].filter((l) => l !== "").join("\n");
    const lastIdx = cleanedChapters.length - 1;
    cleanedChapters[lastIdx] = {
      ...cleanedChapters[lastIdx],
      content: `${cleanedChapters[lastIdx].content}\n\n${closing}`,
    };
  }

  // ── 원국 일치 게이트 — 표지 명식과 본문 명식표가 다르면 발행 중단 ──
  if (planId !== "compatibility") {
    const extractPillars = (s: string): string[] =>
      Array.from(s.matchAll(/(年柱|月柱|日柱|時柱)[::]\s*([甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥])/g)).map((m) => `${m[1]}:${m[2]}`);
    const coverPillars = extractPillars(pillarsText);
    const ch1Text = cleanedChapters.find((c) => c.chapterId === "1")?.content ?? cleanedChapters[0]?.content ?? "";
    const bodyPillars = extractPillars(ch1Text).map((p) => p.replace(/[::]/, ":"));
    const coverNorm = coverPillars.map((p) => p.replace(/[::]/, ":"));
    const mismatched = coverNorm.filter((p) => !bodyPillars.includes(p));
    if (coverPillars.length >= 3 && bodyPillars.length >= 3 && mismatched.length > 0) {
      console.error(`[report-cleaning] ORIGIN_MISMATCH: cover=${coverNorm.join(",")} body=${bodyPillars.join(",")}`);
      throw new Error(`ORIGIN_MISMATCH: 표지 명식(${coverNorm.join("/")})과 본문 명식표(${bodyPillars.join("/")})가 다릅니다 — 발행 중단`);
    }
  }

  // 챕터 수 안전 확인 — planDef.chapters.length와 다르면 이미 스키마 게이트에서 걸러졌어야 함
  if (cleanedChapters.length !== expectedChapterCount) {
    console.warn(`[report-cleaning] chapter count mismatch after clean: expected ${expectedChapterCount}, got ${cleanedChapters.length}`);
  }

  return cleanedChapters;
}
