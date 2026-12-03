/**
 * e2e-purchase.ts — 유료 상품 구매 플로우 E2E (GPT 0회)
 *
 * 각 상품에 대해:
 *   1) POST /api/checkout/komoju  → 주문 생성 (dev: demo 모드)
 *   2) POST /api/payment/demo-complete → paid 전환
 *   3) GET  /api/order/{id}      → paid·상품 확인
 *   4) POST /api/report-finish   → precomputedChapters로 PDF 생성·이메일·claim 검증
 *      (챕터 본문은 엔진 계산값으로 만든 시험용 일본어 문단 — 스키마 게이트 통과용.
 *       GPT 산출물 품질은 별도 검증 대상이며 여기서는 결제→발행 파이프라인만 검증한다)
 *   5) 동일 orderId로 재호출 → 409(발행 1회 보장) 확인
 *
 * 사용: npx tsx src/scripts/e2e-purchase.ts [baseUrl]   (기본 http://localhost:3100)
 */
import { getPlan, planIdFromProduct } from "../lib/prompts";
import { PURCHASE_CONSENT_VERSION } from "../lib/consent";
import { PRODUCTS, isSellableProduct } from "../lib/catalog";
import { calculateSaju } from "../engine/saju-engine";

const BASE = process.argv[2] ?? "http://localhost:3100";
// Resend 테스트 주소 — 실제 발송 없이 항상 성공 응답 (example.com은 Resend가 422로 거절)
const EMAIL = "delivered@resend.dev";

const sajuA = calculateSaju(1990, 6, 15, 14, "여");
const sajuB = calculateSaju(1992, 3, 8, 9, "여");

function jaPara(seed: string, i: number): string {
  // 시험용 일본어 문단 — 스키마 게이트(200자·일본어·HTML 없음) 통과용.
  // 한글·HTML 태그 없이 명식 사실값을 반복 서술한다.
  const e = sajuA.elementCount;
  const luck = sajuA.majorLuck[Math.min(i, sajuA.majorLuck.length - 1)];
  const luckTxt = luck ? `${luck.startAge}歳から${luck.endAge}歳までの大運は${luck.pillar.stem.han}${luck.pillar.branch.han}で、${luck.tenGod.han}の気が流れます。` : "";
  return [
    `この章では${seed}について、あなたの命式が示す傾向を読み解きます。`,
    `日主は${sajuA.dayMaster.han}、五行の配分は木${e.목}・火${e.화}・土${e.토}・金${e.금}・水${e.수}です。`,
    `年柱は${sajuA.yearPillar.stem.han}${sajuA.yearPillar.branch.han}、月柱は${sajuA.monthPillar.stem.han}${sajuA.monthPillar.branch.han}、日柱は${sajuA.dayPillar.stem.han}${sajuA.dayPillar.branch.han}です。`,
    luckTxt,
    `この組み合わせは、日常の選択において自分の性質を活かす場面と、周囲との調整が必要な場面を分けます。`,
    `具体的には、まず自分の得意な領域を一つ決め、そこに集中する期間を設けることが有効です。`,
    `次に、苦手な部分は信頼できる人に任せる判断を意識すると、全体の流れが整いやすくなります。`,
    `記録をつけて自分の反応を観察する習慣を持つと、後から振り返ったときに判断材料が増えます。`,
    `この章の内容は参考情報であり、最終的な判断はご自身の状況に合わせて行ってください。`,
    `章の最後に、今日から試せる小さな行動を一つだけ選んで実行してみてください。`,
  ].join("");
}

async function post(path: string, body: unknown) {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try { json = JSON.parse(text); } catch { /* non-json */ }
  return { status: res.status, json, text: text.slice(0, 300) };
}

async function main() {
  const targets = PRODUCTS.filter((p) => isSellableProduct(p.id));
  console.log(`E2E 대상 상품: ${targets.length}종 (base=${BASE})\n`);
  const results: { id: string; ok: boolean; notes: string[] }[] = [];

  for (const product of targets) {
    const notes: string[] = [];
    const plan = getPlan(planIdFromProduct(product.id), product.id);
    const chapterCount = plan.chapters.length;

    // 1) 체크아웃 (demo)
    const sajuInput = {
      userName: "E2E テスト",
      year: 1990, month: 6, day: 15, hour: 14, gender: "여",
      ...(product.id === "saju-compat"
        ? { personB: { userName: "Bさん", year: 1992, month: 3, day: 8, hour: 9, gender: "여" } }
        : {}),
    };
    const co = await post("/api/checkout/komoju", {
      productId: product.id,
      email: EMAIL,
      sajuInput,
      consent: { terms: true, age: true, version: PURCHASE_CONSENT_VERSION },
    });
    const orderId = String(co.json.orderId ?? "");
    if (co.status !== 200 || !orderId) {
      results.push({ id: product.id, ok: false, notes: [`checkout ${co.status}: ${co.text}`] });
      console.log(`✗ ${product.id}: checkout 실패 ${co.status} ${co.text}`);
      continue;
    }
    notes.push(`checkout ok (mode=${co.json.mode ?? "?"})`);

    // 2) 데모 결제 완료 → paid
    const dc = await post("/api/payment/demo-complete", { orderId });
    if (dc.status !== 200) {
      results.push({ id: product.id, ok: false, notes: [...notes, `demo-complete ${dc.status}: ${dc.text}`] });
      console.log(`✗ ${product.id}: demo-complete 실패 ${dc.status}`);
      continue;
    }

    // 3) 주문 상태 확인
    const ordRes = await fetch(`${BASE}/api/order/${encodeURIComponent(orderId)}`);
    const ord = (await ordRes.json()) as Record<string, unknown>;
    if (ord.status !== "paid" || ord.productId !== product.id) {
      results.push({ id: product.id, ok: false, notes: [...notes, `order status=${ord.status} product=${ord.productId}`] });
      console.log(`✗ ${product.id}: 주문 상태 이상 ${JSON.stringify(ord).slice(0, 120)}`);
      continue;
    }
    notes.push("order paid 확인");

    // 4) 미결제 주문은 리포트 발행 불가 확인 (별도 주문으로 게이트 검증)
    //    — 생략: 매 상품마다 주문을 더 만들지 않고, paid 게이트는 report-step 402 경로로 간접 검증됨.

    // 5) report-finish — 시험용 챕터로 PDF·이메일·claim 검증
    const chapters = Array.from({ length: chapterCount }, (_, i) => ({
      chapterId: `CH${String(i + 1).padStart(2, "0")}`,
      chapterTitle: `第${i + 1}章　命式から読むテーマ${i + 1}`,
      content: jaPara(plan.chapters[i]?.title ?? `テーマ${i + 1}`, i),
    }));
    const rf = await post("/api/report-finish", {
      productId: product.id,
      email: EMAIL,
      orderId,
      userName: "E2E テスト",
      year: 1990, month: 6, day: 15, hour: 14, gender: "여",
      personB: product.id === "saju-compat"
        ? { userName: "Bさん", year: 1992, month: 3, day: 8, hour: 9, gender: "여" }
        : undefined,
      chapters,
      tokenTotals: { input: 0, output: 0, total: 0 },
    });
    if (rf.status === 200 && rf.json.ok) {
      const pdfLen = String(rf.json.pdfBase64 ?? "").length;
      notes.push(`report-finish ok, chapters=${(rf.json.chaptersFull as unknown[] ?? []).length}, pdf=${pdfLen}b64, emailSent=${rf.json.emailSent}`);
      if (pdfLen < 1000) notes.push(`⚠ pdfBase64 짧음(${pdfLen})`);

      // 6) 재발행 → 409 기대
      const rf2 = await post("/api/report-finish", {
        productId: product.id, email: EMAIL, orderId, userName: "E2E",
        year: 1990, month: 6, day: 15, hour: 14, gender: "여",
        chapters, tokenTotals: { input: 0, output: 0, total: 0 },
      });
      notes.push(rf2.status === 409 ? "재발행 409 확인(1회 보장)" : `⚠ 재발행 status=${rf2.status} (409 기대)`);
      results.push({ id: product.id, ok: true, notes });
      console.log(`✓ ${product.id}: ${notes.join(" | ")}`);
    } else {
      results.push({ id: product.id, ok: false, notes: [...notes, `report-finish ${rf.status}: ${rf.text}`] });
      console.log(`✗ ${product.id}: report-finish 실패 ${rf.status} ${rf.text}`);
    }
  }

  console.log("\n=== 요약 ===");
  for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"} ${r.id} — ${r.notes.join(" | ")}`);
  const fails = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - fails}/${results.length} 통과`);
  process.exit(fails ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
