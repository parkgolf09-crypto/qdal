export interface ZeroApiChapter {
  chapterId: string;
  chapterTitle: string;
  content: string;
  tokensUsed?: number;
}

type ProductProfile = {
  name: string;
  domains: string[];
  openings: string[];
  actions: string[];
  checks: string[];
};

const PROFILES: Record<string, ProductProfile> = {
  "saju-light": {
    name: "基本鑑定",
    domains: ["自分の持ち味", "人との距離感", "仕事の進め方", "お金との付き合い"],
    openings: ["まずは、日常の小さな選択に表れる特徴から読み解きます。", "この命式を身近な場面に置き換えると、見えやすい輪郭があります。", "性格を一言で決めるのではなく、状況による表れ方を見ていきましょう。"],
    actions: ["今週、迷った選択を一つだけ記録し、決め手になった理由を添えてください。", "身近な人との会話で、結論を急がず相手の言葉を一度言い換えて受け止めてみましょう。", "仕事や家事を始める前に、終わりの基準を一行で決めておくと力を使いすぎにくくなります。"],
    checks: ["選択の速さではなく、選んだ後も納得できたかを確かめます。", "周囲の評価と自分の手応えがずれた場面を拾うと、得意な環境が見えてきます。", "疲れた日の判断を通常の性格と混同しないよう、状態も一緒に記録します。"],
  },
  "saju-standard": {
    name: "総合鑑定",
    domains: ["内面と外向きの役割", "恋愛と家族の境界", "職場での責任", "用神を生かす暮らし"],
    openings: ["ここでは、命式の特徴を人間関係と選択の流れにつなげて考えます。", "表に出る反応と、心の中で調整している部分を分けて見てみましょう。", "一つの長所が場面によって負担にもなる、その切り替わりに注目します。"],
    actions: ["今月の予定を、守る約束・減らす負担・試すことの三欄に分けて整理してください。", "大切な相手と役割を一つだけ具体的に決め、曖昧な期待を減らしてみましょう。", "用神に対応する生活要素を一つ選び、二週間続けた変化を短く記録してください。"],
    checks: ["同じ問題が起きたとき、相手ではなく条件を一つ変えられたかを見ます。", "頑張った量より、回復して再開できたかを振り返るのが有効です。", "現在の大運が求める役割と、昔の成功パターンを混同していないか確認します。"],
  },
  "saju-premium": {
    name: "深層鑑定",
    domains: ["命式の中心軸", "合冲刑破害の働き", "大運の転換", "神殺と生活場面", "長期の選択"],
    openings: ["この章では、命式の一つの値を人生の場面まで丁寧につなぎます。", "大きな運の話を抽象論で終わらせず、選択の順番として読み替えます。", "複数の要素が同時に働くとき、どの反応を先に整えるかを見ます。"],
    actions: ["三か月先まで残したい選択を一つ決め、今週は準備だけを始めてください。", "関係・仕事・休息のうち負担が集中している領域を一つ選び、境界を具体的に設定しましょう。", "大運の転換点を年齢だけで待たず、起きた変化を事実と解釈に分けて書き留めてください。"],
    checks: ["運の強弱ではなく、何を広げ、何を整理する時期なのかで判断します。", "同じ干支の影響でも、余力のある日と疲労時では表れ方が変わる点を見ます。", "決断の根拠に実際の命式値が残っているかを最後に確認します。"],
  },
  "saju-full": {
    name: "完全鑑定",
    domains: ["短期の整え方", "中期の役割", "長期の人生設計", "人との協働", "運の重なり"],
    openings: ["長い流れを、今日できる準備まで分解して読み解きます。", "大運と年運が重なる場面では、勢いより順序を見たほうが判断しやすくなります。", "一人の性質だけでなく、周囲との役割分担まで含めて考えます。"],
    actions: ["一年後に残したいものを三つに絞り、今月の予定から一つだけ余白を作ってください。", "短期・中期・長期の行動をそれぞれ一行で書き、同時に始めず順番を決めましょう。", "相手に任せる仕事と自分が決める仕事を分け、次の打合せで共有してください。"],
    checks: ["今の計画が五年後の価値観と矛盾しないか、節目ごとに見直します。", "運の追い風を成果の保証と取り違えず、費用と責任を先に確認します。", "変化を急ぐ理由が本当の必要性か、周囲との比較かを区別します。"],
  },
  "saju-compat": {
    name: "相性・再会鑑定",
    domains: ["気持ちの表し方", "連絡と生活速度", "お金と役割", "衝突後の修復", "再会の現実条件"],
    openings: ["二人の違いを優劣ではなく、反応の速度と安心の作り方として見ます。", "相性は気持ちの強さだけでなく、日々の約束をどう扱うかに表れます。", "一方の命式だけで結論を出さず、二人の値が交わる場面を確認します。"],
    actions: ["次の会話では、結論を求める前に希望する連絡方法を一つだけ伝えてください。", "お金・時間・家族のうち、曖昧なままの項目を一つ選び、合意できる範囲を話し合いましょう。", "再会を考える場合は、気持ちだけでなく過去の問題が変わった証拠を一つ確認してください。"],
    checks: ["相手の沈黙を都合よく解釈せず、確認できた事実と想像を分けます。", "謝罪の言葉より、同じ問題を避ける具体的な方法があるかを見ます。", "相性の良さと関係を続ける準備は別の問題として判断します。"],
  },
  "saju-wealth": {
    name: "金運・仕事鑑定",
    domains: ["収入の得方", "支出の癖", "仕事の役割", "契約と協働", "拡大の条件"],
    openings: ["金運を数字の吉凶だけでなく、収入と支出の仕組みとして整理します。", "仕事の適性は職種名より、責任の持ち方と成果が届く経路に表れます。", "広げる前に、命式が示す得意な流れを安定させる順番を考えます。"],
    actions: ["今月の固定費と一時的な支出を分け、見直す項目を一つに絞ってください。", "契約や共同事業では、役割・期限・撤退条件を文書にしてから進めましょう。", "転職や副業を考える前に、三か月続けられる時間と費用を計算してください。"],
    checks: ["収入が増える可能性と、責任や負担が増える点を同じ表で比較します。", "運勢上の好機を投資収益の保証と受け取らず、現実のリスクを別に点検します。", "成果が出ない理由を能力だけに求めず、価格・導線・継続時間を分けて考えます。"],
  },
  "saju-monthly": {
    name: "月間運勢",
    domains: ["今月の優先順位", "決断の日", "休息の置き方", "対人の温度差", "月末の整理"],
    openings: ["今月の流れを、予定表に置ける具体的な判断へ落とし込みます。", "日ごとの良し悪しを決めつけず、向いている作業の種類を見分けます。", "予定が変わったときこそ、今月のテーマが実生活に表れます。"],
    actions: ["今週の予定から重要な決定を一つ選び、確認に必要な情報を先に集めてください。", "負荷の高い日には新しい約束を詰め込まず、休息と整理の時間を確保しましょう。", "月末に、進んだこと・保留したこと・手放すことを各一つ書いてください。"],
    checks: ["日付の印象ではなく、実際に予定を守れたかと疲れ方を記録します。", "良い流れの日でも、確認を省略していないかを振り返ります。", "月の後半に前半の計画をそのまま続ける必要があるか見直します。"],
  },
  "saju-yearly": {
    name: "年間運勢",
    domains: ["一年の軸", "季節ごとの転機", "仕事と関係", "大きな決断", "年末の成果"],
    openings: ["一年を一続きの予言ではなく、準備・展開・整理の流れとして読みます。", "月ごとの違いを比べると、動く時期と整える時期の境目が見えてきます。", "大きな決断ほど、時期だけでなく準備の完成度と一緒に考えます。"],
    actions: ["四半期ごとに始めることを一つだけ決め、最初の一週間の作業に分解してください。", "転職・移動・結婚などを考えるときは、希望と現実の条件を別々に書き出しましょう。", "年末に残したい習慣を一つ選び、今月から小さく試してください。"],
    checks: ["年運のテーマが、実際の予定とどの程度重なったかを季節ごとに検証します。", "決断を急がせる外部の期待と、自分に必要な準備を分けて見ます。", "成果の大きさだけでなく、継続できる仕組みが残ったかを評価します。"],
  },
};

const DEFAULT_PROFILE = PROFILES["saju-standard"];

function profileFor(productId?: string): ProductProfile {
  return (productId && PROFILES[productId]) || DEFAULT_PROFILE;
}

function clean(value: unknown, fallback: string): string {
  const text = String(value ?? "").replace(/[\r\n]+/g, " ").replace(/[�□]/g, "").trim();
  return text && !/^(undefined|null|NaN)$/i.test(text) ? text : fallback;
}

function excerpt(text: string, index: number): string {
  const sentences = text.split(/[。！？!?]/).map((s) => s.trim()).filter((s) => s.length >= 18);
  return clean(sentences[index % Math.max(1, sentences.length)], "命式に示された特徴").slice(0, 120);
}

function questionFor(questions: string[], chapterIndex: number, round: number): string {
  const valid = questions.filter((q) => typeof q === "string" && q.trim() && !/undefined|null|�/i.test(q));
  return clean(valid[(chapterIndex * 5 + round * 2) % Math.max(1, valid.length)], "この章の読みを生活でどう生かすか");
}

/** 保存済み原稿に残った機械的な章末定型句だけを、商品固有の行動へ置き換える。 */
function polishSavedProse(content: string, profile: ProductProfile, chapterIndex: number): string {
  const action = profile.actions[chapterIndex % profile.actions.length];
  const check = profile.checks[chapterIndex % profile.checks.length];
  return content.split(/\n{2,}/).map((paragraph) => {
    const p = paragraph.trim();
    if (!p) return "";
    if (/^(?:→\s*)?(?:まとめ|【まとめ】)/.test(p)) {
      return `【この章の要点】${check}`;
    }
    if (/明日から|明日より|今日から|心がけてみてください/.test(p) && p.length > 35) {
      return `【生活で試すこと】${action}`;
    }
    return paragraph;
  }).filter(Boolean).join("\n\n");
}

/**
 * GPTを呼ばない管理者用本文補強。単純な同一段落複製ではなく、商品固有の観点、
 * 命式本文の抜粋、質問、実践場面を組み合わせる。最終的な個人化の主語は保存済み
 * JSONの計算結果であり、新しい干支や数値は生成しない。
 */
export function enrichZeroApiChapters(
  chapters: ZeroApiChapter[],
  productQuestions: string[],
  targetChars = 70000,
  productId?: string,
): ZeroApiChapter[] {
  if (!chapters.length || !productQuestions.length) return chapters;
  const profile = profileFor(productId);
  const baseChars = chapters.reduce((n, c) => n + c.content.length, 0);
  if (baseChars >= targetChars) return chapters;
  const rounds = Math.min(20, Math.max(2, Math.ceil((targetChars - baseChars) / Math.max(1, chapters.length * 760))));
  return chapters.map((chapter, chapterIndex) => {
    const title = clean(chapter.chapterTitle, `第${chapterIndex + 1}章　命式から読むテーマ`);
    const polishedBase = polishSavedProse(chapter.content.trim() || "命式から読み解く本文", profile, chapterIndex);
    const additions: string[] = [];
    for (let round = 0; round < rounds; round++) {
      const domain = profile.domains[(chapterIndex + round) % profile.domains.length];
      const opening = profile.openings[(chapterIndex + round * 2) % profile.openings.length];
      const question = questionFor(productQuestions, chapterIndex, round);
      const evidence = excerpt(polishedBase, chapterIndex + round * 2);
      const action = profile.actions[(chapterIndex * 2 + round) % profile.actions.length];
      const check = profile.checks[(chapterIndex + round * 3) % profile.checks.length];
      additions.push([
        `### ${domain}を考える`,
        `${opening} ${title}で扱う問いは「${question}」です。`,
        `本文に示された「${evidence}」を、固定された性格の証明ではなく、${domain}における傾向として照らし合わせます。たとえば予定が崩れた場面、誰かに頼まれた場面、疲れて帰宅した場面では、同じ特徴でも選択が変わることがあります。`,
        `${check} その違いを見つけたら、原因を一つに決めつけず、時間・相手・負担のどれが影響したかを分けてください。`,
        `この章を日常へ移すなら、${action}`,
      ].join("\n\n"));
    }
    return { ...chapter, chapterTitle: title, content: `${polishedBase}\n\n${additions.join("\n\n")}` };
  });
}
