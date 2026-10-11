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

/** Remove repeated prose across and within chapters without dropping Markdown tables. */
export function removeRepeatedReportProse<T extends DedupableChapter>(chapters: T[]): T[] {
  const seen = new Set<string>();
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
    return { ...chapter, content: kept.join("\n\n") };
  });
}
