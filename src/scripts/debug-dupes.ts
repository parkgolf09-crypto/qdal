import { calculateSaju } from "../engine/saju-engine";
import { selectYongSin } from "../engine/yong-sin-calculator";
import { buildPersonalSummary } from "../lib/personal-summary";

const cases = [
  { y: 1985, m: 11, d: 30, h: null as number | null, g: "여" as const, name: "" },
  { y: 1990, m: 2, d: 1, h: 5, g: "남" as const, name: "山田太郎" },
  { y: 1995, m: 8, d: 21, h: 22, g: "여" as const, name: "佐藤花子" },
  { y: 2012, m: 5, d: 10, h: 14, g: "남" as const, name: "高橋少年" },
];

for (const c of cases) {
  const saju = calculateSaju(c.y, c.m, c.d, c.h, c.g);
  const yong = selectYongSin({ yearPillar: saju.yearPillar, monthPillar: saju.monthPillar, dayPillar: saju.dayPillar, hourPillar: saju.hourPillar, gender: c.g });
  const p = buildPersonalSummary({ saju, yongSin: yong, strength: null, userName: c.name, gender: c.g });
  console.log(`\n── ${c.y}-${c.m}-${c.d} (${saju.gyeokGuk?.name ?? "격국없음"}) ──`);
  const all = JSON.stringify(p);
  const sents = all.split(/[。！？]/).map((s) => s.trim()).filter((s) => s.length >= 12);
  const dupes = [...new Set(sents.filter((s, i) => sents.indexOf(s) !== i))];
  if (dupes.length === 0) { console.log("  중복 없음 ✓"); continue; }
  for (const d of dupes) {
    console.log(`  중복: ${d.slice(0, 50)}`);
    for (const [k, v] of Object.entries(p)) {
      if (typeof v === "string" && v.includes(d)) console.log(`    → 필드: ${k}`);
      if (Array.isArray(v)) {
        v.forEach((item, i) => {
          const s = typeof item === "string" ? item : JSON.stringify(item);
          if (s.includes(d)) console.log(`    → ${k}[${i}]: ${s.slice(0, 60)}`);
        });
      }
    }
  }
  const key = "支えられやすい時期です";
  const cnt = all.split(key).length - 1;
  if (cnt > 1) {
    console.log(`  「${key}」× ${cnt}`);
    for (const [k, v] of Object.entries(p)) {
      if (typeof v === "string" && v.includes(key)) console.log(`    → 필드: ${k}`);
      if (Array.isArray(v)) v.forEach((item, i) => { const s = typeof item === "string" ? item : JSON.stringify(item); if (s.includes(key)) console.log(`    → ${k}[${i}]`); });
    }
  }
}
