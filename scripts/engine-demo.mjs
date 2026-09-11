/**
 * engine-demo.mjs — 사주 엔진 계산 능력 시각적 시연
 * 실행: node scripts/engine-demo.mjs   (서버가 localhost:3000에서 떠 있어야 함)
 */
const BASE = "http://localhost:3000";

const A = { year: 1990, month: 5, day: 15, hour: 14, gender: "남" }; // 남자 예시
const B = { year: 1992, month: 11, day: 3, hour: 8, gender: "여" };  // 여자 예시

async function saju(input) {
  const r = await fetch(BASE + "/api/saju", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!r.ok) throw new Error("/api/saju " + r.status + " " + (await r.text()).slice(0, 200));
  return r.json();
}

function line(t = "") { console.log(t); }
function head(t) { line(); line("═".repeat(62)); line("  " + t); line("═".repeat(62)); }

const STEMS_KJ = { "갑":"甲","을":"乙","병":"丙","정":"丁","무":"戊","기":"己","경":"庚","신":"辛","임":"壬","계":"癸" };
const BRANCH_KJ = { "자":"子","축":"丑","인":"寅","묘":"卯","진":"辰","사":"巳","오":"午","미":"未","신":"申","유":"酉","술":"戌","해":"亥" };
const ganji = (p) => (STEMS_KJ[p.stem.han] ?? p.stem.han) + (BRANCH_KJ[p.branch.han] ?? p.branch.han);

const demo = await saju(A);
const s = demo.saju, y = demo.yongSin;

head("① 만세력 — 네 기둥 (四柱)");
const pillarNames = ["년주(祖業·16세 전)", "월주(부모·직업)", "일주(나·배우자)", "시주(자녀·말년)"];
const pillars = [s.yearPillar, s.monthPillar, s.dayPillar, s.hourPillar];
pillars.forEach((p, i) => {
  line(`  ${pillarNames[i].padEnd(16)} ${ganji(p)}   십성: ${s.tenGods?.[["year","month","day","hour"][i]]?.name ?? "-"}`);
});
line(`  일간(나의 본질): ${s.dayMaster?.han ?? ""} (${s.dayMaster?.element ?? ""})  강약: ${s.dayMaster?.strength ?? "-"}`);

head("② 오행 분포 (五行)");
const fe = s.fiveElements ?? demo.interpretation?.fiveElements;
if (fe) {
  const bar = (n) => "█".repeat(n) + "░".repeat(Math.max(0, 8 - n));
  for (const [k, v] of Object.entries(fe)) line(`  ${k}  ${bar(v.count ?? v)} ${v.count ?? v}개`);
} else line("  (advancedText 참조)");

head("③ 십신 관계 & 지장간");
line("  천간 관계: " + JSON.stringify(s.stemRelations ?? demo.stemRelations ?? {}).slice(0, 120));
line("  지지 관계: " + JSON.stringify(s.branchRelations ?? []).slice(0, 140));
if (s.hiddenStems) line("  지장간: " + pillars.map(p => (p.branch?.han ?? "") + ":" + (s.hiddenStems[p.branch.han]?.map(h => h.stem + h.tenGod).join("·") ?? "")).join("  ").slice(0, 150));

head("④ 용신 선정 (5법 중: " + y.method + ")");
line(`  용신: ${y.yongSin}(${y.yongSinHan ?? ""})  희신: ${(y.heeSin ?? []).join(",")}  기신: ${(y.giSin ?? []).join(",")}`);
line(`  근거: ${y.reason}`);

head("⑤ 격국 & 나음(納音)");
line("  격국: " + JSON.stringify(demo.gyeokGuk ?? {}).slice(0, 140));
line("  나음: " + JSON.stringify(demo.nayin ?? {}).slice(0, 120));

head("⑥ 대운 (10년 주기) — " + (s.majorLuck?.length ?? demo.yearlyLuck?.length ?? 0) + "구간");
const ml = s.majorLuck ?? [];
ml.slice(0, 8).forEach((d) => line(`  ${String(d.age ?? d.startAge ?? "").padStart(3)}세~  ${d.stem && d.branch ? ganji(d) : d.ganji ?? JSON.stringify(d).slice(0, 30)}  ${d.tenGod?.name ?? d.tenGod ?? ""}`));

head("⑦ 세운 (올해)");
(demo.yearlyLuck ?? []).slice(0, 3).forEach((yy) => line(`  ${yy.year}년  ${yy.stem?.han ?? ""}${yy.branch?.han ?? ""}  십성: ${yy.tenGod?.name ?? ""}`));

head("⑧ 궁합 계산 (남 1990-05-15 / 여 1992-11-03)");
const compatRes = await fetch(BASE + "/api/compat", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ a: A, b: B }),
});
if (compatRes.ok) {
  const c = await compatRes.json();
  const cs = c.saju ?? c.result ?? c;
  line("  점수: " + (c.score ?? cs.score ?? "?") + "점  등급: " + (c.grade ?? cs.grade ?? "?"));
  const fields = ["scoreDetail", "elements", "tenGods", "summary", "detail"];
  for (const f of fields) if (cs[f] || c[f]) line(`  ${f}: ${JSON.stringify(cs[f] ?? c[f]).slice(0, 160)}`);
  if (cs.top || c.top) line("  상세: " + JSON.stringify(cs.top ?? c.top).slice(0, 200));
} else {
  line("  /api/compat " + compatRes.status + " — " + (await compatRes.text()).slice(0, 160));
}

head("✅ 엔진 시연 완료 — /api/saju · /api/compat 라이브 결과");
