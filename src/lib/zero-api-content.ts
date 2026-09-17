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
  const sentences = text
    .replace(/\|[^\n]+\|/g, "")
    .split(/[。！？!?]/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 18 && !/^(?:[-*#]|本文に示された|この章を日常へ)/.test(s))
    .filter((s) => !/^(?:あなたの命式には、4本の柱|あなたの命式において|具体的には、以下|日常生活の中で|明日から|まとめ)/.test(s));
  if (!sentences.length) return "命式に示された特徴";
  return clean(sentences[index % sentences.length], "命式に示された特徴").slice(0, 140);
}

function proseSource(text: string): string {
  const seen = new Set<string>();
  const paragraphs = text
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter((part) => part.length >= 24 && !/^\s*[|#-]/.test(part));
  const kept: string[] = [];
  for (const paragraph of paragraphs) {
    const sentences = paragraph.split(/(?<=[。！？!?])\s*/).map((s) => s.trim()).filter(Boolean);
    const unique = sentences.filter((sentence) => {
      const key = sentence.replace(/[\s「」『』。、，,]/g, "");
      if (key.length < 18 || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (unique.length) kept.push(unique.join(""));
    if (kept.join("").length >= 680) break;
  }
  return kept.join("\n\n") || "命式に示された特徴を、日々の選択の傾向として読み解きます。";
}

function questionFor(questions: string[], chapterIndex: number): string {
  const valid = questions.filter((q) => typeof q === "string" && q.trim() && !/undefined|null|�/i.test(q));
  return clean(valid[chapterIndex % Math.max(1, valid.length)], "この章の読みを生活でどう生かすか");
}

function domainsForChapter(profile: ProductProfile, productId: string | undefined, chapterIndex: number, question = ""): string[] {
  if (productId === "saju-compat") {
    const compat = [
      ["気持ちの表し方", "境界"], ["連絡と生活速度"], ["お金と役割"],
      ["衝突後の修復", "連絡と生活速度"], ["再会の現実条件"], ["境界", "衝突後の修復"],
    ];
    return compat[chapterIndex % compat.length];
  }
  const q = question;
  const wanted = /お金/.test(q) ? "お金との付き合い"
    : /仕事|環境/.test(q) ? "仕事の進め方"
    : /恋愛|人といる|相手/.test(q) ? "人との距離感"
    : /生活/.test(q) ? "自分の持ち味" : "自分の持ち味";
  const primary = profile.domains.includes(wanted) ? wanted : profile.domains[chapterIndex % profile.domains.length];
  // 질문의 주제와 직접 연결되는 하나의 중심 관점만 선택한다.
  return [primary];
}

function naturalizeSavedProse(text: string): string {
  return text
    .replace(/ことがあるかもしれません/g, "場面があります")
    .replace(/かもしれません/g, "ことがあります")
    .replace(/と思われます/g, "と読みます")
    .replace(/傾向があります/g, "傾向が明確です")
    .replace(/ではないでしょうか/g, "ではありませんか")
    .replace(/でしょう。/g, "と読みます。")
    .replace(/明日からは/g, "今週は")
    .replace(/小さな行動が、あなたの未来をより豊かにする一歩となるでしょう/g, "記録した結果を次の選択に反映させます");
}

function hookOpening(domain: string, question: string, index: number): string {
  // 고객용 본문은 일본어만 출력한다.
  const ja: Record<string, string[]> = {
    "自分の持ち味": ["人から見た印象と、自分が内側で感じている手応えは、いつも同じではありません。", "迷ったときに最初に頼る判断基準には、その人らしさが表れます。"],
    "人との距離感": ["誰かの一言が長く残る日には、相手の言葉より、自分が守ろうとしたものを先に見つめる必要があります。", "関係が揺れる瞬間は、気持ちがないからではなく、二人の反応する速さが違うために起こることがあります。"],
    "仕事の進め方": ["同じ能力を持っていても、置かれた環境によって成果と疲労の出方は大きく変わります。", "仕事の適性は職種名より、責任の担い方と成果が返ってくる仕組みに表れます。"],
    "お金との付き合い": ["お金を残す力は、意志の強さよりも、毎回の選択を仕組みにできるかで決まります。", "収入が増えても残らないときは、運よりもお金の流れ方を見直す必要があります。"],
  };
  const list = ja[domain] ?? ["この章では、命式の特徴が日常でどう表れるかを具体的に見ていきます。"];
  return list[index % list.length];
}

function directAnswer(question: string, evidence: string, domain: string, productId?: string): string {
  if (productId === "saju-compat") {
    return `この二人についての答えは、Aさんの${domain}とBさんの${domain}の速度差を、相性の良し悪しではなく調整条件として扱うことです。根拠は「${evidence}」に表れています。`;
  }
  if (/恋愛/.test(question)) return `この問いへの答えは、${domain}で相手の一部分だけを見て結論を急ぎやすい点です。根拠となる「${evidence}」を、距離を置く理由ではなく確認すべき条件として使います。`;
  if (/仕事/.test(question)) return `この問いへの答えは、${domain}で得意な役割と負担になる環境を分けることです。「${evidence}」が、向いている進め方を判断する根拠になります。`;
  if (/お金/.test(question)) return `この問いへの答えは、${domain}で気分に任せた判断を仕組みに置き換えることです。「${evidence}」から、収入・支出・継続のどこを先に整えるかを読みます。`;
  if (/生活/.test(question)) return `この問いへの答えは、${domain}で一度に多くを変えず、負担の出る場面を一つ記録することです。「${evidence}」が、その観察点を選ぶ根拠になります。`;
  return `この問いへの答えは、${domain}で自然に使える強みと、疲れたときに過剰になりやすい反応を分けることです。「${evidence}」から、その境目を具体的に読み取ります。`;
}

function concreteAction(profile: ProductProfile, productId: string | undefined, chapterIndex: number, domain: string): string {
  if (productId === "saju-compat") {
    return [
      "次の連絡を送る前にスマートフォンのメモへ希望を一文で書き、送信後24時間は結論を急がず、二人の反応を記録してください。",
      "今週の対話では、AさんとBさんが一度ずつ希望を言葉にし、最後に合意した役割をメモへ残してください。",
      "再会を考える場合は、過去の問題が変わった事実を一つだけ確認し、確認できない約束を判断材料にしないでください。",
    ][chapterIndex % 3];
  }
  const domainAction: Record<string, string[]> = {
    "自分の持ち味": [
      "今週の水曜日、スマートフォンのメモに迷った選択と決め手を一行ずつ書き、三日後に見返してください。",
      "次に予定が崩れたとき、返事を三秒待ってから、守ることを一つだけ決めてください。",
    ],
    "人との距離感": [
      "次の会話では、相手の言葉を一文で要約してから自分の希望を伝え、相手の反応をメモしてください。",
      "今週一度、気になった言葉をその場で結論にせず、寝る前の5分間に事実と解釈へ分けてください。",
    ],
    "仕事の進め方": [
      "次の打合せで発言前に相手の案を一文で要約し、その後に自分の提案を一つだけ加えてください。",
      "仕事を始める前に、デスクのメモへ終了条件を一行で書き、連続3日できたか確認してください。",
    ],
    "お金との付き合い": [
      "今週の水曜日、スマートフォンの家計メモへ予定外の出費を一件だけ記録し、72時間後に必要性を見直してください。",
      "給料日の夜に固定費・学び・衝動買いの三欄を作り、各支出を一つずつ振り分けてください。",
    ],
  };
  const actions = domainAction[domain] ?? [profile.actions[chapterIndex % profile.actions.length]];
  return actions[chapterIndex % actions.length];
}

/** 保存済み原稿に残った機械的な章末定型句だけを、商品固有の行動へ置き換える。 */
function polishSavedProse(content: string, profile: ProductProfile, chapterIndex: number): string {
  const action = profile.actions[chapterIndex % profile.actions.length];
  const check = profile.checks[chapterIndex % profile.checks.length];
  return naturalizeSavedProse(content).split(/\n{2,}/).map((paragraph) => {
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
  // 길이를 맞추기 위해 원문을 반복하면 판매용 원고가 아니라 문장 채우기가 된다.
  // 원문은 고객에게 그대로 복사하지 않고, 계산 근거로 사용할 문장만 남긴다.
  const rounds = 2;
  return chapters.map((chapter, chapterIndex) => {
    const title = clean(chapter.chapterTitle, `第${chapterIndex + 1}章　命式から読むテーマ`);
    const sourceForEvidence = naturalizeSavedProse(chapter.content.trim());
    const additions: string[] = [];
    const usedEvidence = new Set<string>();
    for (let round = 0; round < rounds; round++) {
      const question = questionFor(productQuestions, chapterIndex);
      const domain = domainsForChapter(profile, productId, chapterIndex, question)[0];
      const opening = hookOpening(domain, question, chapterIndex + round);
      let evidence = excerpt(sourceForEvidence, chapterIndex + round * 2);
      let evidenceKey = evidence.replace(/[\s「」『』。、，,]/g, "");
      if (usedEvidence.has(evidenceKey)) {
        evidence = excerpt(`${sourceForEvidence}。${chapter.content}`, chapterIndex + round * 3 + 1);
        evidenceKey = evidence.replace(/[\s「」『』。、，,]/g, "");
      }
      usedEvidence.add(evidenceKey);
      const action = concreteAction(profile, productId, chapterIndex, domain);
      const check = profile.checks[(chapterIndex + round * 3) % profile.checks.length];
      const scene = [
        "予定外の依頼を受けたとき",
        "大切な相手と意見が食い違ったとき",
        "疲れが残る日に判断を求められたとき",
      ][(chapterIndex + round) % 3];
      const sceneLead = [
        `${scene}、この特徴は気持ちの問題だけでなく、選択の順番に表れます。`,
        `${scene}、反応を止める必要はありません。まず状況を一つずつ分けて考えます。`,
      ][round];
      const relationshipView = productId === "saju-compat"
        ? "Aさんが先に言葉にして整理したい場面でも、Bさんは時間を置いてから答えを選びやすいなど、二人の違いを優劣ではなく速度の差として読みます。"
        : "";
      additions.push([
        `### ${domain}`,
        `${opening} ${directAnswer(question, evidence, domain, productId)}`,
        `${sceneLead} ${relationshipView} ${check} この章では、結果の吉凶よりも負担が増える条件と力を使える条件の違いを見ます。`,
        `実践するなら、${action}`,
      ].join("\n\n"));
    }
    const previous = chapterIndex > 0 ? `前章「${clean(chapters[chapterIndex - 1]?.chapterTitle, "前のテーマ") }」で見た内容を土台に、ここでは${profile.name}の別の場面へ進みます。` : "";
    return { ...chapter, chapterTitle: title, content: `${previous ? `${previous}\n\n` : ""}${additions.join("\n\n")}`.trim() };
  });
}
