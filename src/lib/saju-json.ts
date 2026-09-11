import type { SajuResult } from "@/engine/saju-engine";
import type { YongSinResult } from "@/engine/yong-sin-calculator";

export interface SajuDataJson {
  user_info: { gender: string; birth_date: string; birth_time: string; calendar_type: string };
  four_pillars: Record<"year" | "month" | "day" | "hour", { heavenly: string; earthly: string; element: string } | null>;
  day_master: {
    element: string;
    strength: string;
    season: string;
    useful_god: string;
    unfavorable_god: string;
  };
  ten_gods: Record<string, string>;
  five_elements_balance: { wood: number; fire: number; earth: number; metal: number; water: number };
  shinsal: { lucky: string[]; caution: string[] };
  daewoon: { age: string; period: string; heavenly: string; earthly: string; tenGod: string }[];
  current_year: { year: number; heavenly: string; earthly: string; age: number };
  nayin: string;
  gyeokGuk: string;
  yearly_luck: { year: number; ganji: string; tenGod: string }[];
}

const ELEM_JA: Record<string, string> = { 목: "木", 화: "火", 토: "土", 금: "金", 수: "水" };
const GOD_JA: Record<string, string> = {
  비견: "比肩", 겁재: "劫財", 식신: "食神", 상관: "傷官", 편재: "偏財",
  정재: "正財", 편관: "偏官（七殺）", 정관: "正官", 편인: "偏印", 정인: "印綬（正印）",
};

export function buildSajuDataJson(
  saju: SajuResult,
  yongSin: YongSinResult,
  gender: "남" | "여",
  yearlyLuck: { year: number; stem: { han: string }; branch: { han: string }; tenGod: { name: string } }[]
): SajuDataJson {
  const pil = (p: SajuResult["yearPillar"] | null) =>
    p ? { heavenly: p.stem.han, earthly: p.branch.han, element: `${ELEM_JA[p.stem.element]}${ELEM_JA[p.branch.element]}` } : null;

  const ec = saju.elementCount;
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentCy = yearlyLuck.find((y) => y.year === currentYear);

  const daewoon = saju.majorLuck.map((d) => ({
    age: `${d.startAge}〜${d.endAge}歳`,
    period: `${d.startYear}〜${d.endYear}年`,
    heavenly: d.pillar.stem.han,
    earthly: d.pillar.branch.han,
    tenGod: GOD_JA[d.tenGod.name] ?? d.tenGod.name,
  }));

  return {
    user_info: {
      gender: gender === "남" ? "男性" : "女性",
      birth_date: `${saju.lunarDate.year}-${String(saju.lunarDate.month).padStart(2, "0")}-${String(saju.lunarDate.day).padStart(2, "0")}（旧暦）`,
      birth_time: saju.hourPillar ? "入力あり" : "時間不明",
      calendar_type: "양력生まれ（旧暦変換済み）",
    },
    four_pillars: {
      year: pil(saju.yearPillar),
      month: pil(saju.monthPillar),
      day: pil(saju.dayPillar),
      hour: pil(saju.hourPillar),
    },
    day_master: {
      element: `${saju.dayMaster.han}（${ELEM_JA[saju.dayMaster.element]}）`,
      strength: yongSin.yongSinPresence.status === "강함" ? "身強（強い）" : "身弱（弱い）",
      season: `${saju.monthPillar.branch.kor}月（${saju.monthPillar.branch.element}の季節）`,
      useful_god: `${yongSin.yongSin}（${ELEM_JA[yongSin.yongSin]}）`,
      unfavorable_god: yongSin.giSin.length ? `${yongSin.giSin.map((g) => ELEM_JA[g]).join("・")}` : "分析値なし",
    },
    ten_gods: {
      yearStem: saju.tenGods.yearStem ? (GOD_JA[saju.tenGods.yearStem.name] ?? saju.tenGods.yearStem.name) : "-",
      monthStem: saju.tenGods.monthStem ? (GOD_JA[saju.tenGods.monthStem.name] ?? saju.tenGods.monthStem.name) : "-",
      hourStem: saju.tenGods.hourStem ? (GOD_JA[saju.tenGods.hourStem.name] ?? saju.tenGods.hourStem.name) : "-",
      yearBranch: saju.hiddenStems.year[0] ? (GOD_JA[saju.hiddenStems.year[0].tenGod.name] ?? "-") : "-",
      monthBranch: saju.hiddenStems.month[0] ? (GOD_JA[saju.hiddenStems.month[0].tenGod.name] ?? "-") : "-",
      dayBranch: saju.hiddenStems.day[0] ? (GOD_JA[saju.hiddenStems.day[0].tenGod.name] ?? "-") : "-",
      hourBranch: saju.hiddenStems.hour?.[0] ? (GOD_JA[saju.hiddenStems.hour[0].tenGod.name] ?? "-") : "-",
    },
    five_elements_balance: {
      wood: ec.목, fire: ec.화, earth: ec.토, metal: ec.금, water: ec.수,
    },
    shinsal: {
      lucky: saju.sinsal.filter((s) => s.type === "길신").map((s) => s.name),
      caution: saju.sinsal.filter((s) => s.type === "흉살").map((s) => s.name),
    },
    daewoon,
    current_year: {
      year: currentYear,
      heavenly: currentCy?.stem.han ?? "",
      earthly: currentCy?.branch.han ?? "",
      age: currentYear - saju.lunarDate.year,
    },
    nayin: saju.nayin.day.label,
    gyeokGuk: saju.gyeokGuk?.name ?? "特別格なし",
    yearly_luck: yearlyLuck.map((y) => ({
      year: y.year,
      ganji: `${y.stem.han}${y.branch.han}`,
      tenGod: GOD_JA[y.tenGod.name] ?? y.tenGod.name,
    })),
  };
}

/** 궁합용: 두 사람의 원국 JSON */
export function buildCompatJson(sajuA: SajuResult, sajuB: SajuResult, genderA: string, genderB: string) {
  return {
    person_a: {
      gender: genderA === "남" ? "男性" : "女性",
      four_pillars: {
        year: `${sajuA.yearPillar.stem.han}${sajuA.yearPillar.branch.han}`,
        month: `${sajuA.monthPillar.stem.han}${sajuA.monthPillar.branch.han}`,
        day: `${sajuA.dayPillar.stem.han}${sajuA.dayPillar.branch.han}`,
        hour: sajuA.hourPillar ? `${sajuA.hourPillar.stem.han}${sajuA.hourPillar.branch.han}` : "不明",
      },
      day_master: `${sajuA.dayMaster.han}（${ELEM_JA[sajuA.dayMaster.element]}）`,
      five_elements: `木${sajuA.elementCount.목} 火${sajuA.elementCount.화} 土${sajuA.elementCount.토} 金${sajuA.elementCount.금} 水${sajuA.elementCount.수}`,
    },
    person_b: {
      gender: genderB === "남" ? "男性" : "女性",
      four_pillars: {
        year: `${sajuB.yearPillar.stem.han}${sajuB.yearPillar.branch.han}`,
        month: `${sajuB.monthPillar.stem.han}${sajuB.monthPillar.branch.han}`,
        day: `${sajuB.dayPillar.stem.han}${sajuB.dayPillar.branch.han}`,
        hour: sajuB.hourPillar ? `${sajuB.hourPillar.stem.han}${sajuB.hourPillar.branch.han}` : "不明",
      },
      day_master: `${sajuB.dayMaster.han}（${ELEM_JA[sajuB.dayMaster.element]}）`,
      five_elements: `木${sajuB.elementCount.목} 火${sajuB.elementCount.화} 土${sajuB.elementCount.토} 金${sajuB.elementCount.금} 水${sajuB.elementCount.수}`,
    },
  };
}
