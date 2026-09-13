/**
 * personal-summary.ts — 結果ページの個別化解説ジェネレーター（計算エンジンのみ・GPT不使用）
 *
 * 計算値は一切変更せず、エンジン出力（日干・格局・五行強弱・大運・神殺・用神）を
 * 「お客様ご自身の物語」として自然な日本語に組み立てる。
 *
 * 設計原則:
 *  - すべて可能性・傾向表現（「〜しやすい」「〜かもしれません」「〜を意識するとよいでしょう」）
 *  - 断定禁止（疾病・事故・死亡・結婚・妊娠・投資収益・合格などは書かない）
 *  - 未成年（18歳未満）は恋愛・異性表現を友情・表現力・人気に置き換える
 *  - 出力は日本語のみ（韓国語文字は構造的に含まれない）
 */
import type { SajuResult } from "@/engine/saju-engine";
import type { DayMasterStrength, YongSinResult } from "@/engine/yong-sin-calculator";
import { ELEMENT_JA, TEN_GOD_JA, containsHangul } from "./jp";

// ── 격국 일본어명 (한국어 키) ──
const GYEOKGUK_JA: Record<string, string> = {
  "정관격": "正官格（せいかんかく）", "편관격": "偏官格（へんかんかく）",
  "정재격": "正財格（せいざいかく）", "편재격": "偏財格（へんざいかく）",
  "식신격": "食神格（しょくしんかく）", "상관격": "傷官格（しょうかんかく）",
  "정인격": "正印格（せいいんかく）", "편인격": "偏印格（へんいんかく）",
  "건록격": "建祿格（けんろくかく）", "양인격": "羊刃格（ようじんかく）",
  "특수격": "特別格（とくべつかく）",
};

// ── 격국 4단 해설 【傾向】【強み】【注意】【行動】 ──
const GYEOKGUK_GUIDE: Record<string, { tendency: string; strength: string; caution: string; action: string }> = {
  "정관격": {
    tendency: "規律と名誉を重んじ、周囲から「しっかりしているね」と信頼されやすい傾向があります。",
    strength: "責任感と公正さ。組織や家族の中で「頼れる存在」になれる力が、あなたの軸になりやすいです。",
    caution: "まじめな分、悩みを一人で抱え込みすぎやすいかもしれません。",
    action: "役割を明確にして任される仕事・役割から手がけると、信頼が形になりやすいです。",
  },
  "편관격": {
    tendency: "試練を力に変える推進力と気迫を持つ傾向があります。",
    strength: "厳しい局面ほど力を発揮する決断力。ピンチのときこそ本領を発揮しやすいタイプかもしれません。",
    caution: "緊張が続くと、せっかくの熱量が周囲との衝突に変わることがあります。",
    action: "目標を一つに絞り、「休息の計画」もセットで組むと力が続きやすいです。",
  },
  "정재격": {
    tendency: "堅実に積み上げていく安定志向の傾向があります。",
    strength: "継続と計画性。コツコツが得意なあなたは、信頼できる成果を積み上げやすいでしょう。",
    caution: "変化を避けすぎて、せっかくの機会を遠ざけてしまうこともあるかもしれません。",
    action: "お金や予定の「見える化」（家計簿・リスト）から始めると、安定がさらに固まります。",
  },
  "편재격": {
    tendency: "動きの中で財と縁をつかんでいく社交性の傾向があります。",
    strength: "チャンスを敏感に感じ取る嗅覚。人とのつながりが運を運びやすいタイプのようです。",
    caution: "手を広げすぎて、管理が追いつかなくなる場面もあるかもしれません。",
    action: "優先順位をつけ、大事な縁・案件に集中すると流れに乗りやすいです。",
  },
  "식신격": {
    tendency: "好きなことから力を生み出す表現型の傾向があります。",
    strength: "楽しみを続けられる創造力。趣味や得意分野が、そのまま強みになりやすいです。",
    caution: "好きなことに深入りして、生活のリズムを崩しやすい一面もあります。",
    action: "趣味や作品を「続ける仕組み」（毎週の時間割・習慣）にすると伸びやすいです。",
  },
  "상관격": {
    tendency: "鋭い批判眼と独自の才能で、存在感を出しやすい傾向があります。",
    strength: "常識を問い直す発想と表現力。独創的なアイデアがあなたの武器です。",
    caution: "正論ほど言葉選びが大切。物言いが人とぶつかる場面もあるかもしれません。",
    action: "アイデアを発信する場所を一つ決めて、定期的にアウトプットしてみてください。",
  },
  "정인격": {
    tendency: "学びと庇護の流れに乗りやすい傾向があります。",
    strength: "吸収力と慈しみ。学んだことを人に伝えると、さらに運が回りやすいタイプといわれています。",
    caution: "受け身になりすぎて、決断が遅れることもあるかもしれません。",
    action: "学んだことを「誰かに教える形」でアウトプットすると理解も信頼も深まります。",
  },
  "편인격": {
    tendency: "独特の直感と、専門分野の深さを持つ傾向があります。",
    strength: "一般とは違う視点。それを武器にできるのは、あなただけの強みになりやすいです。",
    caution: "一人で考え込む時間が長くなり、孤独に偏りやすい面もあります。",
    action: "その分野のコミュニティに一つ参加すると、直感が現実の力に変わりやすいです。",
  },
  "건록격": {
    tendency: "自分の力で道を切り開いていく自立型の傾向があります。",
    strength: "困難を耐え抜く持続力。壁にぶつかっても折れない心が、あなたの強みになりやすいです。",
    caution: "なんでも一人で抱えやすく、協力を得にくい局面もあるかもしれません。",
    action: "「信頼できる仲間を一人増やす」を目標にすると、道がぐっと広がります。",
  },
  "양인격": {
    tendency: "意志と行動力が強い、突破型の傾向があります。",
    strength: "決断と実行の速さ。迷っている人の中で、まず動けるのがあなたです。",
    caution: "スピード重視が対立や取り返しのつかない判断につながることも。",
    action: "大きな決定の前に「一晩おく」習慣をつけると、強さが安定に変わります。",
  },
};

// ── 십성별 대운 행동 조언 ──
const TEN_GOD_ACTION_JA: Record<string, string> = {
  "비견": "自分の軸で動くと結果が出やすい時期です。仲間と役割を分けると、さらに力が出やすいでしょう。",
  "겁재": "行動力が高まる時期です。大きな出費や衝動的な決断だけは、一晩おいて確認すると安心かもしれません。",
  "식신": "興味のあることを楽しみながら学べる時期です。作品づくりや発信に向いていると読めます。",
  "상관": "表現力が際立つ時期です。独創的なアイデアを形にすると好転しやすいでしょう。言葉選びだけ丁寧に。",
  "편재": "動きの中でチャンスがつかみやすい時期です。情報収集は素早く、判断は一晩置くと安定しやすいでしょう。",
  "정재": "コツコツの積み重ねが実を結ぶ時期です。計画どおりに進めることが、いちばんの開運行動になりやすいでしょう。",
  "편관": "責任がのしかかりやすい時期です。優先順位を決めて、無理のない範囲で着実に進めると良いでしょう。",
  "정관": "信頼が育つ時期です。ルールと約束を丁寧に守ることが、評価に直結しやすいと読めます。",
  "편인": "直感が働く時期です。学び直しや独自の研究に向いているかもしれません。感覚をメモに残してみてください。",
  "정인": "支えられやすい時期です。学ぶこと・人に教わることが、そのまま運を開きやすいと読めます。",
};

// ── 신살별 강점·주의·행동 ──
const SINSAL_GUIDE_JA: Record<string, { strength: string; caution: string; cautionMinor: string; action: string }> = {
  "도화살": {
    strength: "人を惹きつける魅力と、愛される力を持つ星といわれています。",
    caution: "魅力が強い分、誤解やうわさ話がつきまといやすい面も。",
    cautionMinor: "人気と表現力として、クラスや仲間の中で好かれる力になります。",
    action: "第一印象（あいさつ・身だしなみ）を整えるだけで、この星は活きやすくなります。",
  },
  "역마살": {
    strength: "移動と変化を味方につける行動力の星で、新しい環境で伸びやすいです。",
    caution: "動きすぎて集中が散りやすい面も。",
    cautionMinor: "新しい環境や学びへの好奇心として、成長の原動力になります。",
    action: "旅行・転居・新しい学びなど「変化の予定」を前向きに計画に取り入れてみてください。",
  },
  "화개살": {
    strength: "学問・芸術・宗教に通じる深い才能の星で、没頭した分野で輝きやすいです。",
    caution: "一人の世界に入り込み、孤独に偏りやすい面も。",
    cautionMinor: "得意分野への没頭力として、創作や研究の才能になります。",
    action: "作品・研究を定期的に発表する場を作ると、孤独が才能に変わります。",
  },
  "양인살": {
    strength: "鋭い決断力と推進力を持つ星で、まず動ける強さはあなたの味方です。",
    caution: "勢いあまって、対立や突っ走りが起きやすい面も。",
    cautionMinor: "スポーツや競争の場面で力を発揮する、前向きな挑戦心になります。",
    action: "大きな決定の前に一晩おく。この習慣だけで、この星は強力な味方になります。",
  },
  "괴강살": {
    strength: "強い指導力とカリスマを持つ星で、中心になれる存在になりやすいです。",
    caution: "頑固さが対立を呼びやすい面も。",
    cautionMinor: "リーダー気質として、グループの中心になれる力になります。",
    action: "「まず聞く」を意識するだけで、指導力が信頼に変わります。",
  },
  "천을귀인": {
    strength: "どん底のときに必ず助けが現れるといわれる、最大の貴人運の星です。",
    caution: "助けを当てにしすぎて、自分の行動を後回しにしないこと。",
    cautionMinor: "困ったときに助けてくれる大人がいる、安心の星です。",
    action: "困ったら早めに相談。人に頼ることを覚えると、この星はさらに強く働きます。",
  },
  "천덕귀인": {
    strength: "天の徳に守られ、悪運を穏やかに流してくれる星とされています。",
    caution: "守られている安心感から、油断しやすい面も。",
    cautionMinor: "まわりに優しくされる機会が多い、穏やかな星です。",
    action: "受けた親切を言葉にして感謝すると、守りが続いていきます。",
  },
  "월덕귀인": {
    strength: "月の徳に守られ、災いを和らげる穏やかな貴人運の星とされています。",
    caution: "受け身でいると、せっかくの縁が遠のくことも。",
    cautionMinor: "友だちを思いやる優しさとして、信頼を集めます。",
    action: "仲間のサポート役に回ると、あなたの穏やかさが一番輝きます。",
  },
  "문창귀인": {
    strength: "学問・文章・試験に強い聡明さの星で、学びの場面で力を発揮しやすいです。",
    caution: "完璧を追い求めて、進むのが遅れることも。",
    cautionMinor: "勉強や作文、発表で力を発揮する学才の星です。",
    action: "学習・資格・執筆などの計画を細かく分けて、小さく完了を重ねてください。",
  },
  "금여록": {
    strength: "快適な環境と財に恵まれやすい星とされています。",
    caution: "快適さに流れて、甘えやすい面も。",
    cautionMinor: "恵まれた環境の中で、伸びやかに育つ星です。",
    action: "生活環境（部屋・持ち物・移動手段）を少しずつ整えると、運が安定していきます。",
  },
  "홍염살": {
    strength: "華やかな魅力と人気を呼ぶ星で、表現の場面で輝きやすいです。",
    caution: "魅力が人間関係のもつれにつながることも。",
    cautionMinor: "人気と表現力として、趣味や発表の場で輝きます。",
    action: "魅力を「仕事・趣味・発信」に活かすと、恋愛以外の面でも開きます。",
  },
};

// ── 격국 직업 라인 (한국어 → 일본어; saju-shared GYEOKGUK_DATA.career와 1:1) ──
const CAREER_LINE_JA: Record<string, string> = {
  "공직, 대기업, 법률": "公務員・大手企業・法律", "사업, 군경, 스포츠": "事業・スポーツ・警察・消防",
  "회계, 금융, 부동산": "会計・金融・不動産", "투자, 사업, 무역": "投資・事業・貿易",
  "예술, 요리, 교육": "芸術・料理・教育", "예술, IT, 혁신": "芸術・IT・イノベーション",
  "교육, 연구, 종교": "教育・研究・宗教", "IT, 예술, 철학": "IT・芸術・哲学",
  "자영업, 전문직": "独立開業・専門職", "군경, 스포츠, 수술의학": "警察・スポーツ・外科医療",
};

// ── 用神ガイド職業 (한국어 → 일본어; yong-sin-calculator GUIDES.careers와 1:1) ──
const YONG_CAREER_JA: Record<string, string> = {
  "교육": "教育", "출판": "出版", "목재": "木材", "식물": "植物", "환경": "環境",
  "의료(한의학)": "医療（中医学）", "섬유": "繊維", "미디어": "メディア", "예술": "芸術",
  "요리": "料理", "에너지": "エネルギー", "IT": "IT", "엔터테인먼트": "エンタメ", "뷰티": "美容",
  "부동산": "不動産", "건설": "建設", "농업": "農業", "식품": "食品", "금융": "金融",
  "공무원": "公務員", "관리직": "管理職", "법률": "法律", "의료(외과)": "医療（外科）",
  "기계": "機械", "자동차": "自動車", "귀금속": "貴金属", "IT하드웨어": "ITハードウェア",
  "유통": "流通", "운송": "運輸", "해운": "海運", "수산": "水産", "철학": "哲学",
  "연구": "研究", "IT소프트웨어": "ITソフトウェア", "여행": "旅行",
};

// ── 오행 기본 문장 ──
const ELEMENT_TRAIT_JA: Record<string, string> = {
  "목": "成長と向上心", "화": "情熱と表現力", "토": "安定と信頼", "금": "決断と秩序", "수": "知性と柔軟さ",
};

export interface PersonalSummary {
  /** 상단 후킹 2~3문장 (일간·격국·오행 강약·대운 근거) */
  hooks: string[];
  /** 핵심 성향 (자연스러운 일본어 단락) */
  coreNature: string;
  /** 남들이 잘 모르는 강점 */
  hiddenStrength: string;
  /** 반복되기 쉬운 고민 */
  recurringWorry: string;
  /** 직업·재물에서 활용할 점 */
  careerWealth: string;
  /** 인간관계에서 주의할 점 */
  relationshipNote: string;
  /** 지금 바로 실천할 행동 */
  actionNow: string;
  /** 격국 4단 해설 (격국 없으면 null) */
  gyeokGukGuide: { nameJa: string; tendency: string; strength: string; caution: string; action: string } | null;
  /** 현재 대운 하이라이트 */
  currentDaeyun: {
    ageRange: string; pillarHan: string; tenGodJa: string;
    meaning: string; advice: string;
  } | null;
  /** 오행: 개수 분포 + 강위 점수 분리 */
  element: {
    distribution: { kanji: string; kana: string; color: string; count: number; pct: number }[];
    strengths: { kanji: string; color: string; score: number; status: string }[];
    note: string;
  };
  /** 신살 가이드 (강점·주의·행동) */
  sinsalGuides: { nameJa: string; typeJa: "吉星" | "凶星"; strength: string; caution: string; action: string }[];
  /** 용어 4단 해설 【意味】【あなたへの現れ方】【活かし方】【注意点】 */
  termGuides: { title: string; meaning: string; appear: string; use: string; caution: string }[];
  reader: { name: string; ageGroup: string; isMinor: boolean; daeyunClause: string };
}

function ageGroupOf(age: number): string {
  if (age < 10) return "10歳未満";
  if (age < 20) return "10代";
  if (age < 30) return "20代";
  if (age < 40) return "30代";
  if (age < 50) return "40代";
  if (age < 60) return "50代";
  if (age < 70) return "60代";
  return "70代以上";
}

const ELEMENT_ORDER = ["목", "화", "토", "금", "수"] as const;
const STATUS_JA: Record<string, string> = { "왕": "旺", "상": "相", "휴": "休", "수": "囚", "사": "死" };

export function buildPersonalSummary(opts: {
  saju: SajuResult;
  yongSin: YongSinResult;
  strength: DayMasterStrength | null;
  userName: string;
  gender: "남" | "여";
}): PersonalSummary {
  const { saju, yongSin, strength, userName } = opts;
  const now = new Date();
  const sol = saju.solarDate ?? saju.lunarDate;
  let age = now.getFullYear() - sol.year;
  if (now.getMonth() + 1 < sol.month || (now.getMonth() + 1 === sol.month && now.getDate() < sol.day)) age--;
  const isMinor = age < 18;
  const ageGroup = ageGroupOf(age);
  const namePart = userName && !containsHangul(userName) ? `${userName}さん` : "あなた";

  const dm = saju.dayMaster;
  const dmE = ELEMENT_JA[dm.element];
  const gyeok = saju.gyeokGuk;
  const gyeokJa = gyeok ? (GYEOKGUK_JA[gyeok.name] ?? gyeok.han) : "";
  const cur = saju.majorLuck.find((d) => d.startAge <= age && age <= d.endAge);
  const curTg = cur ? TEN_GOD_JA[cur.tenGod.name] : null;
  const daeyunClause = cur && curTg ? `いまは${cur.startAge}〜${cur.endAge}歳の「${curTg.short}」の時期` : "";

  // ── 현재 대운 하이라이트 ──
  const currentDaeyun = cur && curTg
    ? {
        ageRange: `${cur.startAge}〜${cur.endAge}歳`,
        pillarHan: `${cur.pillar.stem.han}${cur.pillar.branch.han}`,
        tenGodJa: curTg.short,
        meaning: curTg.desc,
        advice: TEN_GOD_ACTION_JA[cur.tenGod.name] ?? "",
      }
    : null;

  // ── 오행 분포 + 강위 분리 ──
  const ec = saju.elementCount;
  const ecTotal = ELEMENT_ORDER.reduce((a, k) => a + ec[k], 0);
  const distribution = ELEMENT_ORDER.map((k) => ({
    kanji: ELEMENT_JA[k].kanji, kana: ELEMENT_JA[k].kana, color: ELEMENT_JA[k].color,
    count: ec[k], pct: ecTotal ? Math.round((ec[k] / ecTotal) * 100) : 0,
  }));
  const strengths = [...saju.elementStrength].sort((a, b) => b.totalScore - a.totalScore).map((e) => ({
    kanji: ELEMENT_JA[e.element].kanji, color: ELEMENT_JA[e.element].color,
    score: e.totalScore, status: STATUS_JA[e.status] ?? e.status,
  }));
  const strongestEl = strengths[0]?.kanji ?? "";
  const weakestEl = strengths[strengths.length - 1]?.kanji ?? "";
  const yongJa = ELEMENT_JA[yongSin.yongSin]?.kanji ?? "";
  const heeJa = yongSin.heeSin.map((e) => ELEMENT_JA[e]?.kanji ?? "").filter(Boolean).join("・");
  const elementNote =
    `「${strongestEl}」のスコアがもっとも高く、「${weakestEl}」がもっとも低い構成です。` +
    `ただし五行の強弱は月令・季節・通根（地支の支持）を反映した参考値で、` +
    `「少ない五行をそのまま補えばよい」とは限りません。` +
    `あなたの命式を整える軸は、用神「${yongJa}」・喜神「${heeJa}」です。この2つを生活（色・方角・趣味・仕事選び）の基準にすると整いやすいです。`;

  // ── 후킹 문장 (3개) ──
  const hooks: string[] = [];
  hooks.push(
    `${namePart}の日干は${dm.han}（${dmE?.kanji}）。「${dmE?.desc}」を持つ生まれで、その性質が表れやすい傾向があります。`
  );
  if (gyeokJa && gyeok) {
    hooks.push(
      `月支の本気からは「${gyeokJa}」と読めます。${GYEOKGUK_GUIDE[gyeok.name]?.tendency ?? ""}`
    );
  } else {
    hooks.push(
      `五行のバランスでは「${strongestEl}」の力が強く出る構成で、${ELEMENT_TRAIT_JA[dm.element] ?? ""}が得意分野になりやすいかもしれません。`
    );
  }
  if (daeyunClause) {
    const adviceFirst = TEN_GOD_ACTION_JA[cur!.tenGod.name]?.split("。")[0] ?? "";
    hooks.push(
      `${daeyunClause}。${adviceFirst}ので、この流れを意識すると、次の一歩が決めやすいでしょう。`
    );
  }

  // ── 6개 개인화 문단 ──
  const coreNature = `${namePart}（${ageGroup}）の中心にあるのは、${dm.han}（${dmE?.kanji}）の「${dmE?.desc}」です。` +
    (gyeok ? `月支の本気から見た型は「${gyeokJa}」と読めます。${GYEOKGUK_GUIDE[gyeok.name]?.tendency ?? ""}` : "") +
    `強弱判定は「${strength ? (["극강", "강"].includes(strength.grade) ? "身強（自分の力が強い型）" : ["약", "극약"].includes(strength.grade) ? "身弱（周囲の支えを活かす型）" : "中和（バランス型）") : (yongSin.yongSinPresence.status === "강함" ? "身強（自分の力が強い型）" : "身弱（周囲の支えを活かす型）")}」。どちらが良い悪いではなく、力の使い方の癖を示すものと考えるとよいでしょう。`;

  const hiddenStrengthParts: string[] = [];
  const luckyStars = saju.sinsal.filter((s) => s.type === "길신");
  if (gyeok) hiddenStrengthParts.push(GYEOKGUK_GUIDE[gyeok.name]?.strength ?? "");
  if (luckyStars.length > 0) {
    const luckyFirst = luckyStars[0];
    hiddenStrengthParts.push(
      `さらに${luckyStars.slice(0, 2).map((s) => `${s.han.replace(/\s/g, "")}（${s.type === "길신" ? "吉星" : "凶星"}）`).join("・")}を持つことも、あなたの可能性を広げています。${SINSAL_GUIDE_JA[luckyFirst.name]?.strength ?? ""}`
    );
  }
  if (hiddenStrengthParts.length === 0) hiddenStrengthParts.push(`五行の偏りそのものが個性です。「${strongestEl}」の力を活かす分野で、人とは違う強みになりやすいかもしれません。`);
  const hiddenStrength = hiddenStrengthParts.filter(Boolean).join("");

  const hardStars = saju.sinsal.filter((s) => s.type === "흉살");
  const recurringWorry =
    (gyeok ? GYEOKGUK_GUIDE[gyeok.name]?.caution ?? "" : "") +
    (hardStars.length > 0
      ? `また${hardStars.slice(0, 2).map((s) => `${s.han.replace(/\s/g, "")}`).join("・")}の影響で、${SINSAL_GUIDE_JA[hardStars[0].name]?.caution ?? "勢いあまってしまう"}場面が繰り返しやすいかもしれません。`
      : "") +
    `五行で「${weakestEl}」が弱めなので、疲れや迷いがその分野（${weakestEl === "水" ? "落ち着き・柔軟さ" : weakestEl === "金" ? "決断・整理" : weakestEl === "土" ? "安定・継続" : weakestEl === "火" ? "表現・行動力" : "成長・挑戦"}）に現れやすいかもしれません。心当たりはありませんか。`;

  const careerWealth =
    (gyeok ? `向いている分野の目安は「${CAREER_LINE_JA[gyeok.career] ?? gyeok.career.replace(/[가-힣]/g, "").replace(/[\s,]+/g, "・")}」と読めます。` : "") +
    (yongSin.guide.careers.length > 0
      ? `用神の流れでは「${yongSin.guide.careers.slice(0, 3).map((c) => YONG_CAREER_JA[c] ?? c.replace(/[가-힣]/g, "")).filter(Boolean).join("・")}」も相性が良いと読めます。`
      : "") +
    `大事なのは職種そのものより、「${ELEMENT_TRAIT_JA[dm.element] ?? ""}を発揮できる環境か」です。お金の運は、${curTg ? `いまの大運「${curTg.short}」の時期は${TEN_GOD_ACTION_JA[cur!.tenGod.name]?.split("。")[0] ?? "計画的な行動"}が功を奏しやすい流れです。` : "計画的な積み立て型の行動が功を奏しやすい流れです。"}`;

  const relationshipNote =
    (gyeok
      ? `人間関係では、${GYEOKGUK_GUIDE[gyeok.name]?.tendency.split("。", 1)[0] ?? ""}傾向がそのまま表れやすいと読めます。`
      : `人間関係でも、${dmE?.desc}の性質が自然と表れやすい傾向があります。`) +
    `関わり方のポイントは、「${yongJa}」のエネルギーを持つ人・場所とつながること。心が整いやすい相手と過ごすと、あなたらしさが活きやすいです。` +
    (hardStars.length > 0
      ? `${hardStars[0].han.replace(/\s/g, "")}の影響で${SINSAL_GUIDE_JA[hardStars[0].name]?.caution ?? "勢いあまってぶつかる"}場面があるかもしれません。そのときはひと呼吸おいてみてください。`
      : "正論・善意でも、まず相手の事情を聞くと、関係がぐっと安定しやすいです。");

  const actionNow = cur && curTg
    ? `いまの大運「${curTg.short}」で最初に取り入れたいこと：${TEN_GOD_ACTION_JA[cur.tenGod.name] ?? ""}`
    : `まずは用神「${yongJa}」を日常に一つ取り入れること（色・方角・趣味のどれか一つ）。それだけで流れが整いやすいといわれています。`;

  // ── 격국 4단 ──
  const gyeokGukGuide = gyeok
    ? {
        nameJa: gyeokJa,
        tendency: GYEOKGUK_GUIDE[gyeok.name]?.tendency ?? gyeok.description,
        strength: GYEOKGUK_GUIDE[gyeok.name]?.strength ?? "",
        caution: GYEOKGUK_GUIDE[gyeok.name]?.caution ?? "",
        action: GYEOKGUK_GUIDE[gyeok.name]?.action ?? "",
      }
    : null;

  // ── 신살 가이드 ──
  const sinsalGuides = saju.sinsal.map((s) => {
    const g = SINSAL_GUIDE_JA[s.name];
    const typeJa: "吉星" | "凶星" = s.type === "길신" ? "吉星" : "凶星";
    return {
      nameJa: s.han.replace(/\s/g, ""),
      typeJa,
      strength: g?.strength ?? "",
      caution: isMinor && g?.cautionMinor ? g.cautionMinor : (g?.caution ?? ""),
      action: g?.action ?? "",
    };
  }).filter((g) => g.strength);

  // ── 용어 4단 해설 ──
  const termGuides: PersonalSummary["termGuides"] = [
    {
      title: `日干 ${dm.han}（${dmE?.kanji}）`,
      meaning: `生まれた日の天干で、あなた自身の本質を表す最も大切な文字です。`,
      appear: `${ELEMENT_TRAIT_JA[dm.element] ?? ""}が、性格・判断・好きなものの選び方に自然と表れやすい傾向があります。`,
      use: `得意が発揮できる場面を自分で選ぶこと。${dmE?.desc}を活かす仕事・趣味に近づくほど力みなく動けます。`,
      caution: `日干だけで性格は決まりません。月支（環境）や大運（時期）の影響も受けるため、あくまで「傾向の入り口」として読んでみてください。`,
    },
  ];
  if (gyeokGukGuide) {
    termGuides.push({
      title: `格局 ${gyeokGukGuide.nameJa}`,
      meaning: `月支に隠れた本気の干と日干の関係から決まる「人生の型」です。`,
      appear: gyeokGukGuide.tendency,
      use: gyeokGukGuide.strength,
      caution: `格局だけで性格や運命を断定することはできません。大運や用神と併せて読むと、より立体的にあなたを理解できます。`,
    });
  }
  if (currentDaeyun) {
    termGuides.push({
      title: `大運（だいうん）${currentDaeyun.ageRange} ${currentDaeyun.pillarHan}`,
      meaning: `10年ごとに移り変わる人生の背景テーマです。`,
      appear: `${currentDaeyun.tenGodJa}の時期は、${currentDaeyun.meaning.split("。")[0]}という流れが背景にあると読めます。無理なく流れに乗ると、物事が進みやすいかもしれません。`,
      use: currentDaeyun.advice,
      caution: `大運は絶対的な予定表ではありません。「〜しやすい時期」という傾向の目安として、行動のタイミングを考えるヒントにしてください。`,
    });
  }
  termGuides.push({
    title: `五行（ごぎょう）のバランス`,
    meaning: `木・火・土・金・水の5つのエネルギーの配分です。`,
    appear: `あなたは「${strongestEl}」が強く「${weakestEl}」が弱い型です。強い分野は得意として、弱い分野は「意識すれば伸びしろ」として表れやすい傾向があります。`,
    use: elementNote,
    caution: `分布（個数）と強弱（月令・通根を反映したスコア）は別物です。「不足しているから補えば良い」とは限らず、用神・喜神を軸に判断することが大切です。`,
  });
  termGuides.push({
    title: `用神（ようしん）「${yongJa}」`,
    meaning: `命式のバランスを最も整えてくれるエネルギーです。`,
    appear: `あなたの場合は「${yongJa}」を軸にすると、迷いが減りやすい傾向があります。`,
    use: elementNote,
    caution: `用神の選定にはいくつかの方法があります。この判定は計算エンジンによる一つの目安であり、あなたの可能性を狭めるものではありません。`,
  });

  return {
    hooks,
    coreNature,
    hiddenStrength,
    recurringWorry,
    careerWealth,
    relationshipNote,
    actionNow,
    gyeokGukGuide,
    currentDaeyun,
    element: { distribution, strengths, note: elementNote },
    sinsalGuides,
    termGuides,
    reader: { name: userName && !containsHangul(userName) ? userName : "", ageGroup, isMinor, daeyunClause },
  };
}
