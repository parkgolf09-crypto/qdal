import { NextRequest, NextResponse } from "next/server";
import { calculateSaju, calcYearlyLuckRange } from "@/engine/saju-engine";
import { calculateZiwei } from "@/engine/ziwei-engine";
import { formatSajuJa } from "@/lib/manseryeok-ja";
import { selectYongSin, judgeDayMasterStrength } from "@/engine/yong-sin-calculator";
import {
  planIdFromProduct,
  getPlan,
  toSajuDataBlock,
  toCompatComparison,
  buildMonthCalendar,
  buildYearCalendar,
  type PlanId,
  type YearlyLuckItem,
  type SajuDataBlock,
  type CompatDataBlock,
} from "@/lib/prompts";
import { generateFullReport } from "@/lib/gpt-service";
import { generateReportPdf } from "@/lib/report-pdf";
import { sendReportEmail, mailerConfigured } from "@/lib/mailer";
import { saveCustomerEmail, saveOrderRecord } from "@/lib/supabase";
import { findProduct, TEMPLATE } from "@/lib/catalog";
import { getOrder, claimIssuance } from "@/lib/orders";
import { SAJU_ENGINE_VERSION } from "@/engine/saju-engine";
import { estimateAiCost, modelForProduct, PRICE_TABLE_VERSION } from "@/lib/ai-costs";
import { ZIWEI_ENGINE_VERSION } from "@/engine/ziwei-engine";
import type { SajuResult } from "@/engine/saju-engine";
import type { CompatibilityResult } from "@/engine/compatibility-calculator";
import { calculateFullCompatibility } from "@/engine/compatibility-calculator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * POST /api/report-pdf — 결제 후 리포트 PDF 발행 라우트
 *
 * 흐름: productId → plan 자동 매칭 → 고품질 20~24챕터 해석 생성(gpt-service)
 *      → 상품별 템플릿 표지를 첫 장에 넣은 PDF 생성 → 이메일 발송 + base64 반환
 *
 * body: { productId, year, month, day, hour|null, gender, userName, email, orderId?,
 *         targetYear?, targetMonth?, personB? }
 *  또는 (레거시 호환): { productId, saju, yongSin, yearlyLuck, gender, ... }
 */
function err(msg: string, status = 400) {
  return NextResponse.json({ error: msg }, { status });
}

export async function POST(req: NextRequest) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return err("OPENAI_API_KEY 미설정", 503);

  // catch 블록의 실패 기록(saveOrderRecord)에서도 쓰이므로 try 밖에서 선언한다.
  let productId = "saju-light";
  let email = "";
  let orderId = "";
  let productName = "四柱推命鑑定";
  let planId: PlanId = "light";
  let orderMethod = "komoju"; // catch 블록 실패 기록용 (try 안의 paidOrder는 스코프 밖)

  try {
    const body = await req.json();
    productId = typeof body.productId === "string" ? body.productId : "saju-light";
    let userName = typeof body.userName === "string" ? body.userName.trim().slice(0, 40) : "";
    email = typeof body.email === "string" ? body.email.trim() : "";
    orderId = typeof body.orderId === "string" ? body.orderId : "";
    if (!email) return err("メールアドレスが必要です（解説レポートをメールで送信します）");

    // ── 결제 게이트: paid가 확인된 주문에만 PDF 생성·이메일 발송을 허용한다 (2026-09-14) ──
    // 미결제·실패·취소 주문과 orderId 없는 구형 클라이언트는 일절 발행하지 않는다.
    const IS_PROD = process.env.VERCEL_ENV === "production" || process.env.NODE_ENV === "production";
    if (!orderId) {
      return err(
        IS_PROD
          ? "ご注文情報が確認できません。決済完了ページからもう一度お試しください。"
          : "orderId 필요（결제 후 발행 대상）",
        403
      );
    }
    const paidOrder = await getOrder(orderId);
    if (!paidOrder || paidOrder.status !== "paid") {
      // 미결제/미확인 주문 — 무료 리포트 유출 차단. 원인은 서버 로그에만 기록.
      console.warn(`[report-pdf] blocked unpaid/unknown order ${orderId} (status=${paidOrder?.status ?? "none"})`);
      return err(
        "決済が完了していないため、レポートを発行できません。決済をお済みください。",
        402
      );
    }
    orderMethod = paidOrder.method;
    // ── 발행 1회 보장: 같은 주문으로 PDF·이메일 중복 발행 방지 (조건부 DB 갱신) ──
    const claim = await claimIssuance(orderId);
    if (!claim.claimed) {
      console.warn(`[report-pdf] duplicate issuance blocked for ${orderId} (already issued)`);
      return err("この注文のレポートはすでに発行済みです。メールボックスをご確認ください。", 409);
    }
    if (claim.degraded) {
      // issued_at 컬럼 미생성 등 — paid 게이트는 유지된 상태에서 발행 허용 (마이그레이션 권고 로그)
      console.warn(`[report-pdf] issuance claim degraded for ${orderId}: ${claim.degraded}`);
    }

    planId = planIdFromProduct(productId);
    const planDef = getPlan(planId);
    const product = findProduct(productId);
    productName = product?.name ?? "四柱推命鑑定";

    // ── 0) 이메일 먼저 저장 (리포트 성공 여부와 무관) ──
    const emailSave = await saveCustomerEmail(email, `report:${productId}:${orderId}`);

    // 재방문 고객 복구: 체크아웃에 저장된 표시명(세션 만료 시에도 표지 유지). 요청값이 항상 우선.
    if (!userName && paidOrder.sajuInput?.userName) {
      userName = paidOrder.sajuInput.userName.trim().slice(0, 40);
    }

    // ── 1) 사주 데이터 확보: 직접 입력(year/month/day) 또는 레거시 saju 페이로드 ──
    let saju: SajuResult;
    let gender: "남" | "여";
    let targetYear = body.targetYear ? Number(body.targetYear) : new Date().getFullYear();
    let targetMonth = body.targetMonth ? Number(body.targetMonth) : new Date().getMonth() + 1;

    if (body.year && body.month && body.day) {
      gender = body.gender === "여" ? "여" : "남";
      const hour = body.hour === null || body.hour === undefined || body.hour === "" ? null : Number(body.hour);
      saju = calculateSaju(Number(body.year), Number(body.month), Number(body.day), hour, gender);
    } else if (body.saju) {
      // 레거시: 클라이언트가 계산된 saju 페이로드를 전달.
      // 단, 현재 엔진 버전이 아니면(=2026-09 월주·절기·지장간 수정 이전) 오염 데이터이므로 재계산한다.
      const legacy = body.saju as SajuResult;
      gender = body.gender === "여" ? "여" : "남";
      if (legacy.engineVersion === SAJU_ENGINE_VERSION) {
        saju = legacy;
      } else {
        const inY = legacy.solarDate?.year ?? legacy.lunarDate.year;
        const inM = legacy.solarDate?.month ?? legacy.lunarDate.month;
        const inD = legacy.solarDate?.day ?? legacy.lunarDate.day;
        console.warn(
          `[report-pdf] 엔진 v${SAJU_ENGINE_VERSION} 이전 사주 페이로드 감지 — 재계산 (v${legacy.engineVersion ?? "무표기"})`
        );
        saju = calculateSaju(inY, inM, inD, legacy.hourPillar ? 12 : null, gender);
      }
    } else {
      return err("生年月日データがありません（year/month/day または saju）");
    }

    // ── 2) 용신/강약 계산 (레거시 yongSin이 있으면 재계산 생략) ──
    const input = { yearPillar: saju.yearPillar, monthPillar: saju.monthPillar, dayPillar: saju.dayPillar, hourPillar: saju.hourPillar, gender };
    const yongSin = body.yongSin ?? selectYongSin(input);
    const strength = judgeDayMasterStrength(input);

    // ── 3) 데이터 블록 조립 ──
    const yearlyLuck = calcYearlyLuckRange(targetYear - 1, targetYear + 2, saju.dayMaster.index);
    const yearlyLuckItems: YearlyLuckItem[] = yearlyLuck.map((y) => ({
      year: y.year,
      stem: { han: y.stem.han },
      branch: { han: y.branch.han },
      tenGod: { name: y.tenGod.name },
      twelveStage: { stage: y.twelveStage.stage, han: y.twelveStage.han },
    }));

    let data: SajuDataBlock | CompatDataBlock;
    let pillarsText = "";
    let birthText = "";
    let detailText = "";

    if (planDef.needsCompat) {
      const pb = body.personB as { year: number; month: number; day: number; hour: number | null; gender: "남" | "여" } | undefined;
      if (!pb) return err("相性鑑定には personB（相手の生年月日）が必要です");
      const genderB = pb.gender === "여" ? "여" as const : "남" as const;
      const sajuB = calculateSaju(pb.year, pb.month, pb.day, pb.hour ?? null, genderB);
      const inputB = { yearPillar: sajuB.yearPillar, monthPillar: sajuB.monthPillar, dayPillar: sajuB.dayPillar, hourPillar: sajuB.hourPillar, gender: genderB };
      const yongSinB = selectYongSin(inputB);
      const now = new Date();
      const ageA = now.getFullYear() - saju.lunarDate.year;
      const ageB = now.getFullYear() - sajuB.lunarDate.year;
      const compat: CompatibilityResult = calculateFullCompatibility(
        input, inputB, yongSin, yongSinB,
        saju.gyeokGuk?.name ?? null, sajuB.gyeokGuk?.name ?? null,
        saju.majorLuck.map((d) => ({ pillar: d.pillar, startAge: d.startAge, endAge: d.endAge })),
        sajuB.majorLuck.map((d) => ({ pillar: d.pillar, startAge: d.startAge, endAge: d.endAge })),
        ageA, ageB, "연애"
      );
      const blockA = toSajuDataBlock(saju, yongSin, strength, { year: body.year ?? saju.lunarDate.year, month: body.month ?? saju.lunarDate.month, day: body.day ?? saju.lunarDate.day, hour: body.hour ?? null, gender }, { yearlyLuck: yearlyLuckItems });
      const blockB = toSajuDataBlock(sajuB, yongSinB, null, { year: pb.year, month: pb.month, day: pb.day, hour: pb.hour ?? null, gender: genderB }, { yearlyLuck: [] });
      data = {
        person1: { ...blockA, label: "Aさん" },
        person2: { ...blockB, label: "Bさん" },
        comparison: toCompatComparison(compat, saju, sajuB),
        engine: {
          score: compat.totalScore,
          ratio: compat.ratio,
          grade: compat.grade,
          strengths: compat.strengths,
          weaknesses: compat.weaknesses,
          advice: compat.advice,
        },
      };
      const p = (s: SajuResult) => [s.yearPillar, s.monthPillar, s.dayPillar, s.hourPillar].map((x) => x ? `${x.stem.han}${x.branch.han}` : "----").join(" ");
      pillarsText = `A: ${p(saju)}\nB: ${p(sajuB)}`;
      birthText = `A: ${saju.lunarDate.year}.${saju.lunarDate.month}.${saju.lunarDate.day} / B: ${sajuB.lunarDate.year}.${sajuB.lunarDate.month}.${sajuB.lunarDate.day}`;
    } else {
      const extras: { yearlyLuck: YearlyLuckItem[]; monthCalendar?: ReturnType<typeof buildMonthCalendar>; yearCalendar?: ReturnType<typeof buildYearCalendar> } = {
        yearlyLuck: yearlyLuckItems,
      };
      if (planDef.needsMonthCalendar) {
        extras.monthCalendar = buildMonthCalendar(targetYear, targetMonth, saju.dayMaster.index, saju.dayMaster.han);
      }
      if (planDef.needsYearCalendar) {
        extras.yearCalendar = buildYearCalendar(targetYear, saju.dayMaster.index);
      }
      data = toSajuDataBlock(
        saju, yongSin, strength,
        { year: body.year ?? saju.lunarDate.year, month: body.month ?? saju.lunarDate.month, day: body.day ?? saju.lunarDate.day, hour: body.hour ?? null, gender },
        extras
      );
      const line = (label: string, p: typeof saju.yearPillar) => `${label}: ${p.stem.han}${p.branch.han}　${p.stem.kor}${p.branch.kor}`;
      pillarsText = [
        line("年柱", saju.yearPillar),
        line("月柱", saju.monthPillar),
        line("日柱", saju.dayPillar),
        saju.hourPillar ? line("時柱", saju.hourPillar) : "時柱: （時間不明）",
        "",
        `日干: ${data.dayMaster.stem}`,
        `用神: ${data.yongSin?.element ?? "-"}　格局: ${data.gyeokGuk?.name ?? "特別格なし"}`,
        `五行: ${data.elementBalance.distribution.map((d) => `${d.element}${d.count}`).join(" ")}`,
      ].join("\n");
      const solar = saju.solarDate ?? saju.lunarDate;
      birthText = `${solar.year}年${solar.month}月${solar.day}日生まれ${gender === "남" ? "男性" : "女性"}（旧暦 ${saju.lunarDate.year}.${saju.lunarDate.month}.${saju.lunarDate.day}）`;
      // 계산엔진 검증 버전 명기 — 2026-09 이전 오류(월주·절기·지장간) 수정판임을 보증
      pillarsText += `\n計算エンジン検証版 v${SAJU_ENGINE_VERSION}（2026年9月改訂：月柱・節気・蔵干の精度修正済み）`;
      if (orderId) {
        // 결제 후 자동 열람 시 주문번호로 "수정 전 생성 리포트"와 구분할 수 있게 한다
        pillarsText += `\n受注番号: ${orderId}`;
      }

      // ── 만세력 상세（命式データ＋読み方＋注意事項＋紫微斗数）— PDF 명식 다음 장에 삽입 ──
      // 서버에서 최신 엔진으로 재계산한 값 기준이므로 화면·API·PDF가 항상 동일 데이터가 된다.
      const ziwei = calculateZiwei(
        saju.solarDate?.year ?? saju.lunarDate.year,
        saju.solarDate?.month ?? saju.lunarDate.month,
        saju.solarDate?.day ?? saju.lunarDate.day,
        saju.hourPillar ? (body.hour === null || body.hour === undefined || body.hour === "" ? 12 : Number(body.hour)) : null,
        gender,
      );
      detailText = formatSajuJa(saju, { gender, ziwei });
    }

    // ── 4) 고품질 챕터 생성 (신규 프롬프트 시스템) ──
    const report = await generateFullReport({
      apiKey,
      planId,
      data,
      userName,
      onProgress: (done, total, title) => console.log(`[report-pdf] ${done}/${total} ${title}`),
    });

    // ── 4.5) 출력 스키마 검증 게이트 — 잘못된 출력은 PDF·이메일로 절대 발행하지 않는다 ──
    // (item 18: Zod 대신 의존성 없는 구조 검증. gpt-service 내부 QC와 이중 방어)
    const expectedChapters = planDef.chapters.length;
    const schemaErrors: string[] = [];
    if (report.chapters.length !== expectedChapters) {
      schemaErrors.push(`챕터 수 불일치 (기대 ${expectedChapters}, 실제 ${report.chapters.length})`);
    }
    for (const c of report.chapters) {
      if (!c.chapterId || !c.chapterTitle || !c.content || c.content.trim().length < 200) {
        schemaErrors.push(`빈/미달 챕터: ${c.chapterId ?? "(id없음)"}`);
      } else if (/[가-힣]/.test(c.content)) {
        schemaErrors.push(`한글 포함 챕터: ${c.chapterId}`);
      }
    }
    if (schemaErrors.length > 0) {
      throw new Error(`OUTPUT_SCHEMA_INVALID: ${schemaErrors.slice(0, 3).join(", ")}`);
    }

    // ── 5) PDF 생성: 상품별 템플릿 표지를 첫 장에 삽입 ──
    // 웹표시용 경로(/templates/xxx.webp) 그대로 전달 — PDF 쪽에서 .jpg/.png를 자동 선택
    const templatePath = product ? TEMPLATE(product.template) : "";
    const pdf = await generateReportPdf({
      userName,
      productName,
      templatePngPath: templatePath,
      chapters: report.chapters.map((c) => ({ id: c.chapterId, title: c.chapterTitle, content: c.content })),
      pillarsText,
      birthText,
      detailText,
    });

    // ── 6) 이메일 발송 ──
    const mail = await sendReportEmail({ to: email, userName, productName, pdf, orderId });

    // ── 6.5) 주문 기록 저장 (Supabase orders 테이블 — 테이블이 없으면 건너뜀) ──
    // 실제 PDF 페이지 수를 pdf-lib로 집계하고, 토큰·비용·이메일 상태까지 함께 기록한다.
    let pdfPages = 0;
    try {
      const { PDFDocument } = await import("pdf-lib");
      pdfPages = (await PDFDocument.load(pdf)).getPageCount();
    } catch { /* 페이지 수 집계 실패는 발행을 막지 않음 */ }
    const cost = estimateAiCost(report.inputTokens, report.outputTokens, modelForProduct(productId));
    const orderSave = orderId
      ? await saveOrderRecord({
          orderId,
          productId,
          productName,
          email,
          birthDate: `${(saju.solarDate ?? saju.lunarDate).year}-${String((saju.solarDate ?? saju.lunarDate).month).padStart(2, "0")}-${String((saju.solarDate ?? saju.lunarDate).day).padStart(2, "0")}`,
          birthHour: saju.hourPillar ? Number(body.hour ?? 12) : null,
          gender,
          pillars: `${saju.yearPillar.stem.han}${saju.yearPillar.branch.han} ${saju.monthPillar.stem.han}${saju.monthPillar.branch.han} ${saju.dayPillar.stem.han}${saju.dayPillar.branch.han}${saju.hourPillar ? ` ${saju.hourPillar.stem.han}${saju.hourPillar.branch.han}` : ""}`,
          gyeokGuk: saju.gyeokGuk?.name ?? null,
          engineVersion: SAJU_ENGINE_VERSION,
          tier: planId,
          paymentProvider: paidOrder.method,
          paymentStatus: "paid",
          reportStatus: "completed",
          promptVersion: PRICE_TABLE_VERSION,
          ziweiEngineVersion: String(ZIWEI_ENGINE_VERSION),
          inputTokens: cost.inputTokens,
          outputTokens: cost.outputTokens,
          estimatedAiCost: cost.aiCostUsd,
          pdfPages,
          pdfBytes: pdf.length,
          emailStatus: mail.sent ? "sent" : "failed",
          errorMessage: null,
        })
      : { saved: false, reason: "orderId 없음" };

    return NextResponse.json({
      ok: true,
      planId,
      planName: report.planName,
      chapterCount: report.chapters.length,
      emailSaved: emailSave.saved,
      emailSaveReason: emailSave.reason,
      emailSent: mail.sent,
      emailReason: mail.reason,
      // 토큰·비용 정보는 고객 응답에 노출하지 않고 Supabase orders 기록으로만 관리 (운영 전용)
      engineVersion: SAJU_ENGINE_VERSION,
      orderSaved: orderSave.saved,
      orderSaveReason: orderSave.reason,
      chapters: report.chapters.map((r) => ({ id: r.chapterId, title: r.chapterTitle, chars: r.content.length })),
      // 결제 후 화면에서 즉시 열람할 수 있도록 전체 본문도 반환
      chaptersFull: report.chapters.map((r) => ({ chapterId: r.chapterId, chapterTitle: r.chapterTitle, content: r.content })),
      pdfBase64: Buffer.from(pdf).toString("base64"),
    });
  } catch (e: unknown) {
    const raw = e instanceof Error ? e.message : "リポート生成エラー";
    // 고객에게는 일본어 안내만 노출. 기술적 상세는 서버 로그에만 기록.
    let msg = "現在レポートを作成できない状態です。しばらくしてからもう一度お試しください。";
    if (raw.includes("429") || raw.toLowerCase().includes("no credits") || raw.includes("insufficient_quota")) {
      msg = "大変申し訳ございません。現在鑑定文の生成環境が混み合っております。時間をおいてもう一度お試しください。";
    } else if (raw.includes("401")) {
      msg = "大変申し訳ございません。鑑定システムの設定に問題があります。運営までお問い合わせください。";
    }
    console.error("[report-pdf] raw error:", raw);
    console.error("[report-pdf]", e);

    // ── 실패 기록: 결제 완료와 리포트 발행을 혼동하지 않도록 report_status=failed 저장 ──
    // orderId·productId·planId는 이 시점까지 계산된 변수만 안전하게 사용한다.
    try {
      if (orderId) {
        await saveOrderRecord({
          orderId,
          productId,
          productName,
          email,
          birthDate: "",
          birthHour: null,
          gender: "",
          pillars: "",
          gyeokGuk: null,
          engineVersion: SAJU_ENGINE_VERSION,
          tier: planId,
          paymentProvider: orderMethod,
          paymentStatus: "paid",
          reportStatus: "failed",
          promptVersion: PRICE_TABLE_VERSION,
          emailStatus: mailerConfigured() ? "failed" : "skipped",
          errorMessage: raw.slice(0, 400),
        });
      }
    } catch { /* 실패 기록 자체의 오류는 무시 (원래 오류를 우선 반환) */ }

    return err(msg, 502);
  }
}
