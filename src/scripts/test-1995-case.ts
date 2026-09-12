import { calculateSaju } from "../engine/saju-engine";

// 월주·일주 검증은 22:00 기준
const s = calculateSaju(1995, 8, 21, 22, "여");
const p = (x: { stem: { han: string }; branch: { han: string } } | null) => x ? `${x.stem.han}${x.branch.han}` : "없음";

console.log("년주:", p(s.yearPillar), "(기대 乙亥)");
console.log("월주:", p(s.monthPillar), "(기대 甲申)");
console.log("일주:", p(s.dayPillar), "(기대 甲申)");
console.log("격국:", s.gyeokGuk?.han ?? "없음");

// 시주: 22:00=亥시 → 五鼠遁 표준 乙亥 / 卯시(05:00~07:00, 예: 06:00) → 丁卯
const h06 = calculateSaju(1995, 8, 21, 6, "여").hourPillar;
console.log("시주(22:00 亥시):", p(s.hourPillar), "(五鼠遁 표준 乙亥)");
console.log("시주(06:00 卯시):", p(h06), "(표준 丁卯 — 질문의 기대값은 이 시간대)");

let ok = p(s.monthPillar) === "甲申" && p(s.dayPillar) === "甲申" && p(s.yearPillar) === "乙亥" && p(h06) === "丁卯";
console.log(ok ? "✅ 기대값 검증 통과 (월주·일주·시주 표준 일치)" : "❌ 불일치");
process.exit(ok ? 0 : 1);
