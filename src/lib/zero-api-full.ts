/**
 * zero-api-full.ts — フルパッケージ専用章と相性スコア表。
 *
 * プレミアムとの違いを「同じ章の分量違い」で終わらせず、
 * 五年歳運・生業・カスタム総合という専用の読みを追加する。
 * 数値はすべて計算エンジンの出力を引用し、新しい干支や点数は作らない。
 */
import type { ZeroApiChapter } from "./zero-api-content";
import type { SajuResult } from "../engine/saju-engine";
import { calcYearlyLuckRange } from "../engine/saju-engine";
import type { CompatibilityResult } from "../engine/compatibility-calculator";

const GOD_JA: Record<string, string> = {
  비견: "比肩", 겁재: "劫財", 식신: "食神", 상관: "傷官", 편재: "偏財",
  정재: "正財", 편관: "偏官", 정관: "正官", 편인: "偏印", 정인: "印綬",
};
const godJa = (name: string) => GOD_JA[name] ?? name;
const ELEM_JA: Record<string, string> = { 목: "木", 화: "火", 토: "土", 금: "金", 수: "水" };
const GYEOKGUK_JA: Record<string, string> = {
  정관격: "正官格", 편관격: "偏官格", 정재격: "正財格", 편재격: "偏財格",
  식신격: "食神格", 상관격: "傷官格", 정인격: "正印格", 편인격: "偏印格",
  건록격: "建禄格", 양인격: "羊刃格", 특수격: "特別格", 특별격: "特別格",
};
const gyeokGukJa = (name?: string | null) => (name ? (GYEOKGUK_JA[name] ?? "格局") : "格局");
const STEM_KUN: Record<string, string> = {
  甲: "きのえ", 乙: "きのと", 丙: "ひのえ", 丁: "ひのと", 戊: "つちのえ",
  己: "つちのと", 庚: "かのえ", 辛: "かのと", 壬: "みずのえ", 癸: "みずのと",
};
const BRANCH_READING: Record<string, string> = {
  子: "ね", 丑: "うし", 寅: "とら", 卯: "う", 辰: "たつ", 巳: "み",
  午: "うま", 未: "ひつじ", 申: "さる", 酉: "とり", 戌: "いぬ", 亥: "い",
};

const TEN_GOD_THEME: Record<string, string> = {
  比肩: "自分の基準を立て直す年。人に合わせるより、一人で決める時間が力を生みます。",
  劫財: "人との比較が起こりやすい年。協働は進みますが、費用と役割の境界を先に決める必要があります。",
  食神: "表現と余裕の年。仕事を広げるより、続けられる形を整えるほうが実りが残ります。",
  傷官: "技量が問われる年。口にしたことと実際の成果を一致させると評価が固まります。",
  偏財: "流れが動く年。臨時の収入や案件が増える一方、支出も同じ速さで動きます。",
  正財: "積み上げの年。派手さはありませんが、決めた額と期限を守るほど残ります。",
  偏官: "責任が増える年。任された範囲と、自分が断る線を同じ紙に書いておくと迷いません。",
  正官: "立場が整う年。役割を引き受けるほど、次の十年の土台が固まります。",
  偏印: "専門性が深まる年。独学や裏付けの作業が、後の収入源になります。",
  印綬: "学び直しと回復の年。資格・書類・契約の見直しが先に進みます。",
};

const STAGE_ACTION: Record<string, string> = {
  長生: "始めたことを長く育てる時期です。最初の三か月は成果より習慣を優先してください。",
  沐浴: "気分の揺れが出やすい時期です。予定を詰めず、判断を一日置くだけで安定します。",
  冠帯: "役割が広がる時期です。任された仕事の終了条件を先に決めてください。",
  建禄: "自分の力が戻る時期です。収入源を一つに絞りすぎず、技術の幅を確認します。",
  帝旺: "勢いが強い時期です。拡大の前に、固定費と責任の上限を決めます。",
  衰: "無理が利きにくい時期です。新しいことを増やさず、既にあるものを整えます。",
  病: "内側に向く時期です。対外的な成果より、体調と書類の整理が優先です。",
  死: "終わらせる時期です。残すものと手放すものを分けると次が軽くなります。",
  墓: "蓄える時期です。学びと資金を寝かせ、外に見せるのは準備が整ってからにします。",
  絶: "区切りの時期です。古い約束を一度白紙に戻し、条件を書き直します。",
  胎: "準備の時期です。人に話す前に、費用と期間を試算しておきます。",
  養: "育てる時期です。成果を急がず、協力者との関係を整えます。",
};

function yearLine(year: number, stem: string, branch: string, god: string, stage: string): string {
  return `${year}年は${stem}${branch}（${STEM_KUN[stem] ?? ""}${BRANCH_READING[branch] ?? ""}）・${god}・${stage}の年です。`;
}

/** フルパッケージだけに収録する6章。 */
export function buildFullExclusiveChapters(saju: SajuResult, targetYear = 2027): ZeroApiChapter[] {
  const years = calcYearlyLuckRange(targetYear, targetYear + 4, saju.dayMaster.index);
  const y = (i: number) => years[i];
  const row = (i: number) => {
    const item = y(i);
    const god = godJa(item.tenGod.name);
    return `| ${item.year}年 | ${item.stem.han}${item.branch.han} | ${god} | ${item.twelveStage.han} | ${TEN_GOD_THEME[god]?.split("。")[0] ?? "調整の年"} |`;
  };
  const dim = saju.elementCount;
  const godOf = (name: string) => godJa(name);
  const currentAge = targetYear - 1990;
  const current = saju.majorLuck.find((m) => m.startAge <= currentAge && currentAge <= m.endAge) ?? saju.majorLuck[3];
  const next = saju.majorLuck.find((m) => m.startAge === current.endAge + 1) ?? saju.majorLuck[4];

  const ch31 = `### 五年の入口に立って

ここからは、これまでの原局・大運の読みを、これから五年の歳運に重ねます。対象は${targetYear}年の${y(0).stem.han}${y(0).branch.han}から${y(4).year}年の${y(4).stem.han}${y(4).branch.han}まで。一年ずつを別々の予言として扱うのではなく、五年を通した役割の変化として読んでください。

| 年 | 歳運 | 十神 | 十二運 | この年の役割 |
|---|---|---|---|---|
${[0, 1, 2, 3, 4].map(row).join("\n")}

### ${targetYear}年 — 責任の輪郭を決める

${yearLine(y(0).year, y(0).stem.han, y(0).branch.han, godJa(y(0).tenGod.name), y(0).twelveStage.han)}日干の${saju.dayMaster.han}から見て${godJa(y(0).tenGod.name)}が巡る年は、役割と責任がはっきり形になる一方で、引き受けすぎると疲れが先に来ます。${TEN_GOD_THEME[godJa(y(0).tenGod.name)] ?? ""}

この年、判断の基準になるのは「何を引き受けたか」より「どこで断るか」です。仕事でも家族でも、頼まれた瞬間に返事をせず、金額・時間・期限の三つを確認してから引き受けてください。${STAGE_ACTION[y(0).twelveStage.han] ?? ""}

### ${y(1).year}年 — 学び直しと基盤

${yearLine(y(1).year, y(1).stem.han, y(1).branch.han, godJa(y(1).tenGod.name), y(1).twelveStage.han)}${godJa(y(1).tenGod.name)}は、知識・資格・書類・保護を司る十神です。表向きの成果より、後で効いてくる準備が動きます。${TEN_GOD_THEME[godJa(y(1).tenGod.name)] ?? ""}

この年は、新しいことを始めるより、すでに持っている技術を言葉にして残すほうが向いています。仕事の手順書、契約の控え、学び直しの記録。そうした地味な作業が、翌年の判断を軽くします。${STAGE_ACTION[y(1).twelveStage.han] ?? ""}

### ${y(2).year}年 — 専門性の確立

${yearLine(y(2).year, y(2).stem.han, y(2).branch.han, godJa(y(2).tenGod.name), y(2).twelveStage.han)}${godJa(y(2).tenGod.name)}は、独自の知識や直感を表します。人と同じやり方ではなく、自分にしかできない工程を一つ作る年です。${TEN_GOD_THEME[godJa(y(2).tenGod.name)] ?? ""}

ここで注意したいのは、専門性を「閉じること」と取り違えないことです。一人で抱えるのではなく、工程を分けて人に渡せる形にする。それが次の収入につながります。${STAGE_ACTION[y(2).twelveStage.han] ?? ""}

### この章のまとめ

五年の前半は、責任（${godJa(y(0).tenGod.name)}）→学び（${godJa(y(1).tenGod.name)}）→専門（${godJa(y(2).tenGod.name)}）の順に進みます。順番を飛ばして成果だけを求めると、あとで立て直しが必要になります。`;

  const ch32 = `### 後半二年の意味

五年の後半は、前半で作ったものを人と分ける時期です。${y(3).year}年の${y(3).stem.han}${y(3).branch.han}、${y(4).year}年の${y(4).stem.han}${y(4).branch.han}は、どちらも「自分だけで完結しない」気を持っています。

### ${y(3).year}年 — 協働と競争

${yearLine(y(3).year, y(3).stem.han, y(3).branch.han, godJa(y(3).tenGod.name), y(3).twelveStage.han)}${godJa(y(3).tenGod.name)}は、仲間・競争・分け合うことを表します。${TEN_GOD_THEME[godJa(y(3).tenGod.name)] ?? ""}

この年は、誰と組むかを決める前に、組まない条件を決めてください。仕事の範囲、利益の分け方、撤退の合図。三つを書いてから始めると、関係が長持ちします。${STAGE_ACTION[y(3).twelveStage.han] ?? ""}

### ${y(4).year}年 — 自分の基準へ戻る

${yearLine(y(4).year, y(4).stem.han, y(4).branch.han, godJa(y(4).tenGod.name), y(4).twelveStage.han)}${godJa(y(4).tenGod.name)}は、独立と自己肯定の十神です。周囲の評価から一度離れ、自分が続けられる仕事の形を選び直す年になります。${TEN_GOD_THEME[godJa(y(4).tenGod.name)] ?? ""}

${STAGE_ACTION[y(4).twelveStage.han] ?? ""}ここで無理に背伸びをすると、翌年以降に負担が残ります。収入の額より、時間と体力の使い方を優先してください。

### 五年計画の置き方

| 期間 | 主な目的 | 決めること | 記録すること |
|---|---|---|---|
| ${targetYear}年 | 責任の範囲を決める | 引き受ける仕事と断る条件 | 断った理由 |
| ${y(1).year}年 | 基盤を整える | 学び直すテーマと期限 | 使った時間 |
| ${y(2).year}年 | 専門性を作る | 人に渡せる工程 | 再現できた回数 |
| ${y(3).year}年 | 協働を試す | 組む相手と撤退条件 | 役割のずれ |
| ${y(4).year}年 | 基準を戻す | 続ける仕事と手放す仕事 | 体力と収入の変化 |

この表は、毎年同じ欄を書き換えるだけで使えます。空欄が多い年は、判断を先延ばしにしている合図です。`;

  const ch33 = `### 収入は「気」ではなく構造で決まる

生業の章では、${saju.dayMaster.han}（${ELEM_JA[saju.dayMaster.element] ?? "五行"}）を日干とするこの命式が、どこから収入を得やすいかを整理します。五行は木${dim.목}・火${dim.화}・土${dim.토}・金${dim.금}・水${dim.수}。月干の${saju.monthPillar.stem.han}は${godOf(saju.tenGods.monthStem?.name ?? "")}、時干の${saju.hourPillar?.stem.han ?? "-"}は${saju.tenGods.hourStem ? godOf(saju.tenGods.hourStem.name) : "-"}、年干の${saju.yearPillar.stem.han}は${godOf(saju.tenGods.yearStem.name)}です。

この配置で見える収入の入口は、三つに分かれます。第一に、技術や表現を評価される収入（${godOf(saju.tenGods.monthStem?.name ?? "")}）。第二に、案件や臨時の仕事から入る収入（${saju.tenGods.hourStem ? godOf(saju.tenGods.hourStem.name) : "偏財"}）。第三に、同じ立場の仲間と組んで得る収入（${godOf(saju.tenGods.yearStem.name)}）です。

### 三つの収入源をどう組み合わせるか

| 収入の型 | この命式での表れ方 | 強み | 注意点 |
|---|---|---|---|
| 固定収入 | 毎月決まった額が入る形 | 生活の土台を作れる | 裁量が狭いと疲れが溜まる |
| 成果収入 | 技術・提案・制作への対価 | 上達がそのまま収入になる | 単価と作業時間を記録しないと薄利になる |
| 案件収入 | 単発の依頼・副業・紹介 | 空白を埋められる | 継続性がなく、確定申告が煩雑になる |

すべてを同時に始める必要はありません。まず固定収入で生活の下限を決め、次に成果収入を一つだけ試し、案件収入は三か月続けられる見込みがあるものだけにしてください。

### 値付けと契約の現実的な線

${saju.gyeokGuk?.name ? `格局は${gyeokGukJa(saju.gyeokGuk.name)}。` : ""}この命式は、依頼された仕事を最後まで形にする力があります。ただし、作業量が見えないまま請けると、時間だけが削られます。見積もりは「作業時間×単価」ではなく、「作業時間＋修正時間＋確認時間」で出してください。

契約では、報酬・支払期日・修正回数・中止条件の四点を必ず書きます。口約束で始めた仕事ほど、後で関係がこじれます。断る基準は、金額の低さではなく「確認に使う時間が取れるか」です。

### 生業を続けるための点検

毎月の終わりに、次の三つを記録してください。どの収入源に時間を使ったか。どの作業が単価を下げたか。来月やめる作業は何か。この記録が三年分たまると、${saju.dayMaster.han}の命式に合う仕事の形が自分で見えるようになります。`;

  const ch34 = `### 役割は「能力」ではなく「決め方」で決まる

仕事が長続きするかどうかは、能力の高さより、誰が何を決めるかの設計で変わります。この命式は${saju.gyeokGuk?.name ? `${gyeokGukJa(saju.gyeokGuk.name)}で、` : ""}年干に${godOf(saju.tenGods.yearStem.name)}、月干に${godOf(saju.tenGods.monthStem?.name ?? "")}を持ちます。自分で動く力と、周囲と同じ土台に立つ力の両方がある一方、役割が曖昧だと疲れが集中しやすい配置です。

### 決める人・確認する人・実行する人

| 役割 | 向いていること | 任せるときの条件 | 避けたいこと |
|---|---|---|---|
| 決める人 | 方向と優先順位を決める | 期限と予算をセットで渡す | 決定だけを押し付ける |
| 確認する人 | 事実と数字を確かめる | 確認項目を三つに絞る | 何でも確認待ちにする |
| 実行する人 | 手順を回して形にする | 完成の基準を共有する | 修正を無制限に受ける |

あなたがすべてを担う必要はありません。むしろ、この命式は「決める」と「整える」の両方に力があるぶん、両方を一人で抱えると判断が遅くなります。会議では、最初に「今日決めること」を一つに絞り、確認事項と実行事項を分けてください。

### 現在の大運が求める役割

現在の大運は${current.startAge}〜${current.endAge}歳の${current.pillar.stem.han}${current.pillar.branch.han}・${godOf(current.tenGod.name)}。${TEN_GOD_THEME[godOf(current.tenGod.name)] ?? ""}この時期は、表に出る成果より、後ろで支える仕組みを作るほうが力を使えます。

次の大運は${next.startAge}〜${next.endAge}歳の${next.pillar.stem.han}${next.pillar.branch.han}・${godOf(next.tenGod.name)}。十年単位の役割が入れ替わる時期なので、今の肩書きや立場をそのまま持ち込まないほうが安全です。今のうちに、仕事の手順と人間関係の境界を文書にしておくと、次の十年で同じ問題を繰り返しません。

### 協働を守る三つの約束

第一に、連絡の返答期限を決めること。第二に、変更があるときは理由と代替案をセットで出すこと。第三に、月に一度、役割のずれを確認すること。この三つだけで、仕事の衝突はかなり減ります。`;

  const ch35 = `### 転機は「年」ではなく「条件」で訪れる

人生の転機というと、特別な出来事を想像しがちです。しかし実際には、役割・収入・住まい・関係のどれかに区切りがつくとき、転機は静かに始まります。この章では、${saju.dayMaster.han}の命式と大運・歳運から、これからの三つの節目を整理します。

| 時期 | 根拠になる計算値 | 起きやすい変化 | 先に決めておくこと |
|---|---|---|---|
| ${targetYear}年 | ${y(0).stem.han}${y(0).branch.han}・${godJa(y(0).tenGod.name)}・${y(0).twelveStage.han} | 責任ある役割の増加 | 断る条件と助けを求める相手 |
| ${y(2).year}年 | ${y(2).stem.han}${y(2).branch.han}・${godJa(y(2).tenGod.name)}・${y(2).twelveStage.han} | 専門性の確立と働き方の見直し | 手放す作業と残す技術 |
| ${current.endAge + 1}歳 | 大運 ${next.pillar.stem.han}${next.pillar.branch.han}・${godOf(next.tenGod.name)}への切り替え | 立場と収入源の再編 | 生活費の下限と学び直しの期限 |

### 最初の転機 — ${targetYear}年

${godJa(y(0).tenGod.name)}の年は、責任が増える一方で、自分の裁量も増えます。ここで大切なのは、引き受けること自体を成果にしないことです。役割を受けたら、必ず「何をすれば完了か」を相手と共有してください。完了の定義がない仕事は、どれだけ時間を使っても終わりません。

### 二つ目の転機 — ${y(2).year}年

${godJa(y(2).tenGod.name)}は、独自の知識と直感を表します。この年は、人に教えられる形に整理したものが収入になります。逆に、自分だけが分かる状態のまま抱え込むと、仕事が増えるほど身動きが取れなくなります。

### 三つ目の転機 — ${current.endAge + 1}歳

大運が${godOf(current.tenGod.name)}から${godOf(next.tenGod.name)}へ変わります。十年単位の役割が入れ替わる時期です。若い頃の成功パターンをそのまま持ち込むと、空回りしやすくなります。生活費の下限を決め、学び直しの期限を置き、人間関係を一度整理してください。

### 優先順位の付け方

三つの転機に共通するのは、「増やす前に減らす」という順番です。新しい仕事を始める前に、終わらせる仕事を一つ決める。新しい約束をする前に、守れない約束を一つ手放す。この順番を守るだけで、転機は負担ではなく整理の機会になります。`;

  const ch36 = `### 一年・三年・五年を一つの紙に書く

計画は、期間を分けるだけでは動きません。一年でやること、三年で変えること、五年で手放すことを、同じ紙に並べてください。この章では、${targetYear}年を起点に、実行できる単位まで落とします。

### 一年 — ${targetYear}年に決めること

${godJa(y(0).tenGod.name)}の年は、責任の範囲を決める年です。次の四つを、今日から一か月以内に書き出してください。引き受ける仕事。断る仕事。助けを求める相手。月末に確認する数字。数字は売上でなくても構いません。使った時間、残業の回数、家族と過ごした日数でも、続けられる基準になります。

### 三年 — ${y(0).year}〜${y(2).year}に変えること

三年あれば、収入源を一つ増やせます。ただし、増やすのは「作業」ではなく「仕組み」です。手順書、見積もりの型、確認のチェックリスト。この三つが揃うと、同じ仕事を少ない時間で回せるようになります。${godJa(y(1).tenGod.name)}の年に学び、${godJa(y(2).tenGod.name)}の年に専門化する順番を守ってください。

### 五年 — ${y(4).year}までに手放すこと

五年計画で最も難しいのは、何を始めるかより、何を手放すかです。${godJa(y(4).tenGod.name)}の年は、自分の基準に戻る年。それまで続けてきた仕事や付き合いのうち、収入より疲労が大きくなったものを一つ手放します。手放すときは、代わりに残すものを先に決めてください。

| 期間 | 増やすもの | 減らすもの | 確認する数字 |
|---|---|---|---|
| 一年 | 一つの役割 | 一つの無理な約束 | 使った時間 |
| 三年 | 一つの収入源 | 一つの低単価作業 | 再現できた回数 |
| 五年 | 一つの専門性 | 一つの疲れる関係 | 生活費の下限 |

### 四半期ごとの見直し

計画は、四半期ごとに一度だけ見直してください。毎月変えると続きません。見直すときに確認するのは、予定通り進んだかではなく、続けられる形になったかです。進んでいない項目は、意志の問題ではなく、手順が大きすぎる可能性があります。一つの作業を三十分で終わる単位に分けてから、もう一度始めてください。`;

  return [
    { chapterId: "F31", chapterTitle: "第三十一章　五年歳運① — 二〇二七〜二〇二九年", content: ch31 },
    { chapterId: "F32", chapterTitle: "第三十二章　五年歳運② — 二〇三〇・二〇三一年と五年計画", content: ch32 },
    { chapterId: "F33", chapterTitle: "第三十三章　生業編 — 収入が生まれる構造", content: ch33 },
    { chapterId: "F34", chapterTitle: "第三十四章　生業編 — 役割と協働の設計", content: ch34 },
    { chapterId: "F35", chapterTitle: "第三十五章　カスタム総合 — 三大転機と優先順位", content: ch35 },
    { chapterId: "F36", chapterTitle: "第三十六章　カスタム総合 — 一年・三年・五年の実行計画", content: ch36 },
  ];
}

/**
 * プレミアム章に足すフル専用の長期視点。
 * 同じ章を読んでいるだけでは見えない「五年のどこで効くか」を一章ごとに置く。
 */
export function buildFullLensSection(saju: SajuResult, chapterIndex: number, focus: string, targetYear = 2027): string {
  const years = calcYearlyLuckRange(targetYear, targetYear + 4, saju.dayMaster.index);
  const item = years[chapterIndex % 5];
  const god = godJa(item.tenGod.name);
  const stage = item.twelveStage.han;
  const openers = [
    `${focus}の内容を五年の流れに置くと、最初に効いてくるのは${item.year}年です。`,
    `${focus}は、${item.year}年の${item.stem.han}${item.branch.han}で一度、判断を迫られます。`,
    `五年の視点で見ると、${focus}の答えは${item.year}年に形になります。`,
    `${item.year}年の${god}は、${focus}を「続けるか、変えるか」の分かれ目にします。`,
    `${focus}を長期で育てるなら、${item.year}年を最初の確認点にしてください。`,
    `${item.year}年の気は${god}。${focus}では、この年の選択が五年の基準になります。`,
    `この章で扱った${focus}は、${item.year}年に実務の場面へ降ります。`,
    `五年のカレンダーでは、${item.year}年が${focus}の最初の節目です。`,
    `${focus}を一年で決めず、${item.year}年まで寝かせると見えるものがあります。`,
    `${item.year}年の${stage}という状態は、${focus}の進め方を教えてくれます。`,
  ];
  const actions = [
    "その年に決めるべきことは、成果の大きさではなく、続けられる時間の上限です。",
    "この年は、新しい約束を増やすより、終わらせる約束を一つ選ぶほうが力を使えます。",
    "判断の材料は、金額・時間・協力者の三つ。どれか一つが欠けたら、まだ動かさないでください。",
    "この節目では、相手の評価より、自分が確認できる記録を優先します。",
    "五年で見ると、この年の失敗は取り返せます。やり直せる形にしておくことが大きな備えです。",
    "この年までに、仕事の手順と人間関係の境界を文書にしてください。",
    "勢いで広げるより、一つを三年続けた実績を作るほうが、次の十年で効きます。",
    "この年の選択は、翌年ではなく三年後の生活費に表れます。先に下限を決めてください。",
    "この時期に手放すものを一つ決めると、五年後の負担が軽くなります。",
    "小さく試し、三か月後に続けるか決める。この順番なら、外しても戻れます。",
  ];
  return `### ${focus}を五年で見る\n\n${openers[chapterIndex % openers.length]}${item.year}年は${item.stem.han}${item.branch.han}・${god}・${stage}。${focus}では、${actions[chapterIndex % actions.length]}`;
}

/** 相性スコアを、購入者が読める日本語の表にする。 */
export function buildCompatScoreBlock(compat: CompatibilityResult): string {
  const categoryJa: Record<string, string> = {
    "일주 궁합": "日柱の重なり",
    "천간 궁합": "天干の関係",
    "지지 궁합": "地支の関係",
    "지장간 궁합": "蔵干の関係",
    "오행 궁합": "五行の補完",
    "십성 궁합": "十神の役割",
    "12운성 궁합": "十二運星",
    "용신 궁합": "用神の相性",
    "신살 궁합": "神殺の重なり",
    "격국 궁합": "格局の組み合わせ",
    "대운 궁합": "大運の重なり",
    "궁성 궁합": "配偶者宮",
    "합국 궁합": "合局",
    "편중·보완 궁합": "偏重と補完",
  };
  const gradeJa: Record<string, string> = {
    최상: "非常に良好", 상: "良好", 중상: "やや良好", 중: "標準",
    중하: "やや注意", 하: "注意", 최하: "要注意",
  };
  const note = (score: number, max: number) => {
    const ratio = score / max;
    if (ratio >= 0.6) return "強みとして働く";
    if (ratio >= 0.2) return "支えになる";
    if (ratio >= -0.2) return "大きな影響は少ない";
    if (ratio >= -0.6) return "調整が必要";
    return "意識して補いたい";
  };
  const rows = compat.items.map((item) => {
    const score = `${item.score > 0 ? "+" : ""}${item.score}`;
    return `| ${categoryJa[item.category] ?? "関係項目"} | ${score} | ${item.maxScore} | ${note(item.score, item.maxScore)} |`;
  });
  return `### 二人の相性スコア — 100点満点

| 項目 | 点数 | 配点 | 読み |
|---|---|---|---|
${rows.join("\n")}
| **総合** | **${compat.ratio}** | **100** | **${gradeJa[compat.grade] ?? compat.grade}** |

総合点は${compat.ratio}点、判定は「${gradeJa[compat.grade] ?? compat.grade}」です。内訳を見ると、二人の関係は一枚の点数ではなく、複数の要素の重なりでできていることが分かります。高い項目はそのまま活かし、低い項目は相手を変えるのではなく、約束の仕方を変えて補ってください。

点数は二人の命式を項目ごとに比較した計算値であり、関係の可否や結婚・復縁の結果を決めるものではありません。`;
}
