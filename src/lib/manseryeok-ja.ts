/**
 * manseryeok-ja.ts — 「万歳力 計算詳細」の日本語テキスト生成器
 *
 * 構成（原データと自然語解説を完全分離）:
 *   ■ 命式データ — 計算エンジンの生データ（四柱・空亡・五行・格局・蔵干・関係・大運・神殺）
 *   ■ 読み方     — 占い師が客に話すような対話調の解説。各用語に
 *                  「意味／判定根拠／注意（限界）」を必ず添える
 *   ■ 注意事項   — 断定を避ける注意書き
 *   ■ 紫微斗数   — 出生時刻があれば併記
 *
 * 計算値は一切変更せず、表示と解説のみ。표기は全て日本語（한글 0件）。
 * splitDetailForDisplay() で結果画面のカード描画用に構造分割できる。
 */
import type { SajuResult } from "@/engine/saju-engine";
import { findSolarTermJDN, toJDN, fromJDN, BRANCHES, STEMS } from "@/engine/saju-engine";
import type { ZiweiResult } from "@/engine/ziwei-engine";
import { containsHangul, STEM_JA, BRANCH_JA, ELEMENT_JA, TEN_GOD_JA, TWELVE_STAGE_JA, SINSAL_JA } from "./jp";

const SEP = "────────────────────────────────────────";
const BIG = "════════════════════════════════════════";

/** 지지 kor → 일본어 표기（예: 사→巳（み）） */
function branchJa(b: { kor: string; han: string }): string {
  const ja = BRANCH_JA[b.kor];
  return ja ? `${ja.kanji}（${ja.zodiac.split("（")[0]}）` : b.han;
}

function pillarJa(p: { stem: { kor: string; han: string }; branch: { kor: string; han: string } }): string {
  const st = STEM_JA[p.stem.kor];
  const stText = st ? `${st.kanji}（${st.eto.split("（")[0]}）` : p.stem.han;
  const br = BRANCH_JA[p.branch.kor];
  const brText = br ? `${br.kanji}（${br.zodiac.split("（")[0]}）` : p.branch.han;
  return `${stText}${brText}`;
}

const ELEMENT_ORDER = ["목", "화", "토", "금", "수"] as const;
const ELEMENT_KANJI: Record<string, string> = { "목": "木", "화": "火", "토": "土", "금": "金", "수": "水" };
const STRENGTH_JA: Record<string, string> = {
  "왕": "非常に強い", "강": "強い", "중": "普通", "약": "弱い", "무": "なし",
};
const RELATION_JA: Record<string, string> = {
  "합": "◎", "충": "╳", "파": "◇", "형": "△", "해": "▽", "모순": "◇",
};

/** 격국 — 한국어명 → 일본어 표기 */
const GYEOKGUK_JA: Record<string, string> = {
  "정관격": "正官格（せいかんかく）",
  "편관격": "偏官格（へんかんかく）",
  "정재격": "正財格（せいざいかく）",
  "편재격": "偏財格（へんざいかく）",
  "식신격": "食神格（しょくしんかく）",
  "상관격": "傷官格（しょうかんかく）",
  "정인격": "正印格（せいいんかく）",
  "편인격": "偏印格（へんいんかく）",
  "건록격": "建祿格（けんろくかく）",
  "양인격": "羊刃格（ようじんかく）",
};

/** 격국 — 대화형 해설 (고객이 읽는 문장) */
const GYEOKGUK_DESC_JA: Record<string, string> = {
  "정관격": "ルールや責任をきちんと守り、周囲からの信頼を積み上げていくタイプ。組織や公的な場で力を発揮します。",
  "편관격": "試練にぶつかるほど強くなる、闘志と行動力の持ち主。苦しい場面を自分の糧に変えられます。",
  "정재격": "コツコツと積み上げる堅実さそのものが財になるタイプ。誠実さが最大の財産です。",
  "편재격": "動きの激しい世界で財をつかむ、機敏な財運のタイプ。事業や交渉ごとで腕を振るいます。",
  "식신격": "才能を楽しみながら表現する、豊かな創造のタイプ。人の心を満たす仕事に縁があります。",
  "상관격": "鋭い感性と表現力で物事を深く切り込み、常識にとらわれない新しい道を切り開くタイプです。",
  "정인격": "学問と庇護に恵まれ、周囲に支えられて伸びていくタイプ。教える・学ぶ分野に縁があります。",
  "편인격": "独自の直感と特殊な才能で道を開くタイプ。だれにも似ていない自分の世界を深めます。",
  "건록격": "自立心が強く、自分の力で運を切り開いていくタイプです。",
  "양인격": "意志と行動力がとても強く、勝負どころで真価を発揮するタイプです。",
};

/** 일간 — 한국어 스템 키 → 일본어 이름·성질 설명 */
const DAYMASTER_JA: Record<string, { ja: string; desc: string }> = {
  "갑": { ja: "甲木（こうぼく）", desc: "大きな木の性質。まっすぐ伸びる向上心があり、誠実でリーダーシップを発揮します。" },
  "을": { ja: "乙木（おつぼく）", desc: "草花の性質。しなやかで適応力が高く、繊細な感性で人を和ませます。" },
  "병": { ja: "丙火（へいか）", desc: "太陽のような火の性質。明るくて情熱的、周囲を自然に照らす存在です。" },
  "정": { ja: "丁火（ていか）", desc: "灯りの火の性質。内に秘めた情熱と細やかな思いやりで、人の心を温めます。" },
  "무": { ja: "戊土（ぼど）", desc: "大地の土の性質。包容力と安定感があり、人を守り支える信頼の軸になります。" },
  "기": { ja: "己土（きど）", desc: "田畑の土の性質。粘り強く物事を育て、実務を丁寧にこなす力があります。" },
  "경": { ja: "庚金（こうきん）", desc: "刀剣の金の性質。決断力と正義感が強く、一度決めたら曲げない強さがあります。" },
  "신": { ja: "辛金（しんきん）", desc: "宝石の金の性質。洗練された感性と鋭い直感、誇り高い精神の持ち主です。" },
  "임": { ja: "壬水（じんすい）", desc: "大河の水の性質。知性と行動力にあふれ、広い視野で自由に流れます。" },
  "계": { ja: "癸水（けいすい）", desc: "雨露の水の性質。繊細な感受性と直感力、静かな知性を持ちます。" },
};

/** 지장간 구분 — 본기/중기/여기 → 일본어 */
const HIDDEN_TYPE_JA: Record<string, string> = {
  "본기": "本気（ほんき）", "중기": "中気（ちゅうき）", "여기": "余気（よき）",
};

/** 관계 종류 — 일본어 이름·대화형 해설 */
const REL_MEANING_JA: Record<string, { name: string; desc: string }> = {
  "합_stem": { name: "干合（かんごう）", desc: "二つの天干が手を取り合う関係です。協調や縁が生まれ、エネルギーの質が変わります。" },
  "충_stem": { name: "天干の沖（そく）", desc: "二つの天干が正面から向き合う関係です。動きや変化のきっかけになります。" },
  "합_branch": { name: "支合（しごう）", desc: "地支どうしが結びつく関係です。人や環境との縁が強まります。" },
  "충_branch": { name: "沖（そく）", desc: "地支どうしがぶつかり合う関係です。環境の変化や行動のきっかけになります。" },
  "형": { name: "刑（けい）", desc: "少し摩擦のある関係です。こだわりや慢心に注意を促してくれます。" },
  "파": { name: "破（は）", desc: "バランスが崩れて変化が生じる関係です。計画の見直しを促してくれます。" },
  "해": { name: "害（がい）", desc: "すれ違いが起きやすい関係です。伝え方にひと工夫すると運気が流れます。" },
};

/** 위치 표기（년지/월지/일지/시지 → 年支/月支/日支/時支） */
const POSITION_JA: Record<string, string> = {
  "년지": "年支", "월지": "月支", "일지": "日支", "시지": "時支",
  "년간": "年干", "월간": "月干", "일간": "日干", "시간": "時干",
};
function positionJa(p: string): string {
  return POSITION_JA[p] ?? (containsHangul(p) ? "" : p);
}

/** 나온(納音) — 일본어 납음명 (한자 그대로 통용) */
function nayinJa(n: { label?: string; labelHanja?: string } | undefined): string {
  if (!n) return "—";
  if (n.labelHanja && !containsHangul(n.labelHanja)) return n.labelHanja;
  return n.labelHanja || n.label || "—";
}

/** 절기 이름 (황경 → 일본어) */
const TERM_NAME_JA: Record<number, string> = {
  285: "小寒", 315: "立春", 345: "啓蟄", 15: "清明", 45: "立夏", 75: "芒種",
  105: "小暑", 135: "立秋", 165: "白露", 195: "寒露", 225: "立冬", 255: "大雪",
};
const TERM_LONGS = [285, 315, 345, 15, 45, 75, 105, 135, 165, 195, 225, 255];

/** 기운(起運) 기준 절기 — 계산값은 calcMajorLuck(3일=1세)과 동일 규칙 */
function qiyunInfo(r: SajuResult): { termJa: string; age: number } {
  const sol = r.solarDate ?? { year: r.lunarDate.year, month: r.lunarDate.month, day: r.lunarDate.day };
  const birthJDN = toJDN(sol.year, sol.month, sol.day, 12);
  let prevJDN = -Infinity, nextJDN = Infinity;
  let bestPrevLng = 315, bestNextLng = 315;
  for (let yr = sol.year - 1; yr <= sol.year + 1; yr++) {
    for (const lng of TERM_LONGS) {
      const t = findSolarTermJDN(yr, lng);
      if (t <= birthJDN && t > prevJDN) { prevJDN = t; bestPrevLng = lng; }
      if (t > birthJDN && t < nextJDN) { nextJDN = t; bestNextLng = lng; }
    }
  }
  const first = r.majorLuck[0];
  const forward = first ? ((first.pillar.stemIndex - r.monthPillar.stemIndex + 10) % 10) === 1 : true;
  const targetJDN = forward ? nextJDN : prevJDN;
  const targetLng = forward ? bestNextLng : bestPrevLng;
  const d = fromJDN(targetJDN);
  const daysDiff = forward ? nextJDN - birthJDN : birthJDN - prevJDN;
  const age = Math.max(0, Math.round(daysDiff / 3));
  return { termJa: `${TERM_NAME_JA[targetLng] ?? ""}（${d.year}年${d.month}月${d.day}日）`, age };
}

/** 紫微斗数 섹션 — 일본어 텍스트 */
export function formatZiweiJa(z: ZiweiResult, gender: "남" | "여"): string {
  const L: string[] = [];
  L.push(`【紫微斗数（しびとすう）】`);
  if (!z.available) {
    L.push(`　${z.unavailableReason ?? "出生時刻が不明のため計算できません"}`);
    L.push(`　※四柱推命だけで鑑定を提供します。紫微斗数セクションは省略されます。`);
    return L.join("\n");
  }
  const leap = z.lunar.isLeapMonth ? "（閏月）" : "";
  L.push(`　陰暦生年月日：${z.lunar.year}年${z.lunar.month}月${z.lunar.day}日${leap}　時支：${branchJa(BRANCHES[z.hourBranchIdx])}`);
  L.push(`　命宮（めいきゅう＝あなた自身を表す宮）の干支：${z.lifePalaceGanzhi}`);
  const lifeBr = z.palaces.find((p) => p.isLifePalace);
  if (lifeBr) L.push(`　命宮の位置：${lifeBr.branchHan}（${BRANCH_JA[lifeBr.branchKor]?.zodiac.split("（")[0] ?? ""}）宮`);
  const bodyBr = z.palaces.find((p) => p.isBodyPalace);
  if (bodyBr) L.push(`　身宮（しんきゅう＝後年のあなたを表す宮）：${bodyBr.branchHan}`);
  L.push(`　五行局：${z.fiveElementJu.name}（${z.fiveElementJu.kana}）→ 大運は${z.fiveElementJu.number}歳から10年ごと`);
  L.push(`　紫微星：${BRANCHES[z.zhiWeiIdx].han}（${BRANCH_JA[BRANCHES[z.zhiWeiIdx].kor]?.zodiac.split("（")[0] ?? ""}）に安星`);
  const yy = z.yinYangOfYearStem === "양" ? "陽" : "陰";
  const dirPerson = (yy === "陽") === (gender === "남") ? (gender === "남" ? "陽男" : "陰女") : (gender === "남" ? "陰男" : "陽女");
  L.push(`　大運の方向：${yy}干の年・${gender === "남" ? "男性" : "女性"}（${dirPerson}）→ ${z.forward ? "順行" : "逆行"}`);
  const huaOrder: Record<string, number> = { "祿": 0, "權": 1, "科": 2, "忌": 3 };
  const huaStars = z.palaces.flatMap((p) => p.stars).filter((s) => s.siHua)
    .sort((a, b) => huaOrder[a.siHua!] - huaOrder[b.siHua!]);
  if (huaStars.length > 0) {
    L.push(`　生年四化：${huaStars.map((s) => `${s.han}＝化${s.siHua}`).join("　")}`);
  }
  L.push(`　主星の配置（12宮）：`);
  for (let b = 0; b < 12; b++) {
    const stars = z.palaces.filter((p) => p.branchIdx === b).flatMap((p) => p.stars);
    const tags: string[] = [];
    if (b === z.lifePalaceIdx) tags.push("命宮");
    if (b === z.bodyPalaceIdx) tags.push("身宮");
    const starTxt = stars.length > 0 ? stars.map((s) => `${s.han}${s.siHua ?? ""}`).join("・") : "（主星なし）";
    L.push(`　　${BRANCHES[b].han}${tags.length ? `〔${tags.join("・")}〕` : ""}：${starTxt}`);
  }
  L.push(`　大運（10年ごと・上位6つ）：`);
  for (const d of z.majorLuck.slice(0, 6)) {
    L.push(`　　${d.startAge}〜${d.endAge}歳　${d.palaceName}（${d.branchHan}）：${d.stars.length ? d.stars.join("・") : "—"}`);
  }
  L.push(`　※紫微斗数は出生時刻が必須です。四柱推命と併せて、補助的にご覧ください。`);
  return L.join("\n");
}

export function formatSajuJa(
  r: SajuResult,
  opts?: { gender?: "남" | "여"; ziwei?: ZiweiResult },
): string {
  const L: string[] = [];

  // ── 날짜 ── 고객 입력 양력 기준 + 음력 병기
  const sol = r.solarDate ?? null;
  const lun = r.lunarDate;
  const dateLine = sol
    ? `${sol.year}年${sol.month}月${sol.day}日生まれ（旧暦：${lun.year}年${lun.month}月${lun.day}日${lun.isLeapMonth ? "・閏月" : ""}）`
    : `${lun.year}年${lun.month}月${lun.day}日（旧暦${lun.isLeapMonth ? "・閏月" : ""}）`;

  // ════════ 1. 命式データ ════════
  L.push(`${BIG}`);
  L.push(`■ 命式データ（めいきデータ）— 計算結果`);
  L.push(`${BIG}`);
  L.push(`生年月日：${dateLine}`);
  L.push("");

  const rows: { label: string; pillar: string; tenGod: string; stage: string; nayin: string }[] = [];
  rows.push({
    label: "年柱",
    pillar: pillarJa(r.yearPillar),
    tenGod: TEN_GOD_JA[r.tenGods.yearStem.name]?.short ?? r.tenGods.yearStem.name,
    stage: TWELVE_STAGE_JA[r.twelveStages.year.stage] ?? r.twelveStages.year.stage,
    nayin: nayinJa(r.nayin.year),
  });
  rows.push({
    label: "月柱",
    pillar: pillarJa(r.monthPillar),
    tenGod: TEN_GOD_JA[r.tenGods.monthStem.name]?.short ?? r.tenGods.monthStem.name,
    stage: TWELVE_STAGE_JA[r.twelveStages.month.stage] ?? r.twelveStages.month.stage,
    nayin: nayinJa(r.nayin.month),
  });
  rows.push({
    label: "日柱",
    pillar: pillarJa(r.dayPillar),
    tenGod: "日主（あなた自身）",
    stage: TWELVE_STAGE_JA[r.twelveStages.day.stage] ?? r.twelveStages.day.stage,
    nayin: nayinJa(r.nayin.day),
  });
  if (r.hourPillar && r.twelveStages.hour && r.nayin.hour) {
    rows.push({
      label: "時柱",
      pillar: pillarJa(r.hourPillar),
      tenGod: r.tenGods.hourStem ? (TEN_GOD_JA[r.tenGods.hourStem.name]?.short ?? r.tenGods.hourStem.name) : "—",
      stage: TWELVE_STAGE_JA[r.twelveStages.hour.stage] ?? r.twelveStages.hour.stage,
      nayin: nayinJa(r.nayin.hour),
    });
  } else {
    rows.push({ label: "時柱", pillar: "（時間不明）", tenGod: "—", stage: "—", nayin: "—" });
  }
  for (const row of rows) {
    L.push(`${row.label}：${row.pillar}`);
    L.push(`　　　十星：${row.tenGod}／十二運星：${row.stage}／納音：${row.nayin}`);
  }
  L.push("");

  if (r.voidBranches.length > 0) {
    L.push(`空亡（うんそう）：${r.voidBranches.map((b) => branchJa({ kor: b, han: b })).join("・")}`);
    L.push("");
  }

  const ec = r.elementCount;
  const total = ec.목 + ec.화 + ec.토 + ec.금 + ec.수;
  L.push(`【五行の分布】（合計${total}個）`);
  for (const k of ELEMENT_ORDER) {
    const pct = total ? Math.round((ec[k] / total) * 100) : 0;
    const bar = "█".repeat(ec[k]) + "░".repeat(Math.max(0, 8 - ec[k]));
    L.push(`　${ELEMENT_KANJI[k]}：${bar} ${ec[k]}個（${pct}%）`);
  }
  L.push("");

  L.push("【五行の強弱】");
  for (const es of r.elementStrength) {
    const bar = "█".repeat(Math.min(10, Math.max(1, Math.round(es.totalScore / 5))));
    L.push(`　${ELEMENT_KANJI[es.element] ?? es.element}：${bar} ${STRENGTH_JA[es.status] ?? es.status}（スコア${es.totalScore}）`);
  }
  L.push("");

  const gyeokJa = r.gyeokGuk
    ? (GYEOKGUK_JA[r.gyeokGuk.name]
      ?? (r.gyeokGuk.han && !containsHangul(r.gyeokGuk.han) ? r.gyeokGuk.han : ""))
    : "";
  if (gyeokJa) {
    L.push(`【格局】${gyeokJa}`);
    L.push("");
  }

  L.push("【蔵干の十星】");
  const hsLabels = ["年支", "月支", "日支", "時支"];
  const hsData = [r.hiddenStems.year, r.hiddenStems.month, r.hiddenStems.day, r.hiddenStems.hour];
  hsData.forEach((hs, i) => {
    if (!hs) return;
    const items = hs
      .map((h) => {
        const st = STEM_JA[h.stem.kor];
        const tg = TEN_GOD_JA[h.tenGod.name]?.short ?? h.tenGod.name;
        const type = HIDDEN_TYPE_JA[h.type] ?? "";
        return `${st?.kanji ?? h.stem.han}（${tg}・${type}）`;
      })
      .join("・");
    L.push(`　${hsLabels[i]}：${items}`);
  });
  L.push("");

  if (r.stemRelations.length > 0) {
    L.push("【天干の関係】");
    for (const rel of r.stemRelations) {
      const pos = rel.positions.map(positionJa).filter(Boolean).join("・");
      L.push(`　${RELATION_JA[rel.category] ?? "・"} ${rel.description.replace(/[가-힣]/g, "").trim()}${pos ? `（${pos}）` : ""}`);
    }
    L.push("");
  }
  if (r.branchRelations && r.branchRelations.length > 0) {
    L.push("【地支の関係】");
    for (const rel of r.branchRelations) {
      const pos = rel.positions.map(positionJa).filter(Boolean).join("・");
      L.push(`　${RELATION_JA[rel.category] ?? "・"} ${rel.description.replace(/[가-힣]/g, "").trim()}${pos ? `（${pos}）` : ""}`);
    }
    L.push("");
  }

  L.push("【大運（10年ごとの運気）】");
  for (const d of r.majorLuck) {
    const tg = TEN_GOD_JA[d.tenGod.name]?.short ?? d.tenGod.name;
    const stage = TWELVE_STAGE_JA[d.twelveStage.stage] ?? d.twelveStage.stage;
    L.push(`　${String(d.order).padStart(2)}　${d.startAge}〜${d.endAge}歳　${pillarJa(d.pillar)}　${tg}　${stage}`);
  }
  L.push("");

  if (r.sinsal.length > 0) {
    L.push("【神殺（しんさつ）】");
    for (const s of r.sinsal) {
      const ja = SINSAL_JA[s.name];
      const name = s.han && !containsHangul(s.han) ? s.han : (ja?.ja.split("（")[0] ?? s.name);
      const tag = ja?.typeJa === "凶星" ? "▲" : "★";
      const pos = s.foundIn.map(positionJa).filter(Boolean).join("・");
      L.push(`　${tag} ${name}${pos ? ` — ${pos}` : ""}`);
    }
    L.push("");
  }

  // ════════ 2. 読み方 — 対話調のやさしい解説 ════════
  L.push(`${BIG}`);
  L.push(`■ 読み方（よみかた）— この命式をやさしく解説します`);
  L.push(`${BIG}`);

  // (1) 日干
  const dm = DAYMASTER_JA[r.dayMaster.kor];
  if (dm) {
    L.push(`【日干（にっかん）＝あなた自身のタイプ】`);
    L.push(`　まずご覧いただきたいのは、日柱の上の文字「${r.dayMaster.han}」。これがあなた自身を表します。`);
    L.push(`　あなたは${dm.ja}タイプ。${dm.desc}`);
    L.push(`　意味：日干とは「生まれた日の天干」のこと。性格の中心にある、生まれ持った本質を示します。`);
    L.push(`　判定根拠：日柱の干がそのままあなたのタイプになります（計算の前提となる値です）。`);
    L.push(`　注意：性格は周囲の柱との組み合わせで全体が決まります。日干だけで決めつけないでください。`);
    L.push("");
  }

  // (2) 四柱의 역할
  L.push(`【四柱（しじゅう）＝4本の柱の意味】`);
  L.push(`　年柱はルーツとスタートライン、月柱は親や仕事・社会とのつながり、日柱はあなた自身とパートナー、時柱は子どもや晩年を担当します。`);
  L.push(`　意味：各柱の上に書いた「十星」（印綬・傷官・正財など）は、その柱があなたにとってどんな役割を持つかのラベルです。`);
  L.push(`　判定根拠：各柱の天干を日干と比べた五行・陰陽の関係から、10種類の十星に機械的に分類しています。`);
  L.push(`　注意：十星に良い・悪いはありません。「傾向」を表すラベルとして読んでください。`);
  L.push("");

  // (3) 五行
  L.push(`【五行の分布＝エネルギーの数のバランス】`);
  const ecParts = ELEMENT_ORDER.map((k) => `${ELEMENT_KANJI[k]}${ec[k]}個（${total ? Math.round((ec[k] / total) * 100) : 0}%）`).join("・");
  L.push(`　あなたの命式には ${ecParts} のエネルギーが入っています。`);
  L.push(`　数が多いものは自然に使える力、少ないものは「意識して取り入れると運気が整いやすい」力です。`);
  L.push(`　意味：木＝成長と創造、火＝情熱と表現、土＝安定と信頼、金＝決断と秩序、水＝知性と柔軟さ。`);
  L.push(`　判定根拠：命式を構成する${total}文字（天干と地支）の五行を数え、季節（月令）の重みを加えた「五行の強弱」スコアも併記しています。`);
  L.push(`　注意：個数が少ない＝運が悪い、ではありません。強弱・用神は季節・通根（支に根を持つか）・合沖と合わせて総合判定します。`);
  L.push("");

  // (4) 格局 — 판정 근거를 실제 데이터에서 생성
  if (r.gyeokGuk && gyeokJa) {
    const bonGi = r.hiddenStems.month?.[0];
    const bonGiStemJa = bonGi ? (STEM_JA[bonGi.stem.kor]?.kanji ?? bonGi.stem.han) : "";
    const bonGiGodJa = bonGi ? (TEN_GOD_JA[bonGi.tenGod.name]?.short ?? bonGi.tenGod.name) : "";
    L.push(`【格局（かくきょく）＝この命式の骨格】`);
    L.push(`　あなたの命式は ${gyeokJa} です。`);
    const gd = GYEOKGUK_DESC_JA[r.gyeokGuk.name];
    if (gd) L.push(`　${gd}`);
    L.push(`　判定根拠：月支「${r.monthPillar.branch.han}」の中心にある本気「${bonGiStemJa}」が、日干「${r.dayMaster.han}」から見て「${bonGiGodJa}」にあたるため、${gyeokJa.split("（")[0]}と判定しました。`);
    L.push(`　意味：格局は命式全体の「土台となる性格構造」です。あなたの才能が最も自然に出る方向を教えてくれます。`);
    L.push(`　注意：格局だけで性格や運命を断定するものではありません。十星・用神・大運と合わせて読みます。`);
    L.push("");
  }

  // (5) 空亡
  if (r.voidBranches.length > 0) {
    L.push(`【空亡（くうぼう）＝同居しない2つの地支】`);
    L.push(`　あなたの命式では「${r.voidBranches.map((b) => branchJa({ kor: b, han: b })).join("・")}」が空亡にあたります。`);
    L.push(`　意味：60干支の仕組み上、この命式と重ならない地支のことで、「ややつかみにくい・不安定になりやすい」領域とされます。`);
    L.push(`　判定根拠：日柱の干支が属する「旬（じゅん）」から機械的に計算される2支です。`);
    L.push(`　注意：怖いものではなく、空亡だけで吉凶は決まりません。補助情報として見てください。`);
    L.push("");
  }

  // (6) 蔵干
  L.push(`【蔵干（ぞうかん）＝地支に隠れた天干】`);
  L.push(`　各地支の中には、実は天干が隠れています。本気はその支の主役、中気は次に強い存在、余気は控えめな存在です。`);
  L.push(`　判定根拠：地支ごとに伝統的に定められた内蔵天干（本気・中気・余気の順）をそのまま表示しています。`);
  L.push(`　意味：蔵干は「潜在力」です。表に出る天干ほど強くありませんが、運気の背景として効いてきます。`);
  L.push(`　注意：先の格局判定では月支の本気を使用しました。蔵干だけで判断することはありません。`);
  L.push("");

  // (7) 関係
  const hasRel = r.stemRelations.length > 0 || (r.branchRelations && r.branchRelations.length > 0);
  if (hasRel) {
    L.push(`【天干・地支の関係＝干支どうしのつながり】`);
    for (const rel of r.stemRelations) {
      const m = REL_MEANING_JA[`${rel.category}_stem`];
      const pos = rel.positions.map(positionJa).filter(Boolean).join("・");
      const label = rel.description.replace(/[가-힣]/g, "").trim();
      if (m) L.push(`　${label}${pos ? `（${pos}）` : ""} → ${m.desc}`);
    }
    for (const rel of (r.branchRelations ?? [])) {
      const m = REL_MEANING_JA[rel.category === "합" ? "합_branch" : rel.category];
      const pos = rel.positions.map(positionJa).filter(Boolean).join("・");
      const label = rel.description.replace(/[가-힣]/g, "").trim();
      if (m) L.push(`　${label}${pos ? `（${pos}）` : ""} → ${m.desc}`);
    }
    L.push(`　意味：合は「結びつき・縁」、沖は「変化・動き」、害や破は「すれ違い・調整」と読みます。`);
    L.push(`　判定根拠：干支の伝統的な組み合わせ表に基づく機械判定です（甲庚沖・丙辛合・丑午害 など）。`);
    L.push(`　注意：関係があるだけで吉凶を断定するものではありません。命式全体の流れの中で読みます。`);
    L.push("");
  }

  // (8) 大運
  const first = r.majorLuck[0];
  if (first) {
    const forward = ((first.pillar.stemIndex - r.monthPillar.stemIndex + 10) % 10) === 1;
    const qi = qiyunInfo(r);
    L.push(`【大運（だいうん）＝10年ごとの人生の季節】`);
    L.push(`　大運は、10年ごとに干支が移り変わる「人生の季節」です。各行は「年齢／干支／十星／十二運星」を示します。`);
    if (opts?.gender) {
      const isYangStem = STEMS[r.yearPillar.stemIndex].yinYang === "양";
      const isMale = opts.gender === "남";
      const dirPerson = isYangStem === isMale ? (isMale ? "陽男（ようなん）" : "陰女（いんじょ）") : (isMale ? "陰男（いんなん）" : "陽女（ようじょ）");
      L.push(`　あなたは${dirPerson}なので、大運は月柱から${forward ? "順方向（順行）" : "逆方向（逆行）"}へ進みます。`);
    } else {
      L.push(`　この命式の大運は${forward ? "順行（じゅんこう）" : "逆行（ぎゃっこう）"}です。`);
    }
    L.push(`　判定根拠：生年干の陰陽と性別で進む方向が決まります（陽男・陰女は順行、陰男・陽女は逆行）。`);
    L.push(`　起運について：運が動きはじめる年齢は、${qi.termJa} の節気を基準に、誕生からの日数を3日＝1歳として${qi.age}歳と計算しました。`);
    L.push(`　意味：各行の十星は「この10年間に得意なことが出やすい方向」、十二運星は「運の盛り・静けさのリズム」を示します。`);
    L.push(`　注意：表示の年齢は暦上の計算値です。満年齢とは数え方が異なる場合があります。`);
    L.push("");
  }

  // (9) 神殺
  if (r.sinsal.length > 0) {
    L.push(`【神殺（しんさつ）＝命式に現れる特別な星】`);
    for (const s of r.sinsal) {
      const ja = SINSAL_JA[s.name];
      const name = ja?.ja ?? s.name;
      const desc = ja?.descJa ?? "";
      const pos = s.foundIn.map(positionJa).filter(Boolean).join("・");
      L.push(`　${name}${pos ? `（${pos}）` : ""}：${desc}`);
    }
    L.push(`　判定根拠：日支・月支・日干と伝統的な組み合わせ表から機械判定しています。`);
    L.push(`　意味：吉星は「味方になりやすい星」、凶星は「癖として出やすい星」。どちらも個性の一部です。`);
    L.push(`　注意：神殺は補助的な指標です。命式全体（十星・格局・用神）より優先して判断しません。`);
    L.push("");
  }

  // ════════ 3. 注意事項 ════════
  L.push(`${BIG}`);
  L.push(`■ 注意事項（ちゅういじこう）`);
  L.push(`${BIG}`);
  L.push(`・本詳細は計算エンジンによる命式データと、その読み方のやさしい解説です。`);
  L.push(`・神殺・五行分布・関係などは補助指標であり、単独で運命を断定するものではありません。`);
  L.push(`・総合的な鑑定文（十星・用神・大運・神殺を統合した解説）は、鑑定レポートをご覧ください。`);

  // ════════ 4. 紫微斗数 ════════
  if (opts?.ziwei) {
    L.push("");
    L.push(`${BIG}`);
    const zw = formatZiweiJa(opts.ziwei, opts.gender ?? "남");
    L.push(zw);
  }

  // 최종 안전망: 한글이 남으면 치환
  return L.join("\n").replace(/[가-힣]+/g, "");
}

// ════════════════════════════════════════════════════════════
// 화면 카드 렌더링용 구조 분해
// ════════════════════════════════════════════════════════════

export interface DetailBlock {
  kind: "data" | "guide" | "note" | "ziwei";
  /** 카드 제목 (【…】 괄호 제거) */
  title: string;
  /** 본문 라인 (앞 전각공백 정리됨) */
  lines: string[];
}

/**
 * formatSajuJa 텍스트를 화면 카드용 구조로 분해한다.
 * - kind "data":  원자료(命式データ) — pre 블록으로 표시
 * - kind "guide": 대화형 해설(読み方) — 카드로 표시 (意味：/判定根拠：/注意： 접두어 유지)
 * - kind "note":  注意事항 — 안내 리스트
 * - kind "ziwei": 紫微斗数 섹션 — 별도 pre
 */
export function splitDetailForDisplay(text: string): DetailBlock[] {
  const blocks: DetailBlock[] = [];
  let current: DetailBlock | null = null;
  const push = () => { if (current && current.lines.length > 0) blocks.push(current); current = null; };

  const sectionOf = (line: string): DetailBlock["kind"] | null => {
    if (line.startsWith("■ 命式データ")) return "data";
    if (line.startsWith("■ 読み方")) return "guide";
    if (line.startsWith("■ 注意事項")) return "note";
    if (line.startsWith("【紫微斗数")) return "ziwei";
    return null;
  };

  // 섹션 전환 추적 — 하위 카드가 상위 섹션의 kind를 물려받도록 한다
  let sectionKind: DetailBlock["kind"] = "data";

  for (const raw of text.split("\n")) {
    const line = raw.replace(/^[　\s]+/, "").replace(/[　\s]+$/, "");
    if (!line || /^═+$/.test(line)) continue; // 구분선은 카드 렌더링에서 생략
    const sec = sectionOf(line);
    if (sec) {
      // 새 섹션 시작 — 紫微斗数는 BIG 다음 【紫微斗数…】 라인으로 시작
      push();
      sectionKind = sec;
      current = { kind: sec, title: line.replace(/^【/, "").replace(/】$/, "").replace(/^■ /, ""), lines: [] };
      continue;
    }
    if (line.startsWith("【") && line.includes("】")) {
      // 가이드/데이터 내부의 하위 카드 제목 — 현재 섹션의 kind를 물려받는다
      push();
      const inner = line.replace(/^【/, "").replace(/】.*$/, "");
      const remainder = line.split("】").slice(1).join("】").trim();
      current = { kind: sectionKind, title: inner, lines: remainder ? [remainder] : [] };
      continue;
    }
    if (!current) current = { kind: sectionKind, title: "", lines: [] };
    current.lines.push(line);
  }
  push();
  return blocks;
}
