/**
 * report-pipeline.ts — 리포트 발행 파이프라인 공유 엔진 (2026-09-15)
 *
 * /api/report-pdf의 본체를 추출해 동기 요청과 백그라운드 실행 양쪽에서 재사용한다.
 *
 * 프라이버시 설계 (2026-09-15 — "주문서 내용은 저장하지 않는다" 원칙):
 *   - 생년월일·사주·기둥·격국·이름·해석문은 DB에 저장하지 않는다.
 *   - DB에 남는 것: 이메일(customer_emails) + 주문 메타데이터(payment_orders, public.orders)
 *   - public.orders의 birth_date/birth_hour/pillars/gyeok_guk 컬럼은 코드에서 항상 NULL로 기록.
 *     (기존 레코드 정리 + 컬럼 드롭은 supabase-migration-report-pipeline.sql 참고)
 */
import { calculateSaju, calcYearlyLuckRange } from "@/engine/saju-engine";
import { selectYongSin, judgeDayMasterStrength } from "@/engine/yong-sin-calculator";
import { formatSajuJa } from "@/lib/manseryeok-ja";
import { calculateZiwei } from "@/engine/ziwei-engine";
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

export interface RunReportIssuanceInput {
  apiKey: string;
  productId: string;
  email: string;
  orderId: string;
  userName: string;
  year: number | null;
  month: number | null;
  day: number | null;
  hour: number | null;
  gender: "남" | "여";
  personB?: { year: number; month: number; day: number; hour: number | null; gender: "남" | "여" } | null;
  targetYear?: number | null;
  targetMonth?: number | null;
  /** 클라이언트가 전달한 계산済 페이로드(레거시 호환) — 엔진 버전 검증 후 재계산 */
  saju?: SajuResult | null;
  /** 백그라운드 실행 여부 — 페이로드 반환을 생략하고 요약만 기록 */
  background?: boolean;
}

export interface ReportIssuanceResult {
  ok: true;
  planId: PlanId;
  planName: string;
  chapterCount: number;
  emailSaved: boolean;
  emailSaveReason?: string;
  emailSent: boolean;
  emailReason?: string;
  orderSaved: boolean;
  orderSaveReason?: string;
  engineVersion: number;
  /** 동기 호출자용 전체 본문 + PDF (background 실행 시 빈 배열/빈 문자열) */
  chapters: { id: string; title: string; chars: number }[];
  chaptersFull: { chapterId: string; chapterTitle: string; content: string }[];
  pdfBase64: string;
  background?: boolean;
}

export type ReportIssuanceOutcome =
  | ReportIssuanceResult
  | { ok: false; error: string; status: number; emailFailReason?: string };

/**
 * 결제 게이트(paid) → 1회 발행 claim → 사주 계산 → 챕터 생성 → PDF → 이메일 → 기록.
 * 동기/백그라운드 어느 경로로 와도 게이트와 claim은 동일하게 적용된다 (우회 불가).
 */
export async function runReportIssuance(input: RunReportIssuanceInput): Promise<ReportIssuanceOutcome> {
  const tag = `[report-pipeline]${input.background ? "[bg]" : ""}`;
  const apiKey = input.apiKey;
  if (!apiKey) return { ok: false, error: "OPENAI_API_KEY 미설정", status: 503 };

  const productId = input.productId;
  const email = input.email;
  const orderId = input.orderId;
  let userName = (input.userName ?? "").trim().slice(0, 40);
  let productName = "四柱推命鑑定";
  let planId: PlanId = "light";
  let orderMethod = "komoju";
  let emailFailReason: string | undefined;
  // 주문서 내용 미저장 원칙: 아래 4개는 항상 NULL/빈값으로만 기록된다 (할당하지 않음).
  const birthDateOut = "";
  const birthHourOut: number | null = null;
  const pillarsOut = "";
  const gyeokGukOut: string | null = null;
  let genderOut: "남" | "여" = "남";

  try {
    // ── 결제 게이트: paid 주문에만 발행 허용 (미결제·실패·취소 무료 발행 차단) ──
    const paidOrder = await getOrder(orderId);
    if (!paidOrder || paidOrder.status !== "paid") {
      console.warn(`${tag} blocked unpaid/unknown order ${orderId} (status=${paidOrder?.status ?? "none"})`);
      return {
        ok: false,
        error: "決済が完了していないため、レポートを発行できません。決済をお済みください。",
        status: 402,
      };
    }
    orderMethod = paidOrder.method;

    // ── 발행 완료 여부 확인(peek, 2026-09-15 수정) ──
    // 이전 설계는 생성 "전"에 claim을 잡아, 백그라운드 프로세스가 강제 종료되면
    // claim만 남고 이메일은 없는 "유령 발행"이 생겼다(실제 장애로 확인).
    // 지금은 이메일 발송 성공 "후"에 claim하며, 여기서는 최근 발행 이력만 확인한다.
    if (paidOrder.issuedAt) {
      const staleCutMs = Date.now() - 30 * 60 * 1000;
      if (new Date(paidOrder.issuedAt).getTime() > staleCutMs) {
        console.warn(`${tag} order ${orderId} already issued at ${paidOrder.issuedAt} — blocking reissue`);
        return {
          ok: false,
          error: "この注文のレポートはすでに発行済みです。メールボックスをご確認ください。",
          status: 409,
        };
      }
      console.warn(`${tag} stale claim on ${orderId} (${paidOrder.issuedAt}) — allowing reissue`);
    }

    planId = planIdFromProduct(productId);
    const planDef = getPlan(planId);
    const product = findProduct(productId);
    productName = product?.name ?? "四柱推命鑑定";

    // ── 0) 이메일 저장 (리포트 성공 여부와 무관하게 먼저) ──
    const emailSave = await saveCustomerEmail(email, `report:${productId}:${orderId}`);

    // (2026-09-15) 주문서 내용 미저장 원칙에 따라 주문 행의 표시명 폴백은 제거되었다.
    // 표지 이름은 발행 요청(delivery 페이지 폼)에서만 받는다.

    // ── 1) 사주 데이터 확보: 직접 입력 or 레거시 페이로드(엔진 버전 검증 후 재계산) ──
    let saju: SajuResult;
    let gender: "남" | "여";
    const targetYear = input.targetYear ? Number(input.targetYear) : new Date().getFullYear();
    const targetMonth = input.targetMonth ? Number(input.targetMonth) : new Date().getMonth() + 1;

    if (input.year && input.month && input.day) {
      gender = input.gender === "여" ? "여" : "남";
      saju = calculateSaju(Number(input.year), Number(input.month), Number(input.day), input.hour ?? null, gender);
    } else if (input.saju) {
      const legacy = input.saju;
      gender = input.gender === "여" ? "여" : "남";
      if (legacy.engineVersion === SAJU_ENGINE_VERSION) {
        saju = legacy;
      } else {
        const inY = legacy.solarDate?.year ?? legacy.lunarDate.year;
        const inM = legacy.solarDate?.month ?? legacy.lunarDate.month;
        const inD = legacy.solarDate?.day ?? legacy.lunarDate.day;
        console.warn(`${tag} 엔진 v${SAJU_ENGINE_VERSION} 이전 사주 페이로드 감지 — 재계산 (v${legacy.engineVersion ?? "무표기"})`);
        saju = calculateSaju(inY, inM, inD, legacy.hourPillar ? 12 : null, gender);
      }
    } else {
      return { ok: false, error: "生年月日データがありません（year/month/day または saju）", status: 400 };
    }
    genderOut = gender;

    // ── 2) 용신/강약 — 항상 서버 최신 엔진으로 재계산 (클라이언트 값 신뢰 안 함) ──
    const pillarInput = {
      yearPillar: saju.yearPillar,
      monthPillar: saju.monthPillar,
      dayPillar: saju.dayPillar,
      hourPillar: saju.hourPillar,
      gender,
    };
    const yongSin = selectYongSin(pillarInput);
    const strength = judgeDayMasterStrength(pillarInput);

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
      const pb = input.personB ?? null;
      if (!pb) return { ok: false, error: "相性鑑定には personB（相手の生年月日）が必要です", status: 400 };
      const genderB = pb.gender === "여" ? ("여" as const) : ("남" as const);
      const sajuB = calculateSaju(pb.year, pb.month, pb.day, pb.hour ?? null, genderB);
      const inputB = {
        yearPillar: sajuB.yearPillar,
        monthPillar: sajuB.monthPillar,
        dayPillar: sajuB.dayPillar,
        hourPillar: sajuB.hourPillar,
        gender: genderB,
      };
      const yongSinB = selectYongSin(inputB);
      const now = new Date();
      const ageA = now.getFullYear() - saju.lunarDate.year;
      const ageB = now.getFullYear() - sajuB.lunarDate.year;
      const compat: CompatibilityResult = calculateFullCompatibility(
        pillarInput, inputB, yongSin, yongSinB,
        saju.gyeokGuk?.name ?? null, sajuB.gyeokGuk?.name ?? null,
        saju.majorLuck.map((d) => ({ pillar: d.pillar, startAge: d.startAge, endAge: d.endAge })),
        sajuB.majorLuck.map((d) => ({ pillar: d.pillar, startAge: d.startAge, endAge: d.endAge })),
        ageA, ageB, "연애"
      );
      const blockA = toSajuDataBlock(
        saju, yongSin, strength,
        { year: input.year ?? saju.lunarDate.year, month: input.month ?? saju.lunarDate.month, day: input.day ?? saju.lunarDate.day, hour: input.hour ?? null, gender },
        { yearlyLuck: yearlyLuckItems }
      );
      const blockB = toSajuDataBlock(
        sajuB, yongSinB, null,
        { year: pb.year, month: pb.month, day: pb.day, hour: pb.hour ?? null, gender: genderB },
        { yearlyLuck: [] }
      );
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
      const p = (s: SajuResult) =>
        [s.yearPillar, s.monthPillar, s.dayPillar, s.hourPillar]
          .map((x) => (x ? `${x.stem.han}${x.branch.han}` : "----"))
          .join(" ");
      pillarsText = `A: ${p(saju)}\nB: ${p(sajuB)}`;
      birthText = `A: ${saju.lunarDate.year}.${saju.lunarDate.month}.${saju.lunarDate.day} / B: ${sajuB.lunarDate.year}.${sajuB.lunarDate.month}.${sajuB.lunarDate.day}`;
    } else {
      const extras: {
        yearlyLuck: YearlyLuckItem[];
        monthCalendar?: ReturnType<typeof buildMonthCalendar>;
        yearCalendar?: ReturnType<typeof buildYearCalendar>;
      } = { yearlyLuck: yearlyLuckItems };
      if (planDef.needsMonthCalendar) {
        extras.monthCalendar = buildMonthCalendar(targetYear, targetMonth, saju.dayMaster.index, saju.dayMaster.han);
      }
      if (planDef.needsYearCalendar) {
        extras.yearCalendar = buildYearCalendar(targetYear, saju.dayMaster.index);
      }
      data = toSajuDataBlock(
        saju, yongSin, strength,
        { year: input.year ?? saju.lunarDate.year, month: input.month ?? saju.lunarDate.month, day: input.day ?? saju.lunarDate.day, hour: input.hour ?? null, gender },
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
      pillarsText += `\n計算エンジン検証版 v${SAJU_ENGINE_VERSION}（2026年9月改訂：月柱・節気・蔵干の精度修正済み）`;
      if (orderId) {
        pillarsText += `\n受注番号: ${orderId}`;
      }

      // ── 만세력 상세 + 紫微斗数 — PDF 명식 다음 장에 삽입 ──
      const ziwei = calculateZiwei(
        saju.solarDate?.year ?? saju.lunarDate.year,
        saju.solarDate?.month ?? saju.lunarDate.month,
        saju.solarDate?.day ?? saju.lunarDate.day,
        saju.hourPillar ? (input.hour === null || input.hour === undefined ? 12 : Number(input.hour)) : null,
        gender,
      );
      detailText = formatSajuJa(saju, { gender, ziwei });
    }

    // ── 4) 고품질 챕터 생성 (상품별 프롬프트·챕터 구성) ──
    const report = await generateFullReport({
      apiKey,
      planId,
      data,
      userName,
      onProgress: (done, total, title) => console.log(`${tag} ${done}/${total} ${title}`),
    });

    // ── 4.5) 출력 스키마 게이트 — 빈/미달/한글 챕터는 절대 발행하지 않는다 ──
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

    // ── 5) PDF 생성: 템플릿 풀(8종)에서 주문번호 해시로 회전 선택 — "항상 같은 템플릿" 방지 ──
    const templatePath = product ? TEMPLATE(product.template) : "";
    const pdf = await generateReportPdf({
      userName,
      productName,
      templatePngPath: templatePath,
      chapters: report.chapters.map((c) => ({ id: c.chapterId, title: c.chapterTitle, content: c.content })),
      pillarsText,
      birthText,
      detailText,
      orderId,
    });

    // ── 6) 이메일 발송 (2026-09-15 수정: 실패해도 리포트는 화면에서 즉시 열람 가능하게) ──
    // 리포트 자체는 완성됐으므로 이메일 실패 = 발행 실패가 아니다. 화면 열람·PDF 다운로드는
    // 그대로 제공하고, claim은 잠그지 않아 메일 설정 복구 후 고객이 재시도해 메일을 받을 수 있다.
    const mail = await sendReportEmail({ to: email, userName, productName, pdf, orderId });
    if (!mail.sent) {
      console.warn(`${tag} email send failed for ${orderId}: ${mail.reason ?? "unknown"}`);
    }

    // ── 6.5) 발행 1회 보장 claim — 이메일 성공 "후"에만 확정 (이중 발행 차단) ──
    if (mail.sent) {
      const claim = await claimIssuance(orderId);
      if (!claim.claimed) {
        // 동시 실행이 먼저 claim+발송을 마친 경우 — 극히 드문 레이스, 이메일은 양쪽 모두 정상 발송됨
        console.warn(`${tag} ${orderId}: claim lost to a concurrent run (both emails already sent)`);
      }
      if (claim.degraded) {
        console.warn(`${tag} claim degraded for ${orderId}: ${claim.degraded}`);
      }
    }

    // ── 7) 운영 기록 (public.orders): 토큰·비용·상태만 — 사주 내용은 저장하지 않는다 ──
    let pdfPages = 0;
    try {
      const { PDFDocument } = await import("pdf-lib");
      pdfPages = (await PDFDocument.load(pdf)).getPageCount();
    } catch { /* 페이지 수 집계 실패는 발행을 막지 않음 */ }
    const cost = estimateAiCost(report.inputTokens, report.outputTokens, modelForProduct(productId));
    const orderSave = await saveOrderRecord({
      orderId,
      productId,
      productName,
      email,
      birthDate: birthDateOut, // 항상 "" — 생년월일 미저장
      birthHour: birthHourOut, // 항상 null — 출생 시간 미저장
      gender: genderOut,
      pillars: pillarsOut, // 항상 "" — 사주 기둥 미저장
      gyeokGuk: gyeokGukOut, // 항상 null — 격국 미저장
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
    });

    return {
      ok: true,
      planId,
      planName: report.planName,
      chapterCount: report.chapters.length,
      emailSaved: emailSave.saved,
      emailSaveReason: emailSave.reason,
      emailSent: mail.sent,
      emailReason: mail.reason,
      orderSaved: orderSave.saved,
      orderSaveReason: orderSave.reason,
      engineVersion: SAJU_ENGINE_VERSION,
      // 동기 호출자에게만 본문·PDF를 돌려준다. 백그라운드 실행은 페이로드를 버린다(메모리 절약).
      chapters: report.chapters.map((r) => ({ id: r.chapterId, title: r.chapterTitle, chars: r.content.length })),
      chaptersFull: input.background
        ? []
        : report.chapters.map((r) => ({ chapterId: r.chapterId, chapterTitle: r.chapterTitle, content: r.content })),
      pdfBase64: input.background ? "" : Buffer.from(pdf).toString("base64"),
      background: input.background,
    };
  } catch (e: unknown) {
    const raw = e instanceof Error ? e.message : "リポート生成エラー";
    // 고객에게는 일본어 안내만 노출. 기술적 상세는 서버 로그에만 기록.
    let msg = "現在レポートを作成できない状態です。しばらくしてからもう一度お試しください。";
    if (raw.includes("429") || raw.toLowerCase().includes("no credits") || raw.includes("insufficient_quota")) {
      msg = "大変申し訳ございません。現在鑑定文の生成環境が混み合っております。時間をおいてもう一度お試しください。";
    } else if (raw.includes("401")) {
      msg = "大変申し訳ございません。鑑定システムの設定に問題があります。運営までお問い合わせください。";
    } else if (raw.includes("OUTPUT_SCHEMA_INVALID")) {
      msg = "大変申し訳ございません。レポート品質確認に失敗しました。もう一度お試しください。";
    } else if (raw.startsWith("EMAIL_SEND_FAILED")) {
      msg = "レポートは完成しましたが、メール送信に失敗しました。時間をおいてもう一度お試しください。";
      emailFailReason = raw.slice(0, 300); // 진단용 — 키 값은 포함되지 않는다(전송 결과만)
    }
    console.error(`${tag} raw error:`, raw);

    // ── 실패 기록: payment_status=paid / report_status=failed — 사주 내용 없이 기록 ──
    try {
      if (orderId) {
        await saveOrderRecord({
          orderId,
          productId,
          productName,
          email,
          birthDate: "", // 미저장
          birthHour: null, // 미저장
          gender: genderOut,
          pillars: "", // 미저장
          gyeokGuk: null, // 미저장
          engineVersion: SAJU_ENGINE_VERSION,
          tier: planId,
          paymentProvider: orderMethod,
          paymentStatus: "paid",
          reportStatus: "failed",
          promptVersion: PRICE_TABLE_VERSION,
          emailStatus: mailerConfigured() ? "failed" : "skipped",
          errorMessage: raw.slice(0, 400), // 에러 메시지(챕터 ID 등)만 — 사주 내용 미포함
        });
      }
    } catch { /* 실패 기록 자체의 오류는 무시 (원래 오류를 우선 반환) */ }

    return { ok: false, error: msg, status: 502, emailFailReason };
  }
}
