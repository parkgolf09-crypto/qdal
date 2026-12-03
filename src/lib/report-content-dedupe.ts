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

interface NearState {
  // 앞 3글자 버킷으로 나눠 비교 횟수를 줄인다(프리미엄 30장 2,500문장 대비).
  kept: Map<string, Array<Set<string>>>;
  removed: number;
  allowed: number;
}

function dedupeProse(block: string, seen: Set<string>, near: NearState): string {
  const sentences = block.match(/[^。！？!?]+[。！？!?]?/g) ?? [block];
  const unique: string[] = [];
  for (const sentence of sentences) {
    if (/^[\s、。！？!?「」『』（）()：:，,）)]+$/.test(sentence)) continue;
    const trimmed = sentence.trim();
    const normalized = keyOf(sentence);
    if (normalized.length >= 12) {
      if (seen.has(`sentence:${normalized}`)) continue;
      // 한두 단어만 바꾼 거의 같은 문장도 제거한다(과삭제 방지를 위해 예산 내에서만).
      if (normalized.length >= 18 && trimmed.length <= 140 && near.removed < near.allowed) {
        const bucket = normalized.slice(0, 3);
        const peers = near.kept.get(bucket) ?? [];
        const sh = shingleKey(trimmed);
        if (peers.some((prev) => similarity(sh, prev) >= NEAR_DUP_THRESHOLD)) {
          near.removed++;
          continue;
        }
        peers.push(sh);
        near.kept.set(bucket, peers);
      }
      seen.add(`sentence:${normalized}`);
    }
    unique.push(trimmed);
  }
  return unique.join("").trim();
}

function dedupeLines(content: string, seen: Set<string>, near: NearState): string {
  return content.split("\n").map((line) => {
    if (!line.trim() || /^\s*\|/.test(line) || /^\s*[-*]\s*$/.test(line)) return line;
    return dedupeProse(line, seen, near);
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
  // 실측(저장된 20장 산출물): 아래 문형이 한 리포트에서 5~9회 반복됐다.
  // 문장을 지우지 않고 같은 뜻의 다른 말로 돌려 쓴다.
  ["明日からできる具体的な行動として", ["次の一歩としては", "実際に動くなら", "具体的に試すなら"]],
  ["を築くことができるでしょう", ["を育てられます", "が育ちます", "につながります"]],
  ["ことがあるかもしれません", ["場面があります", "ことがあります", "気配があります"]],
  ["ことを意識してみてください", ["点を意識すると変わります", "ことを一度試してみてください", "ことを一つ決めてみてください"]],
  ["とのコミュニケーションを", ["とのやり取りを", "との対話を", "との距離の取り方を"]],
  ["このようにあなた", ["ここまで見ると", "整理すると", "改めて見ると"]],
  ["あなたの命式には", ["この命式では", "今回の命式では", "命式の配置からは"]],
  ["特に用神である", ["用神としては", "用神の面では", "用神を軸にすると"]],
  ["まとめあなたの命式", ["まとめこの命式", "まとめとして、命式の", "まとめの通り、命式"]],
  // 30章のプレミアムで特に多かった反復（実測: あなたの命式では36回、
  // これによりあなた20回、リーダーシップを発揮する30回）。
  ["あなたの命式では", ["この命式では", "今回の命式では", "ここまでの命式では", "配置から見ると", "命式の配置では", "全体を見ると"]],
  ["あなたの命式にお", ["この命式にお", "今回の命式にお", "命式の配置にお", "ここまでの配置にお"]],
  ["これによりあなた", ["その結果あなた", "そこからあなた", "そうした流れであなた", "この流れからあなた", "そのためあなた", "結果としてあなた"]],
  ["この章ではあなた", ["本章ではあなた", "ここではあなた", "この部分ではあなた", "以下の場面ではあなた", "今回の章ではあなた", "この項目ではあなた"]],
  ["リーダーシップを発揮する", ["主導力を発揮する", "まとめ役を担う", "先頭に立つ", "判断を任される", "方向を示す", "場を引っ張る"]],
  ["明日から取り入れられる行動として", ["次の一歩として", "実際に試すなら", "身近な場面では", "具体的に動くなら"]],
  ["この組み合わせは", ["この並びは", "この配置は", "この二つの要素は", "この関係は", "この重なりは", "この組み合わせ方では"]],
  ["まとめAさんとBさんは", ["まとめると、AさんとBさんは", "要約すると、お二人は", "ここまでの通り、二人は"]],
  ["人間関係において", ["人との関わりでは", "対人関係では", "人付き合いでは", "周囲との関係では", "関係の場面では", "人と接する場面では"]],
  ["例えば職場で", ["仕事の場面では", "職場の例では", "実際の勤務先では", "働く場面では", "業務の現場では"]],
  ["行動への橋渡し", ["行動への糸口", "実行への道筋", "具体策への入り口", "次に動くための手がかり"]],
  ["現在の大運は", ["今の大運は", "現在の大運では", "いま巡っている大運は"]],
  ["この時期は", ["この期間は", "今の時期は", "このタイミングは"]],
];

/**
 * 거의 같은 문장(문자 3-gram 자카드 ≥ 0.85)을 제거한다.
 * 실측: 20장 400문장 중 완전 동일 문장은 0~1건이지만, 한두 단어만 바꾼
 * “같은 문장”이 섞여 있었다. 내용 손실을 막기 위해 20~140자 문장만 대상으로 하고,
 * 전체의 12%를 넘게 지우지는 않는다.
 */
const NEAR_DUP_THRESHOLD = 0.85;
function shingleKey(text: string, n = 3): Set<string> {
  const t = keyOf(text);
  const out = new Set<string>();
  for (let i = 0; i + n <= t.length; i++) out.add(t.slice(i, i + n));
  return out;
}
function similarity(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

/**
 * 문구 찾기 — 문장부호(、，,)가 끼어 있어도 같은 문구로 본다.
 * 실측: 「これにより、あなた」처럼 쉼표가 들어간 변형이 많아 단순 indexOf 로는
 * 절반 이상을 놓쳤다.
 */
function findPhrase(text: string, phrase: string, from: number): { start: number; end: number } | null {
  for (let i = from; i <= text.length - 1; i++) {
    if (text[i] !== phrase[0]) continue;
    let ti = i;
    let pi = 0;
    while (pi < phrase.length && ti < text.length) {
      const ch = text[ti];
      if (ch === phrase[pi]) {
        pi++;
        ti++;
        continue;
      }
      if (ch === "、" || ch === "，" || ch === ",") {
        ti++;
        continue;
      }
      break;
    }
    if (pi === phrase.length) return { start: i, end: ti };
  }
  return null;
}

/** 文中の決まり文句をレポート全体で上限までに抑える。 */
function capBoilerplate(content: string, counts: Map<string, number>): string {
  let out = content;
  for (const [phrase, alternatives] of BOILERPLATE_REPLACEMENTS) {
    let from = 0;
    for (;;) {
      const hit = findPhrase(out, phrase, from);
      if (!hit) break;
      const used = counts.get(phrase) ?? 0;
      counts.set(phrase, used + 1);
      if (used < BOILERPLATE_LIMIT) {
        from = hit.end;
        continue;
      }
      const alt = alternatives[(used - BOILERPLATE_LIMIT) % alternatives.length];
      out = out.slice(0, hit.start) + alt + out.slice(hit.end);
      from = hit.start + alt.length;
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
  // 근접 중복 삭제 예산 — 전체 문장의 12%를 넘기지 않는다.
  const totalSentences = chapters.reduce(
    (n, c) => n + (String(c.content ?? "").match(/[^。！？!?]+[。！？!?]?/g)?.length ?? 0),
    0
  );
  const near: NearState = { kept: new Map(), removed: 0, allowed: Math.floor(totalSentences * 0.12) };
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
      const prose = dedupeLines(proseLines.join("\n").trim(), seen, near).trim();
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
