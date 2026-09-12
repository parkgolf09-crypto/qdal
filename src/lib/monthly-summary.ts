/**
 * monthly-summary.ts — 月間運勢の無料サマリー生成器（計算エンジンのみ・GPT不使用）
 *
 * 計算値は一切変更せず、/api/saju が返すデータから以下の日本語ブロックを作る:
 *   monthlyTheme        今月のテーマ（1文・可能性表現）
 *   oneLineHooks        個別化されたフック文2つ
 *   currentLuckSummary  今月の流れ（2〜3文）
 *   studyOrWorkAdvice   学び・仕事
 *   relationshipAdvice  人間関係（未成年は友情・表現中心の安全表現）
 *   healthOrConditionAdvice コンディション
 *   moneyAdvice         お金・活動
 *   actionTip           今月の行動アドバイス
 *   reportPreview       有料レポートの紹介文（3〜5文）
 *
 * すべて「〜しやすい」「〜を意識するとよいでしょう」の可能性表現で、
 * 疾病・事故・死亡・妊娠・投資収益・合格などを断定しない。
 */
import type { SajuResult } from "@/engine/saju-engine";
import { buildMonthCalendar } from "@/lib/prompts/shared";
import { TEN_GOD_JA, containsHangul } from "@/lib/jp";

export interface MonthlySummary {
  targetYear: number;
  targetMonth: number;
  monthPillar: string;
  /** 読者プロフィール（名前・年齢・現在の大運） */
  reader: { name: string; age: number; ageGroup: string; isMinor: boolean; currentDaeyun: string };
  monthlyTheme: string;
  oneLineHooks: string[];
  currentLuckSummary: string;
  studyOrWorkAdvice: string;
  relationshipAdvice: string;
  healthOrConditionAdvice: string;
  moneyAdvice: string;
  actionTip: string;
  reportPreview: string;
  /** 根拠データ（画面の「計算根拠」表示用） */
  basis: { monthTenGod: string; bestDays: string[]; carefulDays: string[]; restDays: string[] };
}

/** 월간 십신 그룹 분류 */
function godGroup(tenGodName: string): "in" | "shoku" | "zai" | "kan" | "hi" {
  if (tenGodName === "정인" || tenGodName === "편인") return "in";
  if (tenGodName === "식신" || tenGodName === "상관") return "shoku";
  if (tenGodName === "정재" || tenGodName === "편재") return "zai";
  if (tenGodName === "정관" || tenGodName === "편관") return "kan";
  return "hi";
}

const THEME_BY_GROUP: Record<string, { theme: string; flow: string }> = {
  in: {
    theme: "吸収と整理の月 — 学んだことが土台になる時期",
    flow: "ゆっくり考えを整えると、直感が働きやすい流れです。無理に動かず、周囲の助けを取り入れると運気が乗りやすいと読めます。",
  },
  shoku: {
    theme: "表現と発信の月 — 自分らしさが形になる時期",
    flow: "やりたいことを言葉や作品にしてみると、思わぬ反応が返ってきやすい時期です。ペース配分を守れば楽しみながら前に進めます。",
  },
  zai: {
    theme: "行動と実利の月 — 動いた分が成果になりやすい時期",
    flow: "計画していたことに着手しやすい流れです。大きな判断の前に数字を確認すると、金銭面も整いやすいと読めます。",
  },
  kan: {
    theme: "責任とチャレンジの月 — 試される場面が成長の種になる時期",
    flow: "頼まれごとや役割が増えやすい時期です。優先順位をつけて取り組めば、評価につながりやすいと読めます。",
  },
  hi: {
    theme: "自分らしさと仲間の月 — 主導権を握りやすい時期",
    flow: "自分の軸がはっきりする流れです。協力者と進めると摩擦が減り、目的達成に近づきやすいと読めます。",
  },
};

const FIELD_BY_GROUP: Record<string, { work: string; rel: string; health: string; money: string }> = {
  in: {
    work: "学び・仕事：新しい知識や資料を取り込む日にすると、案外すらすら進みやすい時期。資格の勉強や情報整理に向いています。",
    rel: "人間関係：先輩・目上の人からの助言が役立ちやすい時期。わからないことは質問しておくと後で効いてきます。",
    health: "コンディション：考えすぎて眠りが浅くなりやすい時期。寝る前のスマホを少し控えるだけでも違います。",
    money: "お金・活動：大きな出し入れより「積み立て・見直し」が合う時期。定額の支出を見直すと効果を実感しやすいです。",
  },
  shoku: {
    work: "学び・仕事：アイデアを出す・発表する日に力が入りやすい時期。完璧を目指さず、まず形にしてみると好評を得やすいです。",
    rel: "人間関係：軽やかな雑談や趣味の話から縁が広がりやすい時期。あなたの表現力が話のきっかけになります。",
    health: "コンディション：食や趣味を楽しむと元気を回復しやすい時期。ただし食べ過ぎ・夜ふかしはほどほどに。",
    money: "お金・活動：趣味や自己投資にお金を使うと満足度が高い時期。衝動買いだけ少し手を止めて一晩置いてみて。",
  },
  zai: {
    work: "学び・仕事：実務を進める・成果を出す日に適した時期。細かいタスクを数値で管理すると成果が見えやすくなります。",
    rel: "人間関係：实用的なつながり（仕事仲間・取引先）が広がりやすい時期。あいさつやお礼を丁寧にすると縁が長続きします。",
    health: "コンディション：活動量が増えて疲れが出やすい時期。予定に休息ブロックを先に入れておくのがおすすめです。",
    money: "お金・活動：収入や交渉の気高まる日があります。大きな買い物は計画した日だけにすると、出費が整いやすいです。",
  },
  kan: {
    work: "学び・仕事：責任ある仕事を任されやすい時期。締め切りを前倒ししておくと、評価につながりやすい流れです。",
    rel: "人間関係：上司・先生など目上との縁が動く時期。報告・連絡・相談をこまめにすると信頼が深まります。",
    health: "コンディション：緊張が続きやすい時期。深呼吸・ストレッチなど短いリセットを一日に数回入れると楽になります。",
    money: "お金・活動：契約や手続きは落ち着いた日を選ぶとミスが減りやすい時期。急な出費は冷静に記録しておきましょう。",
  },
  hi: {
    work: "学び・仕事：自分の得意分野で力を発揮しやすい時期。チームでは先頭に立つ場面が来ても、聞き役に回るとさらに上手くいきます。",
    rel: "人間関係：仲間・同僚との縁が深まる時期。ただし意見がぶつかりやすい日もあるので、言葉はやわらかめに。",
    health: "コンディション：競い心が高まって疲れやすい時期。勝ち負け以外の楽しみを一つ用意しておくと心が整います。",
    money: "お金・活動：共同出費や付き合いの出費が増えやすい時期。予算を先に決めておくと後悔が少ないです。",
  },
};

function ageGroupOf(age: number): string {
  if (age < 10) return "10歳未満";
  if (age < 20) return "10代";
  if (age < 30) return "20代";
  if (age < 40) return "30代";
  if (age < 50) return "40代";
  if (age < 60) return "50代";
  return "60代以上";
}

/** 禁止表現チェック（テスト用に export） */
export function containsForbiddenExpression(text: string): boolean {
  const forbidden = ["必ず成功", "必ず当た", "絶対に当", "死ぬ", "事故に遭う", "病気になる", "妊娠する", "儲かる", "損をする", "不合格", "落ちる"];
  return forbidden.some((f) => text.includes(f));
}

export function buildMonthlySummary(
  saju: SajuResult,
  userName: string,
  gender: "남" | "여",
  now: Date = new Date(),
): MonthlySummary {
  const targetYear = now.getFullYear();
  const targetMonth = now.getMonth() + 1;
  const cal = buildMonthCalendar(targetYear, targetMonth, saju.dayMaster.index, saju.dayMaster.han)!;
  const monthTenGodJa = (TEN_GOD_JA[saju.monthPillar.stem.kor]?.short
    ?? (saju.monthPillar.stem.han && !containsHangul(saju.monthPillar.stem.han) ? saju.monthPillar.stem.han : ""));
  const group = godGroup(saju.monthPillar.stem.kor);
  const t = THEME_BY_GROUP[group];
  const f = FIELD_BY_GROUP[group];

  // 나이 (만 나이 근사 — 생일 지났는지로 보정)
  const sol = saju.solarDate ?? saju.lunarDate;
  let age = now.getFullYear() - sol.year;
  if (now.getMonth() + 1 < sol.month || (now.getMonth() + 1 === sol.month && now.getDate() < sol.day)) age--;
  const isMinor = age < 18;
  const ageGroup = ageGroupOf(age);

  // 현재 대운 (미착수 시에는 대운 문구를 아예 넣지 않는다 — 빈 괄호 방지)
  const cur = saju.majorLuck.find((d) => d.startAge <= age && age <= d.endAge);
  const curTenGodJa = cur ? (TEN_GOD_JA[cur.tenGod.name]?.short ?? cur.tenGod.name) : "";
  const currentDaeyun = cur ? `現在は${cur.startAge}〜${cur.endAge}歳の${curTenGodJa}の時期` : "";

  // 특수 일수 계산 — 일지 브랜치 기준
  const dayBranchIdx = saju.dayPillar.branchIndex;
  const clashIdx = (dayBranchIdx + 6) % 12;
  const bestDays: string[] = [];
  const carefulDays: string[] = [];
  const restDays: string[] = [];
  const STEMS_HAN = ["甲","乙","丙","丁","戊","己","庚","辛","壬","癸"];
  for (const day of cal.days) {
    const [m, d] = day.date.split("/").map(Number);
    const pillar = day.pillar; // e.g. 丙申
    const stemHan = pillar[0];
    const branchHan = pillar[1];
    const BRANCH_HAN = ["子","丑","寅","卯","辰","巳","午","未","申","酉","戌","亥"];
    const bi = BRANCH_HAN.indexOf(branchHan);
    const tgName = day.tenGod.split("（")[0];
    if (tgName === "正財" || tgName === "偏財" || tgName === "正官" || tgName === "偏官") {
      bestDays.push(`${targetMonth}/${d}（${stemHan}${branchHan}・${tgName}）`);
    }
    if (bi === clashIdx) carefulDays.push(`${targetMonth}/${d}（${stemHan}${branchHan}・日支と沖）`);
    if (tgName === "印綬" || tgName === "偏印") restDays.push(`${targetMonth}/${d}（${stemHan}${branchHan}・${tgName}）`);
  }
  const bestTop = bestDays.slice(0, 3);
  const carefulTop = carefulDays.slice(0, 2);
  const restTop = restDays.slice(0, 2);

  const namePart = userName && !containsHangul(userName) ? `${userName}さん` : "あなた";
  const dayMasterJa = saju.dayMaster.han;
  const mpJa = cal.monthPillar;

  // ── 테마·후크 ──
  const monthlyTheme = `${namePart}（${[ageGroup, currentDaeyun].filter(Boolean).join("・")}）にとって、${targetYear}年${targetMonth}月は「${t.theme}」と読めます。`;

  const hook1 = `今月の月柱「${mpJa}」は、あなたの日干「${dayMasterJa}」との組み合わせがテーマ。${t.flow.split("。")[0]}。`;
  const hook2 = bestTop.length > 0
    ? `特に${bestTop[0].split("（")[0]}前後は動きやすい日。追い風を感じたら、そこを狙って動くと流れに乗りやすいです。`
    : `今月は無理に慌てなくても、整えるだけで運気が流れに乗りやすい月です。`;

  const currentLuckSummary = `${t.flow} 月柱「${mpJa}」が、あなたの命式（日干${dayMasterJa}）とどう関わるかで、この月のリズムが決まります。${carefulTop.length > 0 ? `${carefulTop[0].split("（")[0]}は地支が沖する日なので、予定変更や連絡ミスにだけひと工夫を。` : ""}`;

  // ── 분야별 (미성년자 안전 표현) ──
  const studyOrWorkAdvice = f.work;
  const relationshipAdvice = isMinor
    ? "人間関係：今月は友だちやクラスメイトとのつながりがテーマ。好きなことや得意なことを素直に表現すると、仲間からの信頼が深まりやすい時期です。"
    : f.rel;
  const healthOrConditionAdvice = isMinor
    ? "コンディション：勉強と休みのリズムを整えると集中が続きやすい時期。睡眠と好きな遊びの時間を両立させて。"
    : f.health;
  const moneyAdvice = isMinor
    ? "お金・活動：おこづかいの計画を立てる練習に向く時期。欲しいものをリストにして順番を考えると、計画力がつきます。"
    : f.money;

  const actionTip = bestTop.length > 0
    ? `今月の行動アドバイス：${bestTop.map((d) => d.split("（")[0]).join("・")}が動きやすい日。この日に話したいこと・始めたいことを一つ決めておくと、月全体が整いやすいです。${restTop.length > 0 ? `逆に${restTop[0].split("（")[0]}は休んで良い日。頑張らない日も計画に入れておきましょう。` : ""}`
    : `今月の行動アドバイス：焦って動かなくても大丈夫。整える・準備する・周囲に感謝を伝える、の3つを意識すると運気が流れに乗りやすい月です。`;

  const reportPreview = [
    `${namePart}の${targetYear}年${targetMonth}月は「${t.theme.split(" — ")[0]}」を軸に動く月です。`,
    `有料の月間レポートでは、今月${cal.days.length}日分すべての日柱・十星を日付付きで分析し、`,
    `仕事・学びが乗る日、縁が広がる日、ゆっくり整える日をカレンダーにしてまとめます。`,
    careulOrEmpty(carefulTop),
    `さらに週ごとのハイライトと「今月の推奨アクション3つ」まで、A4 PDF保存版でお届けします。`,
  ].filter(Boolean).join("");

  return {
    targetYear,
    targetMonth,
    monthPillar: mpJa,
    reader: { name: userName ?? "", age, ageGroup, isMinor, currentDaeyun },
    monthlyTheme,
    oneLineHooks: [hook1, hook2],
    currentLuckSummary,
    studyOrWorkAdvice,
    relationshipAdvice,
    healthOrConditionAdvice,
    moneyAdvice,
    actionTip,
    reportPreview,
    basis: { monthTenGod: monthTenGodJa, bestDays: bestTop, carefulDays: carefulTop, restDays: restTop },
  };
}

function careulOrEmpty(carefulTop: string[]): string {
  return carefulTop.length > 0 ? `注意しておきたい日は${carefulTop.map((d) => d.split("（")[0]).join("・")}。あらかじめ知っていれば怖いものではありません。` : "";
}

/** 한글 섞임 검사 (테스트용) */
export function summaryHasHangul(s: MonthlySummary): boolean {
  return containsHangul(JSON.stringify(s));
}
