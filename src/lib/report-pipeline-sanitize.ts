/** Customer-facing text sanitizer shared by the issuance pipeline and PDF rebuild tools. */
const SIMPLIFIED_TO_JP: Record<string, string> = {
  转入: "移行", 転入: "移行", 人间: "人間", 恋爱: "恋愛", 运势: "運勢",
  职业: "職業", 财运: "財運", 财運: "財運", 事业: "事業", 命运: "運命",
  关系: "関係", 関系: "関係", 占卜: "占い", 这是: "これは", 这里: "ここ",
  感觉: "感覚", 活动: "活動", 观光: "観光", 华盖: "華蓋", 华蓋: "華蓋",
  时运: "時運", 时間: "時間", 入間関係: "人間関係",
};

/**
 * 사람이 쓴 감정서처럼 읽히게 하는 후처리.
 *
 * GPT는 규칙으로 지시해도 같은 말버릇을 반복한다(실측: 20장에서 「でしょう」 99회,
 * 「例えば」 57회, 「このように」 21회 — 11개 장이 자체 상한을 초과).
 * 그래서 장마다 상한까지만 남기고, 넘은 것만 뜻이 같은 다른 표현으로 바꾼다.
 * 문장은 삭제하지 않는다(근거·생활예시는 상품 계약상 각 장에 필요).
 */

/** 「〜でしょう」= 추측 종결. 장당 3회까지. 앞이 언어정리형이라 「と」로 이어지는 결구가 자연스럽다. */
const HEDGE_LIMIT = 3;
const HEDGE_ALTERNATIVES = ["と読み取れます", "ということです", "と考えられます"];

/** 「例えば、」= 생활예시 도입. 장당 2회까지. 뒤에 「、」가 이미 있으므로 문구만 교체한다. */
const EXAMPLE_LIMIT = 2;
const EXAMPLE_ALTERNATIVES = ["具体的には", "実際の場面では", "身近なところでは"];

/**
 * 문장 첫머리(문장부호·개행 직후)에 나타나는 특정 표현의 등장 횟수를 제한하고,
 * 상한을 넘은 것만 대체 표현으로 바꾼다.
 */
function capSentenceInitialPhrase(
  text: string,
  phrase: string,
  limit: number,
  alternatives: string[]
): string {
  let out = "";
  let i = 0;
  let count = 0;
  for (;;) {
    const at = text.indexOf(phrase, i);
    if (at < 0) {
      out += text.slice(i);
      break;
    }
    // 문장 첫머리가 아닌 경우(예: 「〜。例えば」는 첫머리, 「〜例えばの話」는 아님)는 그대로 둔다.
    const prev = at === 0 ? "\n" : text[at - 1];
    const isOpener = /[。！？\n\-•・「『\s]/.test(prev);
    count += 1;
    if (isOpener && count > limit) {
      const alt = alternatives[(count - limit - 1) % alternatives.length];
      out += text.slice(i, at) + alt;
    } else {
      out += text.slice(i, at + phrase.length);
    }
    i = at + phrase.length;
  }
  return out;
}

/**
 * 「〜でしょう。」の推測終止を上限までに抑える（「でしょうか」の疑問文は触らない）。
 */
function capHedgingEndings(text: string): string {
  let out = "";
  let i = 0;
  let count = 0;
  for (;;) {
    const at = text.indexOf("でしょう", i);
    if (at < 0) {
      out += text.slice(i);
      break;
    }
    const isQuestion = text[at + 4] === "か";
    count += 1;
    if (!isQuestion && count > HEDGE_LIMIT) {
      const alt = HEDGE_ALTERNATIVES[(count - HEDGE_LIMIT - 1) % HEDGE_ALTERNATIVES.length];
      out += text.slice(i, at) + alt;
    } else {
      out += text.slice(i, at + 4);
    }
    i = at + 4;
  }
  return out;
}

/** 사람이 쓴 글처럼 읽히게 하는 문체 후처리 묶음. */
function soundHuman(text: string): string {
  return capSentenceInitialPhrase(
    capHedgingEndings(text),
    "例えば",
    EXAMPLE_LIMIT,
    EXAMPLE_ALTERNATIVES
  );
}

/**
 * Removes capture/debug leakage and normalizes typography while preserving Markdown
 * structure for the PDF renderer (headings and tables are rendered structurally later).
 */
export function sanitizeForPDF(text: string): string {
  return soundHuman(String(text ?? ""))
    // OS/browser capture notifications and internal tooling text.
    .replace(/스크린샤[이히]	?.*?(?:복사됨|저장됨)/g, "")
    .replace(/스크린샷[^\n]*(?:복사됨|저장됨)/g, "")
    .replace(/캡처\s*도구/g, "")
    .replace(/hardt\s*도구/gi, "")
    .replace(/클립보드에\s*복사됨/g, "")
    .replace(/폴더에\s*자동으로\s*저장됨/g, "")
    .replace(/^\s*-?\s*p\d+\s*-?\s*$/gim, "")
    // HTML cannot be customer-facing text.
    .replace(/<[^>]*>/g, "")
    // Markdown emphasis/code is safe to remove; headings/tables remain for layout parsing.
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/```[\s\S]*?```/g, "")
    .replace(/`([^`]*)`/g, "$1")
    // Known font/OCR corruption and JavaScript fallback values.
    .replace(/undefined|null|NaN/g, "")
    .replace(/[�□]/g, "・")
    .replace(/ブレtnアム|ブランチアム/g, "プレミアム")
    .replace(/30金構成/g, "30章構成")
    .replace(/紀定|四画定/g, "鑑定")
    .replace(/はじゅうさき/g, "四柱推命")
    .replace(/横版/g, "構成")
    // Test markers and duplicated honorifics.
    .replace(/E2E(?:テスト|테스트)(?:太郎)?/gi, "お客様")
    .replace(/\bE2E\b/gi, "お客様")
    .replace(/お客様\s*(?:様|さん|さま)/g, "お客様")
    // Normalize rare glyph wording used by the PDF fallback font.
    .replace(/[貴贵]人/g, "援助者")
    .replace(/釵釧金|敘釧金|鍊釦金|釧釵金|釧鈨金/g, "釵釧金")
    .replace(/人间|恋爱|运势|职业|财运|财運|事业|命运|关系|関系|占卜|这是|这里|感觉|活动|观光|华盖|华蓋|时运|时間|入間関係|转入|転入/g, (m) => SIMPLIFIED_TO_JP[m] ?? m)
    // 2文字の干支に付いた読み仮名を外す。GPTは「戊寅（ぼとら）」「戊午（ぼうま）」のように
    // 天干・地支の読みを連結した存在しない読みを作ることがあり、本文の信頼性を下げる。
    // 干支の正しい読みは一意でないため、読み自体を削除して漢字2文字で統一する。
    .replace(/([甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥])（[ぁ-ゖー・／/]{1,12}）/g, "$1")
    // Convert action arrows to a readable Japanese marker, never a missing-glyph box.
    .replace(/^\s*→\s*まとめ[：:]?\s*/gm, "【まとめ】")
    .replace(/^\s*→\s*行動[：:]?\s*/gm, "【行動】")
    .replace(/^\s*→\s*具体例[：:]?\s*/gm, "【具体例】")
    .replace(/^\s*→\s*/gm, "")
    .replace(/→/g, "、")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/** Backward-compatible name used by existing zero-API scripts. */
export const sanitizeChapterTextForTest = sanitizeForPDF;
