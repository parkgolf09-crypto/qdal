/** 최소 계약: content를 가진 챕터 배열이면 어떤 챕터 타입이든 중복 제거 가능 */
type DedupableChapter = { content: string };

function keyOf(value: string): string {
  return value
    .replace(/第[一二三四五六七八九十百0-9]+章/g, "第章")
    .replace(/第[一二三四五六七八九十百0-9]+回/g, "第回")
    .replace(/[（(]?[0-9]+[）)]?回/g, "回")
    .replace(/[・、。！？!?「」『』（）()：:，,\s]/g, "")
    .replace(/[|#*`\\]/g, "")
    .trim();
}

function dedupeProse(block: string, seen: Set<string>): string {
  const sentences = block.match(/[^。！？!?]+[。！？!?]?/g) ?? [block];
  const unique: string[] = [];
  for (const sentence of sentences) {
    if (/^[\s、。！？!?「」『』（）()：:，,）)]+$/.test(sentence)) continue;
    const normalized = keyOf(sentence);
    if (normalized.length >= 12) {
      if (seen.has(`sentence:${normalized}`)) continue;
      seen.add(`sentence:${normalized}`);
    }
    unique.push(sentence.trim());
  }
  return unique.join("").trim();
}

function dedupeLines(content: string, seen: Set<string>): string {
  return content.split("\n").map((line) => {
    if (!line.trim() || /^\s*\|/.test(line) || /^\s*[-*]\s*$/.test(line)) return line;
    return dedupeProse(line, seen);
  }).filter((line) => line.trim() || line === "").join("\n");
}

/**
 * 章末の行動提案が同じ導入句で始まると「機械が書いた」印象になる。
 * プロンプトの指示だけでは守られなかったため（20章で「まず一つだけ」が4回など）、
 * 全レポートで2回を超えた分を、意味の変わらない別の言い方へ置き換える。
 * 文そのものは削除しない（行動提案は各章に必要なため）。
 */
const OPENING_LIMIT = 2;
const OPENING_REPLACEMENTS: Array<[string, string[]]> = [
  ["まず一つだけ", ["ここでひとつ", "あえて一つ挙げるなら", "今日から一つだけ", "ひとつだけ選ぶなら"]],
  ["今週は", ["次の一週間は", "これからの一週間は", "今週一週間は"]],
  ["今月は", ["これからの一か月は", "次の一か月は", "今月一か月は"]],
];

/**
 * 章末・文中で使い回されると「AIが書いた」印象を強くする決まり文句。
 * 実生成では20章で「より充実した」が8回、「手助けとなる」が5回、章末に集中していた。
 * 全レポートで2回までとし、それ以降は同じ意味の別表現に置き換える（文は削除しない）。
 */
const BOILERPLATE_LIMIT = 2;
const BOILERPLATE_REPLACEMENTS: Array<[string, string[]]> = [
  ["より充実した", ["より実りの多い", "ゆとりある", "より落ち着いた"]],
  ["手助けとなる", ["支えになる", "後押しになる", "支えとなります"]],
];

/** 文中の決まり文句をレポート全体で上限までに抑える。 */
function capBoilerplate(content: string, counts: Map<string, number>): string {
  let out = content;
  for (const [phrase, alternatives] of BOILERPLATE_REPLACEMENTS) {
    let from = 0;
    for (;;) {
      const at = out.indexOf(phrase, from);
      if (at < 0) break;
      const used = counts.get(phrase) ?? 0;
      counts.set(phrase, used + 1);
      if (used < BOILERPLATE_LIMIT) {
        from = at + phrase.length;
        continue;
      }
      const alt = alternatives[(used - BOILERPLATE_LIMIT) % alternatives.length];
      out = out.slice(0, at) + alt + out.slice(at + phrase.length);
      from = at + alt.length;
    }
  }
  return out;
}

function capRepeatedOpenings(content: string, counts: Map<string, number>): string {
  let out = content;
  for (const [phrase, alternatives] of OPENING_REPLACEMENTS) {
    let from = 0;
    for (;;) {
      const at = out.indexOf(phrase, from);
      if (at < 0) break;
      // 文頭（句点・改行・読点・鉤括弧・見出し記号の直後）の導入句を対象にする。
      // 実生成では「最後に、まず一つだけ…」のように読点の直後に来る形も多かった。
      const isOpener = at === 0 || /[。！？\n「『、,:：\]】]/.test(out[at - 1]);
      if (!isOpener) { from = at + phrase.length; continue; }
      const used = counts.get(phrase) ?? 0;
      counts.set(phrase, used + 1);
      if (used < OPENING_LIMIT) { from = at + phrase.length; continue; }
      const alt = alternatives[(used - OPENING_LIMIT) % alternatives.length];
      out = out.slice(0, at) + alt + out.slice(at + phrase.length);
      from = at + alt.length;
    }
  }
  return out;
}

/** Remove repeated prose across and within chapters without dropping Markdown tables. */
export function removeRepeatedReportProse<T extends DedupableChapter>(chapters: T[]): T[] {
  const seen = new Set<string>();
  const openingCounts = new Map<string, number>();
  const boilerplateCounts = new Map<string, number>();
  return chapters.map((chapter) => {
    const blocks = chapter.content.split(/\n{2,}/);
    const kept: string[] = [];
    for (const block of blocks) {
      const trimmed = block.trim();
      if (!trimmed) continue;
      const lines = trimmed.split("\n");
      const tableLines = lines.filter((line) => /^\s*\|/.test(line));
      const proseLines = lines.filter((line) => !/^\s*\|/.test(line));
      if (tableLines.length) kept.push(tableLines.join("\n"));
      const prose = dedupeLines(proseLines.join("\n").trim(), seen).trim();
      if (!prose) continue;
      if (/^\s*#{1,6}\s/.test(prose)) {
        const headingKey = keyOf(prose);
        if (seen.has(`heading:${headingKey}`)) continue;
        seen.add(`heading:${headingKey}`);
      }
      kept.push(prose);
    }
    const joined = capRepeatedOpenings(kept.join("\n\n"), openingCounts);
    return { ...chapter, content: capBoilerplate(joined, boilerplateCounts) };
  });
}
