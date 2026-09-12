/**
 * manseryeok-ja.ts — 「万歳力 計算詳細」の日本語テキスト生成器
 *
 * 構成（一般のお客様が計算表と解説を区別して読めるよう3部構成）:
 *   【命式データ】計算エンジンの生データ（四柱・空亡・五行・格局・蔵干・関係・大運・神殺）
 *   【読み方】    各項目を初めての方にも分かる日本語で解説（日干・五行・格局・蔵干・関係・大運・神殺）
 *   【注意事項】  断定を避ける注意書き + 紫微斗数（出生時刻があれば併記）
 *
 * 計算値は一切変更せず、表示と解説のみを追加する。
 * すべての表記は日本語（한글 0件）。用語は十神・十二運星・格局・神殺の1つの体系で統一し、
 * 漢字には必要な範囲で後ろに読み（送りがな形式）を付す。納音は日本語名称（覆燈火 等）を使用。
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

/** 격국 — 일본어 해설 (고객용) */
const GYEOKGUK_DESC_JA: Record<string, string> = {
  "정관격": "規律と責任を重んじ、周囲からの信頼を築いていく格。組織・管理・公的な分野で力を発揮します。",
  "편관격": "試練を自らの力に変えていく闘志と行動力の格。苦しい場面ほど鍛えられ、強くなります。",
  "정재격": "コツコツと積み上げる堅実な財運の格。誠実さと信頼そのものが財になります。",
  "편재격": "動きの激しい中で財をつかむ、柔軟な財運の格。事業・投資・交渉の場で腕を振るいます。",
  "식신격": "才能を楽しみながら表現する、豊かな創造の格。芸術・食・教育など、人の心を満たす仕事に縁があります。",
  "상관격": "鋭い表現力と批判的思考、創造性・技術に秀でた格。既成概念を疑い、新しい道を切り開く力があります。",
  "정인격": "学問と庇護に恵まれ、人に支えられて伸びていく格。教育・研究・安定した職に縁があります。",
  "편인격": "独自の直感と特殊な才能で道を開く格。IT・哲学・専門技術など、独自の世界を深めます。",
  "건록격": "自立心と独立心が強く、自力で運を切り開いていく格。",
  "양인격": "意志と行動力が極めて強く、勝負どころで力を発揮する格。",
};

/** 일간 — 한국어 스템 키 → 일본어 이름·성질 설명 */
const DAYMASTER_JA: Record<string, { ja: string; desc: string }> = {
  "갑": { ja: "甲木（こうぼく）", desc: "大きな木の性質。まっすぐ伸びる向上心があり、誠実でリーダーシップを発揮します。" },
  "을": { ja: "乙木（おつぼく）", desc: "草花の性質。しなやかで適応力が高く、繊細な感性で人を和ませます。" },
  "병": { ja: "丙火（へいか）", desc: "太陽の火の性質。火の持つ情熱と表現力にあふれ、明るく周囲を照らす力があります。" },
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

/** 관계 종류 — 일본어 이름·해설 */
const REL_MEANING_JA: Record<string, { name: string; desc: string }> = {
  "합_stem": { name: "干合（かんごう）", desc: "二つの天干が結びつく関係。協調や縁、エネルギーの変化を生みます。" },
  "충_stem": { name: "天干の沖（そく）", desc: "二つの天干が正面から向き合う関係。動きや変化のきっかけになります。" },
  "합_branch": { name: "支合（しごう）", desc: "地支が結びつく関係。人や環境との縁を強めます。" },
  "충_branch": { name: "沖（そく）", desc: "地支がぶつかり合う関係。環境の変化や行動のきっかけになります。" },
  "형": { name: "刑（けい）", desc: "摩擦や調整が必要な関係。こだわりや慢心に注意を促します。" },
  "파": { name: "破（は）", desc: "秩序が緩み変化が生じる関係。計画の見直しを促します。" },
  "해": { name: "害（がい）", desc: "すれ違いが起きやすい関係。伝え方にひと工夫を促します。" },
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
  for (let yr = sol.year - 1; yr <= sol.year + 1; yr++) {
    for (const lng of TERM_LONGS) {
      const t = findSolarTermJDN(yr, lng);
      if (t <= birthJDN && t > prevJDN) prevJDN = t;
      if (t > birthJDN && t < nextJDN) nextJDN = t;
    }
  }
  // 대운 방향: 월주에서 첫 대운이 +1이면 순행
  const first = r.majorLuck[0];
  const forward = first ? ((first.pillar.stemIndex - r.monthPillar.stemIndex + 10) % 10) === 1 : true;
  const targetJDN = forward ? nextJDN : prevJDN;
  const d = fromJDN(targetJDN);
  const daysDiff = forward ? nextJDN - birthJDN : birthJDN - prevJDN;
  const age = Math.max(0, Math.round(daysDiff / 3));
  const nameJa = TERM_NAME_JA[[...TERM_LONGS].reduce((best, lng) => {
    const t = findSolarTermJDN(yrFor(targetJDN, lng), lng);
    return Math.abs(t - targetJDN) < Math.abs(findSolarTermJDN(yrFor(targetJDN, best), best) - targetJDN) ? lng : best;
  }, 315)] ?? "";
  return { termJa: `${nameJa}（${d.year}年${d.month}月${d.day}日）`, age };
}
function yrFor(jdn: number, lng: number): number {
  const y = fromJDN(jdn).year;
  // 황경이 작은 절기(1~75°)는 3월 근처 — 연도 그대로, 큰 절기(225°~)는 같은 해
  return y;
}

/** 紫微斗数 섹션 — 일본어 텍스트 */
export function formatZiweiJa(z: ZiweiResult, gender: "남" | "여"): string {
  const L: string[] = [];
  L.push(`【紫微斗数（しびとすう）】`);
  if (!z.available) {
    L.push(`　${z.unavailableReason ?? "出生時刻が不明のため計算できません"}`);
    return L.join("\n");
  }
  const leap = z.lunar.isLeapMonth ? "（閏月）" : "";
  L.push(`　陰暦生年月日：${z.lunar.year}年${z.lunar.month}月${z.lunar.day}日${leap}　時支：${branchJa(BRANCHES[z.hourBranchIdx])}`);
  L.push(`　命宮（めいきゅう＝あなた自身を表す宮）の干支：${z.lifePalaceGanzhi}`);
  // 命宮 지지 표기
  const lifeBr = z.palaces.find((p) => p.isLifePalace);
  if (lifeBr) L.push(`　命宮の位置：${lifeBr.branchHan}（${BRANCH_JA[lifeBr.branchKor]?.zodiac.split("（")[0] ?? ""}）宮`);
  const bodyBr = z.palaces.find((p) => p.isBodyPalace);
  if (bodyBr) L.push(`　身宮（しんきゅう・後年のあなた）：${bodyBr.branchHan}`);
  L.push(`　五行局：${z.fiveElementJu.name}（${z.fiveElementJu.kana}）→ 大運は${z.fiveElementJu.number}歳から10年ごと`);
  L.push(`　紫微星：${BRANCHES[z.zhiWeiIdx].han}（${BRANCH_JA[BRANCHES[z.zhiWeiIdx].kor]?.zodiac.split("（")[0] ?? ""}）に安星`);
  // 방향 — 한국어 음양은 일본어로 치환
  const yy = z.yinYangOfYearStem === "양" ? "陽" : "陰";
  const yinYangStemJa = yy === "陽" ? "陽干" : "陰干";
  const dirPerson = (yy === "陽") === (gender === "남") ? (gender === "남" ? "陽男" : "陰女") : (gender === "남" ? "陰男" : "陽女");
  L.push(`　大運の方向：${yinYangStemJa}の年・${gender === "남" ? "男性" : "女性"}（${dirPerson}）→ ${z.forward ? "順行" : "逆行"}`);
  // 四化
  const huaOrder: Record<string, number> = { "祿": 0, "權": 1, "科": 2, "忌": 3 };
  const huaStars = z.palaces.flatMap((p) => p.stars).filter((s) => s.siHua)
    .sort((a, b) => huaOrder[a.siHua!] - huaOrder[b.siHua!]);
  if (huaStars.length > 0) {
    L.push(`　生年四化：${huaStars.map((s) => `${s.han}＝化${s.siHua}`).join("　")}`);
  }
  // 12궁 별 배치
  L.push(`　主星の配置：`);
  for (let b = 0; b < 12; b++) {
    const stars = z.palaces.map((p) => p).filter((p) => p.branchIdx === b).flatMap((p) => p.stars);
    const tags: string[] = [];
    if (b === z.lifePalaceIdx) tags.push("命宮");
    if (b === z.bodyPalaceIdx) tags.push("身宮");
    const starTxt = stars.length > 0 ? stars.map((s) => `${s.han}${s.siHua ?? ""}`).join("・") : "（主星なし）";
    L.push(`　　${BRANCHES[b].han}${tags.length ? `〔${tags.join("・")}〕` : ""}：${starTxt}`);
  }
  // 大運
  L.push(`　大運（10年ごと）：`);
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

  // 蔵干十星 — 本気/中気/余気 표기 추가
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

  // ════════ 2. 読み方 ════════
  L.push(`${BIG}`);
  L.push(`■ 読み方（よみかた）— この命式の見方`);
  L.push(`${BIG}`);

  // (1) 日干
  const dm = DAYMASTER_JA[r.dayMaster.kor];
  const dmEl = ELEMENT_JA[r.dayMaster.element];
  if (dm) {
    L.push(`【日干（あなたの本質）】`);
    L.push(`　日柱の干「${r.dayMaster.han}」は、${dm.ja}です。`);
    L.push(`　${dm.desc}`);
    L.push(`　四柱推命では、日干が「生まれたときのあなた自身」を表します。`);
    L.push("");
  }

  // (2) 五行
  L.push(`【五行の分布の読み方】`);
  const ecParts = ELEMENT_ORDER.map((k) => `${ELEMENT_KANJI[k]}${ec[k]}個（${total ? Math.round((ec[k] / total) * 100) : 0}%）`).join("・");
  L.push(`　${ecParts}`);
  L.push(`　木＝成長・創造、火＝情熱・表現、土＝安定・信頼、金＝決断・秩序、水＝知性・柔軟さのエネルギーです。`);
  L.push(`　※これは単純な個数分布であり、強弱や用神をこれ単独で確定するものではありません。`);
  L.push(`　　季節（月令）・通根（支に根を持つか）・合沖・用神などと一緒に総合して読みます。`);
  L.push("");

  // (3) 格局
  if (r.gyeokGuk && gyeokJa) {
    L.push(`【格局（かくきょく）の読み方】`);
    L.push(`　あなたの命式は ${gyeokJa} です。`);
    const gd = GYEOKGUK_DESC_JA[r.gyeokGuk.name];
    if (gd) L.push(`　${gd}`);
    L.push(`　※格局は命式の骨格を示すもので、格局だけで性格や運命を断定するものではありません。`);
    L.push("");
  }

  // (4) 蔵干
  L.push(`【蔵干（ぞうかん）の読み方】`);
  L.push(`　蔵干とは、各地支の中に含まれている天干のことです。`);
  L.push(`　本気（その支の主な性質）・中気（次に強い性質）・余気（残りの性質）の順で入っています。`);
  L.push(`　格局の判定には、月支の本気を使用しました。`);
  L.push("");

  // (5) 合冲害破
  const hasRel = r.stemRelations.length > 0 || (r.branchRelations && r.branchRelations.length > 0);
  if (hasRel) {
    L.push(`【天干・地支の関係の読み方】`);
    for (const rel of r.stemRelations) {
      const m = REL_MEANING_JA[`${rel.category}_stem`];
      const pos = rel.positions.map(positionJa).filter(Boolean).join("・");
      const label = rel.description.replace(/[가-힣]/g, "").trim();
      if (m) L.push(`　${label}${pos ? `（${pos}）` : ""} → ${m.name}：${m.desc}`);
    }
    for (const rel of (r.branchRelations ?? [])) {
      const m = REL_MEANING_JA[rel.category === "합" ? "합_branch" : rel.category];
      const pos = rel.positions.map(positionJa).filter(Boolean).join("・");
      const label = rel.description.replace(/[가-힣]/g, "").trim();
      if (m) L.push(`　${label}${pos ? `（${pos}）` : ""} → ${m.name}：${m.desc}`);
    }
    L.push(`　※関係があるだけで、これ単独で吉凶を断定するものではありません。`);
    L.push("");
  }

  // (6) 大運
  const first = r.majorLuck[0];
  if (first) {
    const forward = ((first.pillar.stemIndex - r.monthPillar.stemIndex + 10) % 10) === 1;
    const qi = qiyunInfo(r);
    L.push(`【大運（だいうん）の読み方】`);
    L.push(`　大運は10年ごとの人生の流れです。各行は「年齢／干支／十星／十二運星」を示します。`);
    if (opts?.gender) {
      const isYangStem = STEMS[r.yearPillar.stemIndex].yinYang === "양";
      const isMale = opts.gender === "남";
      const dirPerson = isYangStem === isMale ? (isMale ? "陽男" : "陰女") : (isMale ? "陰男" : "陽女");
      L.push(`　生年干が${isYangStem ? "陽（よう）" : "陰（いん）"}で${dirPerson}のため、この命式の大運は${forward ? "順行（じゅんこう）" : "逆行（ぎゃっこう）"}です。`);
    } else {
      L.push(`　この命式の大運は${forward ? "順行（じゅんこう）" : "逆行（ぎゃっこう）"}です。`);
    }
    L.push(`　起運（運が動きはじめる年齢）は、${qi.termJa} の節気を基準に、誕生からの日数を3日＝1歳として${qi.age}歳と計算しました。`);
    L.push(`　※表示の年齢は満年齢の数え方と異なる場合があります（暦上の計算値）。`);
    L.push("");
  }

  // (7) 神殺
  if (r.sinsal.length > 0) {
    L.push(`【神殺（しんさつ）の読み方】`);
    for (const s of r.sinsal) {
      const ja = SINSAL_JA[s.name];
      const name = ja?.ja ?? s.name;
      const desc = ja?.descJa ?? "";
      const pos = s.foundIn.map(positionJa).filter(Boolean).join("・");
      L.push(`　${name}${pos ? `（${pos}）` : ""}：${desc}`);
    }
    L.push(`　※神殺は補助的な指標です。命式全体（十星・格局・用神など）より優先して判断しません。`);
    L.push("");
  }

  // ════════ 3. 注意事項 ════════
  L.push(`${BIG}`);
  L.push(`■ 注意事項（ちゅういじこう）`);
  L.push(`${BIG}`);
  L.push(`・本詳細は計算エンジンによる命式データとその読み方の解説です。`);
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
