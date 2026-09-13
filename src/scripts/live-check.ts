// Live API check — explicit UTF-8 POST, prints computed output verbatim.
const BASE = process.env.BASE ?? "http://localhost:3000";

async function post(path: string, body: unknown) {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(body),
  });
  return { status: res.status, json: await res.json() as any };
}

async function main() {
  const cases = [
    { label: "케이스1 여성", body: { year: 1990, month: 6, day: 15, hour: 14, minute: 0, gender: "여", name: "田中美咲", calendar: "solar" } },
    { label: "케이스2 남성", body: { year: 1985, month: 11, day: 3, hour: null, minute: null, gender: "남", name: "佐藤健一", calendar: "solar" } },
  ];
  for (const c of cases) {
    const { status, json } = await post("/api/saju", c.body);
    console.log(`\n═══ [${c.label}] HTTP ${status} ═══`);
    const s = json.saju;
    console.log(`사주원국: ${s.yearPillar.stem.han}${s.yearPillar.branch.han} / ${s.monthPillar.stem.han}${s.monthPillar.branch.han} / ${s.dayPillar.stem.han}${s.dayPillar.branch.han} / ${s.hourPillar?.stem?.han}${s.hourPillar?.branch?.han ?? "?"}`);
    console.log(`격국: ${s.gyeokGuk?.name ?? "?"}`);
    const z = json.ziwei;
    console.log(`자미두수: ${z.directionLabel} | 명궁 ${z.lifePalaceGanzhi} | ${z.fiveElementJu?.name ?? "?"} | 12궁 주성 ${z.palaces?.reduce((a: number, p: any) => a + p.stars.length, 0)}개`);
    console.log(`생년사화: ${JSON.stringify((z as any).sishihua ?? (z as any).siShiHua ?? "(없음)")}`);
    const ps = json.personalSummary;
    console.log("── 후킹 ──");
    ps.hooks.forEach((h: string, i: number) => console.log(`${i + 1}. ${h}`));
    console.log("── 핵심 성향(앞부분) ──");
    console.log(ps.coreNature.slice(0, 200));
    console.log("── 반복 고민(앞부분) ──");
    console.log((ps.recurringWorry ?? "").slice(0, 180));
    console.log("── 직업·재물(앞부분) ──");
    console.log((ps.careerWealth ?? "").slice(0, 260));
  }
}
main();
