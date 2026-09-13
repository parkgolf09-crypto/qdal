/**
 * ziwei-engine.ts — 紫微斗数（しびとすう）計算エンジン
 *
 * 구현 범위 (표준 中州派/三合派 기본 배반):
 *   1) 命宮(めいきゅう)·身宮(しんきゅう) — 陰暦月+時支
 *   2) 五行局 — 命宮干支의 納音 (水二/木三/金四/土五/火六局)
 *   3) 紫微星 위치 — 商数·借数 알고리즘 (水二局1日丑, 木三局1日辰 … 앵커 검증)
 *   4) 14主星 배치 — 紫微系6星 + 天府系8星
 *   5) 生年四化 — 生年干 표준표 (化祿·化權·化科·化忌)
 *   6) 十二宮 — 命宮에서 반시계 방향 兄弟→夫妻→…→父母
 *   7) 大運 — 局數歲起運, 陽男陰女順行/陰男陽女逆行
 *
 * 입력은 양력(year/month/day/hour/gender). hour가 없으면 紫微斗数는 계산 불가(표준 규칙)이므로
 * available: false 를 반환한다.
 */
import { solarToLunar, STEMS, BRANCHES } from "./saju-engine";

/** 자미두수 엔진 검증 버전 — 표준 명반 41건 대조테스트(test-ziwei-standard.ts) 기준 */
export const ZIWEI_ENGINE_VERSION = 1;

export interface ZiweiStar {
  han: string;
  kor: string;
  /** 生年四化 마크 (있으면) */
  siHua?: "祿" | "權" | "科" | "忌";
}

export interface ZiweiPalace {
  name: string;
  nameJa: string;
  branchIdx: number;
  branchHan: string;
  branchKor: string;
  stemHan: string;
  stars: ZiweiStar[];
  isLifePalace: boolean;
  isBodyPalace: boolean;
}

export interface ZiweiMajorLuck {
  order: number;
  startAge: number;
  endAge: number;
  palaceName: string;
  branchHan: string;
  stars: string[];
}

/** 三方四正（さんぼうよんしょう）— 특정 궁의 3합+대충 4궁 정보 */
export interface ZiweiSanBong {
  /** 기준 궁 이름 */
  palaceName: string;
  /** 기준 궁 지지 */
  branchHan: string;
  /** 기준 궁의 별 */
  stars: string[];
  /** 3합 궁 2개 + 대충 궁 1개의 {궁이름, 지지, 별} */
  related: { palaceName: string; branchHan: string; stars: string[] }[];
} 


export interface ZiweiResult {
  available: boolean;
  unavailableReason?: string;
  /** 陰暦生年月日 */
  lunar: { year: number; month: number; day: number; isLeapMonth: boolean };
  hourBranchIdx: number;
  yearStemIdx: number;
  yearBranchIdx: number;
  yinYangOfYearStem: "양" | "음";
  /** 陽男·陰男 등 (大運 방향 근거) */
  directionLabel: string;
  forward: boolean;
  lifePalaceIdx: number;
  bodyPalaceIdx: number;
  lifePalaceGanzhi: string;
  fiveElementJu: { name: string; number: number; kana: string };
  zhiWeiIdx: number;
  palaces: ZiweiPalace[];
  majorLuck: ZiweiMajorLuck[];
  /** 四柱 大運 기준 起運 나이 (표시 병기용 — 節气 3일=1세 규칙) */
  qiyunAge: number;
  /** 起運 계산에 쓰인 절기 정보 (표시용) */
  qiyunNote: string;
  /** 14主星 요약 (디버그/테스트용) */
  starPositions: Record<string, number>;
  /** 명궁의 삼방사정 (계산 가능 시) */
  sanBong: ZiweiSanBong | null;
}

/** 紫微계(紫微系) — 紫微에서의 오프셋 (음수 = 지지 인덱스 감소) */
const ZIWEI_SERIES: { han: string; kor: string; offset: number }[] = [
  { han: "紫微", kor: "자미", offset: 0 },
  { han: "天機", kor: "천기", offset: -1 },
  { han: "太陽", kor: "태양", offset: -3 },
  { han: "武曲", kor: "무곡", offset: -4 },
  { han: "天同", kor: "천동", offset: -5 },
  { han: "廉貞", kor: "염정", offset: -8 },
];
/** 天府계(天府系) — 天府에서의 오프셋 */
const TIANFU_SERIES: { han: string; kor: string; offset: number }[] = [
  { han: "天府", kor: "천부", offset: 0 },
  { han: "太陰", kor: "태음", offset: 1 },
  { han: "貪狼", kor: "탐랑", offset: 2 },
  { han: "巨門", kor: "거문", offset: 3 },
  { han: "天相", kor: "천상", offset: 4 },
  { han: "天梁", kor: "천량", offset: 5 },
  { han: "七殺", kor: "칠살", offset: 6 },
  { han: "破軍", kor: "파군", offset: 10 },
];

/** 生年四化 표준표 (生年干 → [化祿, 化權, 化科, 化忌]) */
const SIHUA_TABLE: Record<number, string[]> = {
  0: ["廉貞", "破軍", "武曲", "太陽"], // 甲
  1: ["天機", "天梁", "紫微", "太陰"], // 乙
  2: ["天同", "天機", "文昌", "廉貞"], // 丙
  3: ["太陰", "天同", "天機", "巨門"], // 丁
  4: ["貪狼", "太陰", "右弼", "天機"], // 戊
  5: ["武曲", "貪狼", "天梁", "文曲"], // 己
  6: ["太陽", "武曲", "太陰", "天同"], // 庚
  7: ["巨門", "太陽", "文曲", "文昌"], // 辛
  8: ["天梁", "紫微", "左輔", "武曲"], // 壬
  9: ["破軍", "巨門", "太陰", "貪狼"], // 癸
};

const PALACE_NAMES: { name: string; nameJa: string }[] = [
  { name: "命宮", nameJa: "命宮（めいきゅう）" },
  { name: "兄弟", nameJa: "兄弟宮（きょうだいきゅう）" },
  { name: "夫妻", nameJa: "夫妻宮（ふさいきゅう）" },
  { name: "子女", nameJa: "子女宮（しじきゅう）" },
  { name: "財帛", nameJa: "財帛宮（ざいはくきゅう）" },
  { name: "疾厄", nameJa: "疾厄宮（しつやくきゅう）" },
  { name: "遷移", nameJa: "遷移宮（せんいきゅう）" },
  { name: "交友", nameJa: "交友宮（こうゆうきゅう）" },
  { name: "官祿", nameJa: "官祿宮（かんろくきゅう）" },
  { name: "田宅", nameJa: "田宅宮（でんたくきゅう）" },
  { name: "福德", nameJa: "福德宮（ふくとくきゅう）" },
  { name: "父母", nameJa: "父母宮（ふぼきゅう）" },
];

const JU_BY_NAYIN_ELEMENT: Record<string, { name: string; number: number; kana: string }> = {
  "水": { name: "水二局", number: 2, kana: "すいにきょく" },
  "木": { name: "木三局", number: 3, kana: "もくさんきょく" },
  "金": { name: "金四局", number: 4, kana: "きんよんきょく" },
  "土": { name: "土五局", number: 5, kana: "どごきょく" },
  "火": { name: "火六局", number: 6, kana: "かろくきょく" },
};

/** 60갑자 인덱스 (n ≡ stem (mod10), n ≡ branch (mod12)) */
function ganzhi60(stemIdx: number, branchIdx: number): number {
  for (let n = 0; n < 60; n++) {
    if (n % 10 === stemIdx && n % 12 === branchIdx) return n;
  }
  return 0;
}

/** 납음 오행 (엔진 NAYIN_HANJA는 한자명이므로 요소명만 별도 추출 — 60갑자 표준) */
const NAYIN_ELEMENT_BY60: string[] = [
  "金","金","火","火","木","木","土","土","金","金",
  "火","火","水","水","土","土","金","金","木","木",
  "水","水","土","土","火","火","木","木","水","水",
  "金","金","火","火","木","木","土","土","金","金",
  "火","火","水","水","土","土","木","木","水","水",
  "金","金","火","火","木","木","土","土","水","水",
];

export function calculateZiwei(
  year: number, month: number, day: number,
  hour: number | null, gender: "남" | "여",
): ZiweiResult {
  const lunar = solarToLunar(year, month, day);
  const base: ZiweiResult = {
    available: false,
    lunar: { year: lunar.year, month: lunar.month, day: lunar.day, isLeapMonth: lunar.isLeapMonth },
    hourBranchIdx: -1,
  yearStemIdx: 0,
  yinYangOfYearStem: "양",
  yearBranchIdx: 0,
    directionLabel: "",
    forward: true,
    lifePalaceIdx: -1,
    bodyPalaceIdx: -1,
    lifePalaceGanzhi: "",
    fiveElementJu: { name: "", number: 0, kana: "" },
    zhiWeiIdx: -1,
    palaces: [],
    majorLuck: [],
    qiyunAge: 0,
    qiyunNote: "",
    starPositions: {},
    sanBong: null,
  };
  if (hour === null) {
    base.unavailableReason = "時刻不明のため紫微斗数の命盤は計算できません（紫微斗数は出生時間が必須です）";
    return base;
  }

  const hourIdx = Math.floor(((hour + 1) % 24) / 2); // 子=0 … 亥=11
  const yearStemIdx = ((lunar.year - 4) % 10 + 10) % 10;
  const yearBranchIdx = ((lunar.year - 4) % 12 + 12) % 12;
  const isYangStem = STEMS[yearStemIdx].yinYang === "양";
  const isMale = gender === "남";
  // 陽男陰女順行 / 陰男陽女逆行
  const forward = isYangStem === isMale;
  const directionLabel = `${STEMS[yearStemIdx].han}年（${STEMS[yearStemIdx].yinYang}干）・${isMale ? "男性" : "女性"} → ${isYangStem === isMale ? (isMale ? "陽男" : "陰女") : (isMale ? "陰男" : "陽女")}／${forward ? "順行" : "逆行"}`;

  // ── 命宮·身宮 ── 寅기준 陰暦月, 시지 가감
  const lifeIdx = ((2 + (lunar.month - 1) - hourIdx) % 12 + 12) % 12;
  const bodyIdx = ((2 + (lunar.month - 1) + hourIdx) % 12 + 12) % 12;

  // ── 命宮의 天干 (五虎遁) ──
  const baseStem = ((yearStemIdx % 5) * 2 + 2) % 10;
  const lifeStemIdx = ((baseStem + lifeIdx - 2) % 10 + 10) % 10;

  // ── 五行局 (命宮干支 納音) ──
  const g60 = ganzhi60(lifeStemIdx, lifeIdx);
  const ju = JU_BY_NAYIN_ELEMENT[NAYIN_ELEMENT_BY60[g60]];

  // ── 紫微星 위치 (商数·借数法) ──
  const dayN = lunar.day;
  const shou = Math.ceil(dayN / ju.number);
  const jie = shou * ju.number - dayN;
  const zhiWei = (((2 + (shou - 1)) + (jie % 2 === 0 ? jie : -jie)) % 12 + 12) % 12;

  // ── 14主星 배치 ──
  const starPositions: Record<string, number> = {};
  const starsAt: ZiweiStar[][] = Array.from({ length: 12 }, () => []);
  const put = (branchIdx: number, star: ZiweiStar) => {
    const b = ((branchIdx % 12) + 12) % 12;
    starsAt[b].push(star);
    starPositions[star.han] = b;
  };
  for (const s of ZIWEI_SERIES) put(zhiWei + s.offset, { han: s.han, kor: s.kor });
  const tianFu = ((4 - zhiWei) % 12 + 12) % 12; // 寅申축 대칭
  for (const s of TIANFU_SERIES) put(tianFu + s.offset, { han: s.han, kor: s.kor });

  // ── 生年四化 부착 ──
  const sihua = SIHUA_TABLE[yearStemIdx] ?? [];
  const huaMarks: ("祿" | "權" | "科" | "忌")[] = ["祿", "權", "科", "忌"];
  for (let i = 0; i < sihua.length; i++) {
    const target = sihua[i];
    for (const arr of starsAt) {
      for (const st of arr) {
        if (st.han === target) st.siHua = huaMarks[i];
      }
    }
  }

  // ── 十二宮 조립 (命宮에서 반시계 = 지지 인덱스 감소) ──
  const palaces: ZiweiPalace[] = PALACE_NAMES.map((pn, i) => {
    const b = ((lifeIdx - i) % 12 + 12) % 12;
    const stemIdx = ((baseStem + b - 2) % 10 + 10) % 10;
    return {
      name: pn.name,
      nameJa: pn.nameJa,
      branchIdx: b,
      branchHan: BRANCHES[b].han,
      branchKor: BRANCHES[b].kor,
      stemHan: STEMS[stemIdx].han,
      stars: starsAt[b],
      isLifePalace: b === lifeIdx,
      isBodyPalace: b === bodyIdx,
    };
  });

  // ── 大運 (局數歲起運, 10년씩) — 紫微斗数 표준: 五行局의 숫자 나이에 기운 시작 ──
  const qiyunAge = ju.number;
  const qiyunNote = `${ju.name}은（는）${ju.number}歳から大運開始（局數起運・紫微斗数標準）`;
  const majorLuck: ZiweiMajorLuck[] = [];
  for (let i = 0; i < 12; i++) {
    const b = ((forward ? lifeIdx + i : lifeIdx - i) % 12 + 12) % 12;
    const palace = palaces.find((p) => p.branchIdx === b)!;
    majorLuck.push({
      order: i + 1,
      startAge: ju.number + i * 10,
      endAge: ju.number + i * 10 + 9,
      palaceName: palace.name,
      branchHan: BRANCHES[b].han,
      stars: palace.stars.map((s) => s.han + (s.siHua ?? "")),
    });
  }

  // ── 명궁의 삼방사정 (3합: +4, +8 / 대충: +6) ──
  const sanBong = ((): ZiweiSanBong | null => {
    const lifePalace = palaces.find((p) => p.isLifePalace);
    if (!lifePalace) return null;
    const b = lifePalace.branchIdx;
    const offsets = [
      { off: 4, name: "三合" },
      { off: 8, name: "三合" },
      { off: 6, name: "対照" },
    ];
    const related = offsets.map(({ off }) => {
      const rb = ((b + off) % 12 + 12) % 12;
      const palace = palaces.find((p) => p.branchIdx === rb);
      return {
        palaceName: palace?.name ?? "",
        branchHan: BRANCHES[rb].han,
        stars: palace?.stars.map((s) => s.han + (s.siHua ?? "")) ?? [],
      };
    });
    return {
      palaceName: lifePalace.name,
      branchHan: BRANCHES[b].han,
      stars: lifePalace.stars.map((s) => s.han + (s.siHua ?? "")),
      related,
    };
  })();

  return {
    available: true,
    lunar: { year: lunar.year, month: lunar.month, day: lunar.day, isLeapMonth: lunar.isLeapMonth },
    hourBranchIdx: hourIdx,
    yearStemIdx,
    yearBranchIdx,
    yinYangOfYearStem: STEMS[yearStemIdx].yinYang,
    directionLabel,
    forward,
    lifePalaceIdx: lifeIdx,
    bodyPalaceIdx: bodyIdx,
    lifePalaceGanzhi: `${STEMS[lifeStemIdx].han}${BRANCHES[lifeIdx].han}`,
    fiveElementJu: ju,
    zhiWeiIdx: zhiWei,
    palaces,
    majorLuck,
    qiyunAge,
    qiyunNote,
    starPositions,
    sanBong,
  };
}
