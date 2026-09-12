/**
 * manseryeok-ja.ts — 「万歳力 計算詳細」の日本語テキスト生成器
 *
 * 엔진의 formatSaju(한국어) 대신, 결과 화면의 「計算詳細を見る」에
 * 일본 고객이 이해할 수 있는 일본어 명식표를 만든다.
 * 구성: 날짜 → 四柱一覧(十星/十二運星/納音) → 空亡 → 五行分布 → 五行の強弱
 *      → 格局 → 蔵干十星 → 干合・支合・沖・刑 → 大運一覧 → 神殺一覧
 * 모든 표기는 일본어 (한글 노출 없음).
 */
import type { SajuResult } from "@/engine/saju-engine";
import { STEM_JA, BRANCH_JA, TEN_GOD_JA, TWELVE_STAGE_JA, SINSAL_JA } from "./jp";

const SEP = "────────────────────────────────────────";

/** 지지 kor → 일본어 표기（예: 사→巳（み）） */
function branchJa(b: { kor: string; han: string }): string {
  const ja = BRANCH_JA[b.kor];
  return ja ? `${ja.kanji}（${ja.zodiac.split("（")[0]}）` : b.han;
}

function pillarJa(p: { stem: { kor: string; han: string }; branch: { kor: string; han: string } }): string {
  const st = STEM_JA[p.stem.kor];
  const stText = st ? `${st.kanji}（${st.eto.split("（")[0]}）` : p.stem.han; // かのえ（庚）→ かのえ
  const br = BRANCH_JA[p.branch.kor];
  const brText = br ? `${br.kanji}（${br.zodiac.split("（")[0]}）` : p.branch.han; // み（蛇）→ み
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

/** 위치 표기（년지/월지/일지/시지 → 年支/月支/日支/時支） */
const POSITION_JA: Record<string, string> = {
  "년지": "年支", "월지": "月支", "일지": "日支", "시지": "時支",
  "년간": "年干", "월간": "月干", "일간": "日干", "시간": "時干",
};
function positionJa(p: string): string {
  return POSITION_JA[p] ?? (/[\uac00-\ud7a3]/.test(p) ? "" : p);
}

/** 나온(納音) — 한글 라벨 → 일본어 납음명 (한자 그대로 통용) */
function nayinJa(n: { label?: string; labelHanja?: string } | undefined): string {
  if (!n) return "—";
  if (n.labelHanja && !/[\uac00-\ud7a3]/.test(n.labelHanja)) return n.labelHanja;
  return n.labelHanja || n.label || "—";
}

export function formatSajuJa(r: SajuResult): string {
  const L: string[] = [];

  // ── 1) 날짜 ── 고객 입력 양력 기준 + 음력 병기
  const sol = r.solarDate ?? null;
  const lun = r.lunarDate;
  const dateLine = sol
    ? `${sol.year}年${sol.month}月${sol.day}日生まれ（旧暦：${lun.year}年${lun.month}月${lun.day}日${lun.isLeapMonth ? "・閏月" : ""}）`
    : `${lun.year}年${lun.month}月${lun.day}日（旧暦${lun.isLeapMonth ? "・閏月" : ""}）`;
  L.push(SEP);
  L.push(`四柱推命　命式詳細`);
  L.push(`生年月日：${dateLine}`);
  L.push(SEP);
  L.push("");

  // ── 2) 四柱一覧 ──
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

  // ── 3) 空亡 ──
  if (r.voidBranches.length > 0) {
    L.push(`空亡（うんそう）：${r.voidBranches.map((b) => branchJa({ kor: b, han: b })).join("・")}`);
    L.push("");
  }

  // ── 4) 五行分布 ──
  const ec = r.elementCount;
  const total = ec.목 + ec.화 + ec.토 + ec.금 + ec.수;
  L.push(`【五行の分布】（合計${total}個）`);
  for (const k of ELEMENT_ORDER) {
    const pct = total ? Math.round((ec[k] / total) * 100) : 0;
    const bar = "█".repeat(ec[k]) + "░".repeat(Math.max(0, 8 - ec[k]));
    L.push(`　${ELEMENT_KANJI[k]}：${bar} ${ec[k]}個（${pct}%）`);
  }
  L.push("");

  // ── 5) 五行の強弱 ──
  L.push("【五行の強弱】");
  for (const es of r.elementStrength) {
    const bar = "█".repeat(Math.min(10, Math.max(1, Math.round(es.totalScore / 5))));
    L.push(`　${ELEMENT_KANJI[es.element] ?? es.element}：${bar} ${STRENGTH_JA[es.status] ?? es.status}（スコア${es.totalScore}）`);
  }
  L.push("");

  // ── 6) 格局 ── 한국어명 → 일본어 매핑 (매핑 없으면 한자명만)
  if (r.gyeokGuk) {
    const gg = GYEOKGUK_JA[r.gyeokGuk.name]
      ?? (r.gyeokGuk.han && !/[\uac00-\ud7a3]/.test(r.gyeokGuk.han) ? r.gyeokGuk.han : "");
    if (gg) {
      L.push(`【格局】${gg}`);
      L.push("");
    }
  }

  // ── 7) 蔵干十星 ──
  L.push("【蔵干の十星】");
  const hsLabels = ["年支", "月支", "日支", "時支"];
  const hsData = [r.hiddenStems.year, r.hiddenStems.month, r.hiddenStems.day, r.hiddenStems.hour];
  hsData.forEach((hs, i) => {
    if (!hs) return;
    const items = hs
      .map((h) => {
        const st = STEM_JA[h.stem.kor];
        const tg = TEN_GOD_JA[h.tenGod.name]?.short ?? h.tenGod.name;
        return `${st?.kanji ?? h.stem.han}（${tg}）`;
      })
      .join("・");
    L.push(`　${hsLabels[i]}：${items}`);
  });
  L.push("");

  // ── 8) 天干・地支の関係 ── description(한글)은 생략하고 관계명+위치만 표기
  if (r.stemRelations.length > 0) {
    L.push("【天干の関係】");
    for (const rel of r.stemRelations) {
      const pos = rel.positions.map(positionJa).filter(Boolean).join("・");
      L.push(`　${RELATION_JA[rel.category] ?? "・"} ${rel.description.replace(/[\uac00-\ud7a3]/g, "").trim()}${pos ? `（${pos}）` : ""}`);
    }
    L.push("");
  }
  if (r.branchRelations && r.branchRelations.length > 0) {
    L.push("【地支の関係】");
    for (const rel of r.branchRelations) {
      const pos = rel.positions.map(positionJa).filter(Boolean).join("・");
      L.push(`　${RELATION_JA[rel.category] ?? "・"} ${rel.description.replace(/[\uac00-\ud7a3]/g, "").trim()}${pos ? `（${pos}）` : ""}`);
    }
    L.push("");
  }

  // ── 9) 大運一覧 ──
  L.push("【大運（10年ごとの運気）】");
  for (const d of r.majorLuck) {
    const tg = TEN_GOD_JA[d.tenGod.name]?.short ?? d.tenGod.name;
    const stage = TWELVE_STAGE_JA[d.twelveStage.stage] ?? d.twelveStage.stage;
    L.push(`　${String(d.order).padStart(2)}　${d.startAge}〜${d.endAge}歳　${pillarJa(d.pillar)}　${tg}　${stage}`);
  }
  L.push("");

  // ── 10) 神殺一覧 ── foundIn（년지 등）は位置표기로 변환
  if (r.sinsal.length > 0) {
    L.push("【神殺（しんさつ）】");
    for (const s of r.sinsal) {
      const ja = SINSAL_JA[s.name];
      const name = s.han && !/[\uac00-\ud7a3]/.test(s.han) ? `${s.han}${ja ? `（${ja.ja.split("（")[1] ?? ""}` : ""}` : (ja?.ja ?? s.name);
      const tag = ja?.typeJa === "凶星" ? "▲" : "★";
      const pos = s.foundIn.map(positionJa).filter(Boolean).join("・");
      L.push(`　${tag} ${name}${pos ? ` — ${pos}` : ""}`);
    }
    L.push("");
  }

  // ── 11) 日干の性質 ── 解説文(한글)は本セクションでは省略（詳細解説はレポートで提供）
  const di = r.interpretation.dayMaster;
  const dmStem = STEM_JA[r.dayMaster.kor];
  L.push(`【日干の性質】${dmStem ? `${dmStem.kanji}（${dmStem.eto.split("（")[0]}）` : r.dayMaster.han}`);
  L.push("");

  // ── 12) 各地支 ── 干支名のみ（解説文はレポートで）
  L.push("【四柱の干支】");
  L.push(`　年柱：${pillarJa(r.yearPillar)}`);
  L.push(`　月柱：${pillarJa(r.monthPillar)}`);
  L.push(`　日柱：${pillarJa(r.dayPillar)}`);
  if (r.hourPillar) L.push(`　時柱：${pillarJa(r.hourPillar)}`);

  L.push("");
  L.push("※ この詳細は計算エンジンによる命式データです。詳しい解説は鑑定レポートをご覧ください。");

  // 최종 안전망: 한글이 남으면 치환
  return L.join("\n").replace(/[\uac00-\ud7a3]+/g, "");
}
