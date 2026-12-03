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
import { buildPdfEngineNarrative } from "@/lib/personal-summary";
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
  type ReportSliceState,
  type ReportSliceResult,
  type ReportResult,
} from "@/lib/prompts";
import { generateFullReport } from "@/lib/gpt-service";
import { removeRepeatedReportProse } from "@/lib/report-content-dedupe";
import { generateReportPdf, type MeishikiComputed } from "@/lib/report-pdf";
import { sendReportEmail, mailerConfigured, sendAdminNotice } from "@/lib/mailer";
import { logCustomerEntry } from "@/lib/customer-log";
import { saveCustomerEmail, saveOrderRecord } from "@/lib/supabase";
import { findProduct, TEMPLATE } from "@/lib/catalog";
import { getOrder, claimIssuance, releaseIssuance, issuedAtColumnAvailable } from "@/lib/orders";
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
  personB?: { year: number; month: number; day: number; hour: number | null; gender: "남" | "여"; userName?: string } | null;
  targetYear?: number | null;
  targetMonth?: number | null;
  /** 클라이언트가 전달한 계산済 페이로드(레거시 호환) — 엔진 버전 검증 후 재계산 */
  saju?: SajuResult | null;
  /** 백그라운드 실행 여부 — 페이로드 반환을 생략하고 요약만 기록 */
  background?: boolean;
  /**
   * 분할 생성 모드 — Workers CPU 제한(무료 10ms) 대응.
   * chapterSlice 지정 시 해당 범위의 챕터만 생성하고 sliceOnly=true면
   * PDF·이메일 없이 챕터만 반환한다 (다음 슬라이스 요청이 상태를 이어받음).
   */
  chapterSlice?: ReportSliceState;
  sliceOnly?: boolean;
  /** 분할 마무리: 클라이언트가 모은 전체 챕터 — GPT 생성을 생략하고 PDF/이메일만 실행 */
  precomputedChapters?: { chapterId: string; chapterTitle: string; content: string; tokensUsed?: number }[];
  /** 분할 마무리: 누적 토큰 (비용 기록용) */
  tokenTotals?: { input: number; output: number; total: number };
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
  /** 분할 생성 슬라이스 결과 — sliceOnly 응답에서만 존재 */
  sliceResult?: ReportSliceResult;
  /** 분할 생성 슬라이스의 토큰 사용량 — 클라이언트가 누적해 finish에 전달 */
  sliceTokens?: { input: number; output: number; total: number };
}

export type ReportIssuanceOutcome =
  | ReportIssuanceResult
  | { ok: false; error: string; status: number; emailFailReason?: string };

/**
 * 고객 이메일 추적 — 3중 기록 중 ①로컬 JSONL ②운영자 알림 메일.
 * (③ Supabase customer_emails/orders 는 saveCustomerEmail/saveOrderRecord 가 담당)
 *
 * 목적: Supabase가 미설정·장애여도 "누가 어떤 상품을 결제했고 어디로 발송됐는지"를 남긴다.
 * 실패해도 발행을 막지 않는다 (로그만 남김).
 */
async function recordCustomerDelivery(input: {
  email: string;
  productId: string;
  productName: string;
  tier: string;
  orderId: string;
  emailSent: boolean;
  emailPath: string | null;
  emailSaved: boolean;
  reason?: string | null;
}): Promise<boolean> {
  const at = new Date().toISOString();
  // 운영자 알림을 먼저 시도하고 결과를 로그에 남긴다 (알림이 안 갔는지 나중에 확인 가능하게).
  let adminNotified = false;
  try {
    const notice = await sendAdminNotice({
      subject: `【四柱推命】${input.emailSent ? "鑑定レポート発送" : "鑑定レポート発送失敗"} — ${input.email}（${input.productName}）`,
      lines: [
        `お客様メールアドレス: ${input.email}`,
        `商品: ${input.productName}（${input.productId}／tier: ${input.tier}）`,
        `注文番号: ${input.orderId}`,
        `送信結果: ${input.emailSent ? "成功" : "失敗"}${input.emailPath ? `（${input.emailPath}）` : ""}`,
        ...(input.reason ? [`失敗理由: ${input.reason}`] : []),
        `DB保存(Supabase): ${input.emailSaved ? "成功" : "失敗／未設定"}`,
        `記録時刻: ${at}`,
        "",
        "このメールは管理通知です。",
      ],
      // 運営者が返信するとお客様に届くようにする
      replyTo: input.email,
    });
    adminNotified = notice.sent;
    if (!notice.sent) {
      console.warn(`[customer-log] admin notice failed: ${notice.reason ?? "unknown"}`);
    } else if (notice.failedTo.length > 0) {
      console.warn(
        `[customer-log] admin notice partial: ${notice.failedTo.map((f) => `${f.to} (${f.reason})`).join(" / ")}`
      );
    }
  } catch (e) {
    console.warn("[customer-log] admin notice error:", e instanceof Error ? e.message : e);
  }

  const logged = await logCustomerEntry({
    at,
    email: input.email,
    source: `report:${input.tier}:${input.orderId}`,
    productId: input.productId,
    productName: input.productName,
    tier: input.tier,
    orderId: input.orderId,
    emailSent: input.emailSent,
    emailPath: input.emailPath,
    emailSaved: input.emailSaved,
    adminNotified,
    reason: input.reason ?? null,
  });
  return logged.logged;
}

/**
 * 결제 게이트(paid) → 1회 발행 claim → 사주 계산 → 챕터 생성 → PDF → 이메일 → 기록.
 * 동기/백그라운드 어느 경로로 와도 게이트와 claim은 동일하게 적용된다 (우회 불가).
 */
/**
 * 발행 대상 연도. 「新年運勢(yearly)」는 10月부터 이듬해분을 팔기 때문에
 * 클라이언트가 targetYear를 보내지 않아도 상품이 약속한 해(예: 2027)를 분석한다.
 * 그 외 상품은 당해 연도.
 */
export function resolveTargetYear(planId: string, now: Date = new Date()): number {
  const year = now.getFullYear();
  return planId === "yearly" && now.getMonth() + 1 >= 10 ? year + 1 : year;
}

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
  /** 이메일 추적 기록이 이미 남았는지 — catch에서 중복 기록을 막기 위한 플래그 */
  let customerRecorded = false;
  /** Supabase 이메일 저장 결과 — 실패 경로에서도 실제 결과를 기록하기 위해 바깥에둔다 */
  let emailSaveResult: { saved: boolean; reason?: string } = { saved: false, reason: "not attempted" };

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

    // ── 발행 클레임 컬럼 사전 확인 — 없으면 GPT/PDF 생성 전에 실패시켜 토큰 낭비 방지 ──
    if (!(await issuedAtColumnAvailable())) {
      console.error(`${tag} issued_at column missing for ${orderId} — run supabase-migration-issued-at.sql`);
      return {
        ok: false,
        error: "現在レポート発行システムの準備中です。運営までお問い合わせください。",
        status: 503,
      };
    }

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
    const planDef = getPlan(planId, productId);
    const product = findProduct(productId);
    productName = product?.name ?? "四柱推命鑑定";

    // ── 0) 이메일 저장 (리포트 성공 여부와 무관하게 먼저) ──
    const emailSave = await saveCustomerEmail(email, `report:${productId}:${orderId}`);
    emailSaveResult = emailSave;

    // (2026-09-15) 주문서 내용 미저장 원칙에 따라 주문 행의 표시명 폴백은 제거되었다.
    // 표지 이름은 발행 요청(delivery 페이지 폼)에서만 받는다.

    // ── 1) 사주 데이터 확보: 직접 입력 or 레거시 페이로드(엔진 버전 검증 후 재계산) ──
    let saju: SajuResult;
    let gender: "남" | "여";
    const now = new Date();
    const targetYear = input.targetYear ? Number(input.targetYear) : resolveTargetYear(planId, now);
    const targetMonth = input.targetMonth ? Number(input.targetMonth) : now.getMonth() + 1;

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
    // フルパッケージは販売カードで「5年分の歳運」を約束しているため、対象年から5年分を渡す。
    // 他プランは従来どおり前年〜2年先（今年・来年の比較用）。
    const yearlyLuck = planId === "full"
      ? calcYearlyLuckRange(targetYear, targetYear + 4, saju.dayMaster.index)
      : calcYearlyLuckRange(targetYear - 1, targetYear + 2, saju.dayMaster.index);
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
    let meishikiComputed: MeishikiComputed | undefined;

    if (planDef.needsCompat) {
      const pb = input.personB ?? null;
      if (!pb) return { ok: false, error: "相性鑑定には personB（相手の生年月日）が必要です", status: 400 };
      const birthNumbers = [pb.year, pb.month, pb.day, pb.hour].filter((v): v is number => v !== null && v !== undefined);
      if (!Number.isInteger(pb.year) || !Number.isInteger(pb.month) || !Number.isInteger(pb.day) ||
          pb.month < 1 || pb.month > 12 || pb.day < 1 || pb.day > 31 ||
          (pb.hour !== null && (!Number.isInteger(pb.hour) || pb.hour < 0 || pb.hour > 23)) ||
          birthNumbers.length < 3) {
        return { ok: false, error: "相性鑑定には相手の正しい生年月日・出生時刻が必要です", status: 400 };
      }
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
      const personLabel = (name: string | undefined, fallback: string): string => {
        const clean = (name ?? "").trim().replace(/[様さん]+$/u, "");
        return clean ? `${clean}さん` : fallback;
      };
      const blockB = toSajuDataBlock(
        sajuB, yongSinB, null,
        { year: pb.year, month: pb.month, day: pb.day, hour: pb.hour ?? null, gender: genderB },
        { yearlyLuck: [] }
      );
      data = {
        person1: { ...blockA, label: personLabel(userName, "Aさん") },
        person2: { ...blockB, label: personLabel(pb.userName, "Bさん") },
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
        ziwei?: SajuDataBlock["ziwei"];
      } = { yearlyLuck: yearlyLuckItems };
      if (planDef.needsMonthCalendar) {
        extras.monthCalendar = buildMonthCalendar(targetYear, targetMonth, saju.dayMaster.index, saju.dayMaster.han);
      }
      if (planDef.needsYearCalendar) {
        extras.yearCalendar = buildYearCalendar(targetYear, saju.dayMaster.index);
      }
      // 2026-09-15: 프리미엄/풀 플랜은 자미두수 데이터를 데이터 블록에 포함 (GPT가 紫微4장을 쓸 수 있게)
      if (planId === "premium" || planId === "full") {
        const zw = calculateZiwei(
          saju.solarDate?.year ?? saju.lunarDate.year,
          saju.solarDate?.month ?? saju.lunarDate.month,
          saju.solarDate?.day ?? saju.lunarDate.day,
          saju.hourPillar ? (input.hour === null || input.hour === undefined ? 12 : Number(input.hour)) : null,
          gender,
        );
        const SIHUA_JA: Record<string, string> = {
          廉貞: "廉貞（れんてい）", 破軍: "破軍（はぐん）", 武曲: "武曲（ぶきょく）", 太陽: "太陽（たいよう）",
          天機: "天機（てんき）", 天梁: "天梁（てんりょう）", 紫微: "紫微（しび）", 太陰: "太陰（たいいん）",
          天同: "天同（てんどう）", 文昌: "文昌（ぶんしょう）", 巨門: "巨門（きょもん）", 貪狼: "貪狼（たんろう）",
          右弼: "右弼（うひつ）", 文曲: "文曲（ぶんきょく）", 左輔: "左輔（さほ）",
        };
        const BRANCH_JA: Record<string, string> = {
          子: "子（ね）", 丑: "丑（うし）", 寅: "寅（とら）", 卯: "卯（う）", 辰: "辰（たつ）", 巳: "巳（み）",
          午: "午（うま）", 未: "未（ひつじ）", 申: "申（さる）", 酉: "酉（とり）", 戌: "戌（いぬ）", 亥: "亥（い）",
        };
        const starJa = (s: string) => SIHUA_JA[s] ?? s;
        extras.ziwei = {
          available: zw.available,
          unavailableReason: zw.unavailableReason,
          lunarDate: `${zw.lunar.year}年${zw.lunar.month}月${zw.lunar.day}日（旧暦${zw.lunar.isLeapMonth ? "・閏月" : ""}）`,
          directionLabel: zw.directionLabel,
          lifePalace: { branch: BRANCH_JA[zw.palaces[zw.lifePalaceIdx]?.branchHan ?? ""] ?? String(zw.lifePalaceIdx), ganzhi: zw.lifePalaceGanzhi },
          bodyPalace: { branch: BRANCH_JA[zw.palaces[zw.bodyPalaceIdx]?.branchHan ?? ""] ?? String(zw.bodyPalaceIdx) },
          fiveElementJu: zw.fiveElementJu.name ? `${zw.fiveElementJu.name}（${zw.fiveElementJu.kana}）` : "-",
          ziweiStar: BRANCH_JA[zw.palaces[zw.zhiWeiIdx]?.branchHan ?? ""] ?? "-",
          palaces: zw.palaces
            .filter((p) => p.stars.length > 0 || p.isLifePalace)
            .map((p) => ({
              palace: p.nameJa,
              branch: BRANCH_JA[p.branchHan] ?? p.branchHan,
              isLife: p.isLifePalace,
              stars: p.stars.map((s) => starJa(s.han)),
            })),
          siHua: (() => {
            const table: Record<string, { riku: string; ken: string; ka: string; ki: string }> = {
              甲: { riku: "廉貞", ken: "破軍", ka: "武曲", ki: "太陽" },
              乙: { riku: "天機", ken: "天梁", ka: "紫微", ki: "太陰" },
              丙: { riku: "天同", ken: "天機", ka: "文昌", ki: "廉貞" },
              丁: { riku: "太陰", ken: "天同", ka: "天機", ki: "巨門" },
              戊: { riku: "貪狼", ken: "太陰", ka: "右弼", ki: "天機" },
              己: { riku: "武曲", ken: "貪狼", ka: "天梁", ki: "文曲" },
              庚: { riku: "太陽", ken: "武曲", ka: "太陰", ki: "天同" },
              辛: { riku: "巨門", ken: "太陽", ka: "文曲", ki: "文昌" },
              壬: { riku: "天梁", ken: "紫微", ka: "左輔", ki: "武曲" },
              癸: { riku: "破軍", ken: "巨門", ka: "太陰", ki: "貪狼" },
            };
            const yStem = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"][zw.yearStemIdx];
            const raw = table[yStem] ?? { riku: "-", ken: "-", ka: "-", ki: "-" };
            return { riku: starJa(raw.riku), ken: starJa(raw.ken), ka: starJa(raw.ka), ki: starJa(raw.ki) };
          })(),
          majorLuck: zw.majorLuck.slice(0, 6).map((m) => ({
            ageRange: `${m.startAge}〜${m.endAge}歳`,
            palace: m.palaceName,
            stars: m.stars.map(starJa),
          })),
        };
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

      // 명식 페이지 전용 데이터는 챕터 본문이 아니라 동일한 계산 결과에서 만든다.
      // 따라서 GPT가 어떤 문장으로 생성되었는지와 관계없이 십성·오행·대운이 항상 일치한다.
      const tenGodJa: Record<string, string> = {
        비견: "比肩", 겁재: "劫財", 식신: "食神", 상관: "傷官", 편재: "偏財", 정재: "正財",
        편관: "偏官", 정관: "正官", 편인: "偏印", 정인: "印綬",
      };
      const elementJa: Record<string, string> = { 목: "木", 화: "火", 토: "土", 금: "金", 수: "水" };
      const ageNow = solar.year ? new Date().getFullYear() - solar.year : 0;
      const currentLuck = saju.majorLuck.find((d) => d.startAge <= ageNow && ageNow <= d.endAge) ?? null;
      const pillarComputed = [
        { label: "年柱", p: saju.yearPillar, tg: saju.tenGods.yearStem, stage: saju.twelveStages.year, nayin: saju.nayin.year },
        { label: "月柱", p: saju.monthPillar, tg: saju.tenGods.monthStem, stage: saju.twelveStages.month, nayin: saju.nayin.month },
        { label: "日柱", p: saju.dayPillar, tg: null, stage: saju.twelveStages.day, nayin: saju.nayin.day },
        ...(saju.hourPillar && saju.tenGods.hourStem && saju.twelveStages.hour && saju.nayin.hour
          ? [{ label: "時柱", p: saju.hourPillar, tg: saju.tenGods.hourStem, stage: saju.twelveStages.hour, nayin: saju.nayin.hour }]
          : []),
      ];
      meishikiComputed = {
        dayMaster: `${saju.dayMaster.han}（${elementJa[saju.dayMaster.element] ?? saju.dayMaster.element}）`,
        usefulGod: elementJa[yongSin.yongSin] ?? yongSin.yongSin,
        pillars: pillarComputed.map((x) => ({
          label: x.label,
          pair: `${x.p.stem.han}${x.p.branch.han}`,
          tenGod: x.tg ? (tenGodJa[x.tg.name] ?? x.tg.name) : "日主",
          stage: x.stage.stage,
          nayin: x.nayin.label,
        })),
        elements: (["목", "화", "토", "금", "수"] as const).map((k) => ({ kanji: elementJa[k], count: saju.elementCount[k] })),
        currentDaeyun: currentLuck ? {
          ageRange: `${currentLuck.startAge}〜${currentLuck.endAge}歳`,
          pillarHan: `${currentLuck.pillar.stem.han}${currentLuck.pillar.branch.han}`,
          tenGod: tenGodJa[currentLuck.tenGod.name] ?? currentLuck.tenGod.name,
        } : null,
      };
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
      // GPT 호출과 무관한 계산 엔진 해석을 먼저 넣는다. 고객용 PDF는
      // 원국 표 → 계산 근거가 있는 자연어 해석 → 챕터 순서로 읽히며,
      // 저장된 GPT 본문이 짧거나 일부라도 이 앞부분이 품질의 기준선을 보장한다.
      const engineNarrative = buildPdfEngineNarrative({ saju, yongSin, strength, userName, gender });
      detailText = `${engineNarrative}\n\n${formatSajuJa(saju, { gender, ziwei })}`;      // 안전망: 문자열 이스케이프가 남아도 PDF에서는 실제 문단 개행으로 변환한다.
      detailText = detailText.replace(/\\n/g, "\n");
    }


    // ── 4) 고품질 챕터 생성 (상품별 프롬프트·챕터 구성) ──
    // 분할 마무리 모드: 클라이언트가 모은 챕터를 그대로 사용 — GPT 호출 없음
    const report: ReportResult = input.precomputedChapters
      ? {
          planId,
          planName: planDef.nameJa,
          chapters: input.precomputedChapters.map((c) => ({
            chapterId: c.chapterId,
            chapterTitle: c.chapterTitle,
            content: c.content,
            tokensUsed: c.tokensUsed ?? 0,
          })),
          totalTokensUsed: input.tokenTotals?.total ?? 0,
          inputTokens: input.tokenTotals?.input ?? 0,
          outputTokens: input.tokenTotals?.output ?? 0,
          totalPages: input.precomputedChapters.length,
          generatedAt: new Date().toISOString(),
          warnings: [] as string[],
        }
      : await generateFullReport({
          apiKey,
          planId,
          productId,
          data,
          userName,
          onProgress: (done, total, title) => console.log(`${tag} ${done}/${total} ${title}`),
          slice: input.chapterSlice,
        });
    // 발행은 허용했지만 남은 문체 지적은 로그에만 기록한다 (고객 오류로 이어지지 않게).
    if (report.warnings?.length) {
      console.warn(`${tag} style warnings (${report.warnings.length}): ${report.warnings.slice(0, 6).join(" | ")}`);
    }

    // ── 4-a) 분할 생성 슬라이스 응답 — PDF·이메일 없이 이번 범위 챕터만 반환 ──
    // Workers 무료 CPU(10ms)에서는 전체 생성을 한 요청에 못 끝낸다.
    // 클라이언트가 슬라이스를 반복 호출해 챕터를 모은 뒤 /api/report-finish로 마무리한다.
    if (input.sliceOnly && report.sliceResult) {
      return {
        ok: true,
        planId,
        planName: report.planName,
        chapterCount: report.chapters.length,
        emailSaved: false,
        emailSent: false,
        orderSaved: false,
        engineVersion: SAJU_ENGINE_VERSION,
        chapters: report.chapters.map((r) => ({ id: r.chapterId, title: r.chapterTitle, chars: r.content.length })),
        chaptersFull: report.chapters.map((r) => ({ chapterId: r.chapterId, chapterTitle: r.chapterTitle, content: r.content })),
        pdfBase64: "",
        sliceResult: report.sliceResult,
        sliceTokens: { input: report.inputTokens, output: report.outputTokens, total: report.totalTokensUsed },
      };
    }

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
      } else if (/<\/?[a-z]+[\s>]/i.test(c.content)) {
        schemaErrors.push(`HTML 태그 포함 챕터: ${c.chapterId}`);
      }
    }
    if (schemaErrors.length > 0) {
      throw new Error(`OUTPUT_SCHEMA_INVALID: ${schemaErrors.slice(0, 3).join(", ")}`);
    }

    // ── 4.7) GPT 출력 정제 + 글자 수 제한 (2026-09-15) ──
    // GPT가 간혹 간체자(중국어)·납음 표기 불일치·마크다운 잔재를 출력하므로
    // PDF에 넣기 전에 기계적으로 정리한다. 결혼(행두·행미 금칙)은 PDF 엔진의 wrapText가 담당.
    const SIMPLIFIED_TO_JP: Record<string, string> = {
      转入: "移行", 転入: "移行", 人间: "人間", 恋爱: "恋愛", 运势: "運勢",
      职业: "職業", 财运: "財運", 财運: "財運", 事业: "事業",
      命运: "運命", 关系: "関係", 関系: "関係", 占卜: "占い",
      这是: "これは", 这里: "ここ", 感觉: "感覚", 活动: "活動", 观光: "観光",
      华盖: "華蓋", 华蓋: "華蓋", 时运: "時運", 时間: "時間",
    };
    const sanitizeForPDF = (text: string): string =>
      text
        // 시스템 캡처/개발자 도구 알림은 고객 문서에 절대 노출하지 않는다.
        .replace(/스크린샤[이히][^\n]*(?:복사됨|저장됨)/g, "")
        .replace(/캡처\s*도구|hardt\s*도구/gi, "")
        .replace(/클립보드에\s*복사됨|폴더에\s*자동으로\s*저장됨/g, "")
        .replace(/^\s*-?\s*p\d+\s*-?\s*$/gim, "")
        // OCR/폰트 오류 정규화.
        .replace(/ブレtnアム|ブランチアム/g, "プレミアム")
        .replace(/30金構成/g, "30章構成")
        .replace(/紀定|四画定/g, "鑑定")
        .replace(/はじゅうさき/g, "四柱推命")
        .replace(/横版/g, "構成")
        // HTML 태그 제거 — GPT가 <table><tbody><tr><td> 등을 출력하면 태그 텍스트로 그려지던 원인
        .replace(/<[^>]*>/g, "")
        // 마크다운 잔재 제거 (헤더 #, 볼드, 이탤릭, 인라인 코드)
        .replace(/^#{1,6}\s+/gm, "")
        .replace(/\*\*(.*?)\*\*/g, "$1")
        .replace(/\*(.*?)\*/g, "$1")
        .replace(/`([^`]*)`/g, "$1")
        // 2026-09-16 품질 개선: 화살표 요약·행동 라인을 일본어 서적식 마커로 변환
        // (→ 기호가 한글 폰트에서 □로 렌더링되는 사례 방지 + 판매용 문체)
        .replace(/^[ \t]*→[ \t]*まとめ[：:]?[ \t]*/gm, "【まとめ】")
        .replace(/^[ \t]*→[ \t]*行動[：:]?[ \t]*/gm, "【行動】")
        .replace(/^[ \t]*→[ \t]*具体例[：:]?[ \t]*/gm, "【具体例】")
        .replace(/^[ \t]*→[ \t]*/gm, "")
        .replace(/→/g, "、")
        // 중복 요약 정리 (2026-09-16): 3중 요약(本章のまとめ+新しい視点のまとめ)은 본문과 반복 — 제거하고
        // 마지막 【まとめ】만 남긴다 (판매용 문서의 결론 3회 반복 방지)
        .replace(/^##\s*本章のまとめ[\s\S]*?(?=\n##\s|\n###\s|\n【|$)/gm, "")
        .replace(/^###\s*新しい視点のまとめ[\s\S]*?(?=\n##\s|\n###\s|\n【|$)/gm, "")
        // 간체자·오기 치환 (납음 표기 통일 포함 + 치환 맵 일괄 적용)
        .replace(/釵釧金|敘釧金|鍊釦金|釧釵金|釧鈨金/g, "釵釧金")
        .replace(/转入/g, "移行")
        .replace(/入間関係/g, "人間関係")
        // Yu Gothic에 없는 희귀 글리프로 □/NUL이 생기지 않도록, 판매용 문장에서는
        // 의미를 유지하는 일반 일본어 표현으로 치환한다.
        .replace(/[貴贵]人/g, "援助者")
        .replace(/E2E(?:テスト|테스트)(?:太郎)?/gi, "お客様")
        .replace(/\bE2E\b/gi, "お客様")
        .replace(/お客様\s*(?:様|さん|さま)/g, "お客様")
        .replace(/人间|恋爱|运势|职业|财运|财運|事业|命运|关系|関系|占卜|这是|这里|感觉|活动|观光|华盖|华蓋|时运|时間/g, (m) => SIMPLIFIED_TO_JP[m] ?? m)
        // 고아 줄 병합 — 문장이 。！？로 끝나지 않고 다음 줄이 새 단락이 아니면 이어 붙인다
        // (페이지 끝 1~2줄 고립 → 빈 페이지처럼 보이는 원인)
        .replace(/([^。！？\n])\n(?![\n\-#■|>\d【\s])([^\n]+)/g, "$1$2")
        // 연속 공백·과도한 개행 정리
        .replace(/\n{3,}/g, "\n\n")
        .replace(/[ \t]{2,}/g, " ")
        .trim();
    // 2026-09-15: 200ページ体制 — 上限切断は廃止（GPTの分量目安を信頼）。
    // GPTが極端に暴走した場合の安全弁として、plan別の「最大」上限のみ残す（2倍超は想定外）。
    // 각 플랜 목표 분량의 약 1.6~2배를 상한으로 둔다 (과다 생성 안전밸브 용도).
    // 기존 standard 2600은 목표(약 3,955字)보다 낮아 QC를 통과한 챕터를 계속 잘라내던 오류 — 정정.
    const SAFETY_CAP: Record<string, number> = {
      light: 2600, standard: 8000, premium: 9000, full: 13000,
      compatibility: 2600, business: 2600, monthly: 2600, yearly: 2600,
    };
    const enforceCharLimit = (text: string, plan: string): string => {
      const limit = SAFETY_CAP[plan] ?? 2600;
      if (text.length <= limit) return text;
      // 最終文の境界で切る（文の途中切断の回避）
      const trimmed = text.substring(0, limit);
      const lastPeriod = Math.max(trimmed.lastIndexOf("。"), trimmed.lastIndexOf("！"), trimmed.lastIndexOf("？"));
      return lastPeriod > limit * 0.5 ? trimmed.substring(0, lastPeriod + 1) : trimmed;
    };
    const planKey = planId as string;
    // 2026-10-12: 중복 문단 제거를 실제 발행 경로에도 연결한다.
    // (기존에는 PDF 재생성 스크립트만 이 모듈을 썼기 때문에 라이브 리포트에
    //  동일 문단이 남았다 — 챕터 내/챕터 간 12자 이상 동일 문장과 중복 헤딩을 제거)
    const cleanedChapters = removeRepeatedReportProse(
      report.chapters.map((c) => ({
        ...c,
        content: enforceCharLimit(sanitizeForPDF(c.content), planKey),
      }))
    );

    // ── 4.8) 마지막 장 마무리 섹션 — GPT 없이 계산값으로 결정론적 클로징을 붙인다.
    // 챕터 본문이 sparse하게 끝나지 않도록, 리포트 전체를 닫는 인사 + 다음 행동 +
    // 재이용 안내를 마지막 챕터 끝에 추가한다 (PDF·이메일 공용 본문).
    if (cleanedChapters.length > 0) {
      const solarY = saju.solarDate?.year ?? saju.lunarDate.year;
      const ageNow = solarY ? new Date().getFullYear() - solarY : 0;
      const currentLuck = saju.majorLuck.find((d) => d.startAge <= ageNow && ageNow <= d.endAge) ?? null;
      const elementJaMap: Record<string, string> = { 목: "木", 화: "火", 토: "土", 금: "金", 수: "水" };
      const elementMeaningJa: Record<string, string> = {
        목: "成長と創造", 화: "情熱と表現", 토: "安定と信頼", 금: "決断と秩序", 수: "知性と柔軟さ",
      };
      const dmElementJa = elementJaMap[saju.dayMaster.element] ?? "";
      const dmMeaningJa = elementMeaningJa[saju.dayMaster.element] ?? "";
      const yongElementJa = yongSin.yongSin ? (elementJaMap[yongSin.yongSin] ?? yongSin.yongSin) : "";
      const luckText = currentLuck
        ? `今の大運は${currentLuck.pillar.stem.han}${currentLuck.pillar.branch.han}（${currentLuck.startAge}〜${currentLuck.endAge}歳の時期）で、${currentLuck.tenGod.han}の気が流れています。`
        : "";
      const closing = [
        `### 最後に — あなたへの贈る言葉`,
        ``,
        `${userName ? `${userName}さん、` : ""}ここまで長い鑑定書にお付き合いいただき、ありがとうございました。`,
        ``,
        `改めて整理すると、あなたの日主は${saju.dayMaster.han}（${dmElementJa}の気）です。${dmElementJa}は${dmMeaningJa}を司るエネルギーで、${yongElementJa ? `この命式では${yongElementJa}が全体を支える流れとして読み解きました。` : "命式全体のバランスを踏まえて読み解いてきました。"}`,
        luckText,
        `この鑑定が伝えたいのは「こうあるべき」という答えではなく、「あなたらしく力を発揮しやすい流れ」です。命式そのものは変わりませんが、流れは季節のように巡ります。今の時期に合った選択を一つずつ重ねるほど、あなたの強みは確かなものになっていきます。`,
        ``,
        `今日からできることは、一つだけで十分です。まずは自分の「得意なこと」を一つ書き出し、今週の中でそれを使う場面を一度だけ作ってみてください。小さな実践の積み重ねが、命式の示す本来の輝きを引き出します。`,
        ``,
        `また、大切な節目——仕事の転換、人間関係の節目、新しい一年の始まり——にこの鑑定書を見返すと、同じ命式でも景色が違って見えるはずです。そのときは、どうぞもう一度このサイトであなたの命式を開いてみてください。`,
        ``,
        `ご不明な点や、鑑定内容についてのご質問は、カスタマーセンター（unmeisaju@gmail.com）までお気軽にご連絡ください。あなたのこれからの道が、少しでも明るく見えますように。`,
      ].filter((l) => l !== "").join("\n");
      const lastIdx = cleanedChapters.length - 1;
      cleanedChapters[lastIdx] = {
        ...cleanedChapters[lastIdx],
        content: `${cleanedChapters[lastIdx].content}\n\n${closing}`,
      };
    }

    // ── 4.9) 원국 일치 게이트 (2026-09-15) — 명령어 4-1 구현 ──
    // 표지(pillarsText)의 4주와 본문 1장 명식표(chapter-1 테이블)가 동일해야 한다.
    // 불일치 = "다른 사람의 명식"이 리포트에 들어간 것이므로 즉시 발행 중단.
    if (planId !== "compatibility") {
      const extractPillars = (s: string): string[] =>
        Array.from(s.matchAll(/(年柱|月柱|日柱|時柱)[::]\s*([甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥])/g)).map((m) => `${m[1]}:${m[2]}`);
      const coverPillars = extractPillars(pillarsText);
      const ch1Text = cleanedChapters.find((c) => c.chapterId === "1")?.content ?? cleanedChapters[0]?.content ?? "";
      const bodyPillars = extractPillars(ch1Text).map((p) => p.replace(/[::]/, ":"));
      const coverNorm = coverPillars.map((p) => p.replace(/[::]/, ":"));
      const mismatched = coverNorm.filter((p) => !bodyPillars.includes(p));
      if (coverPillars.length >= 3 && bodyPillars.length >= 3 && mismatched.length > 0) {
        console.error(`${tag} ORIGIN_MISMATCH for ${orderId}: cover=${coverNorm.join(",")} body=${bodyPillars.join(",")}`);
        throw new Error(`ORIGIN_MISMATCH: 표지 명식(${coverNorm.join("/")})과 본문 명식표(${bodyPillars.join("/")})가 다릅니다 — 발행 중단`);
      }
    }

    // ── 5) PDF 생성: 템플릿 풀(8종)에서 주문번호 해시로 회전 선택 — "항상 같은 템플릿" 방지 ──
    const templatePath = product ? TEMPLATE(product.template) : "";
    const pdf = await generateReportPdf({
      userName,
      productName,
      templatePngPath: templatePath,
      chapters: cleanedChapters.map((c) => ({ id: c.chapterId, title: c.chapterTitle.replace(/[貴贵]人/g, "援助者"), content: c.content })),
      pillarsText,
      birthText,
      detailText,
      meishiki: meishikiComputed,
      orderId,
    });

    // ── 6) 발행 1회 보장 claim — 메일을 보내기 전에 선점해 동시 요청 중복 발송을 차단 ──
    // 이메일 실패 시 claim을 해제해 설정 복구 후 재시도할 수 있게 한다.
    const claim = await claimIssuance(orderId);
    if (!claim.claimed) {
      return {
        ok: false,
        error: "この注文のレポートはすでに発行処理中または発行済みです。しばらくしてからメールをご確認ください。",
        status: 409,
      };
    }
    if (claim.degraded) console.warn(`${tag} claim degraded for ${orderId}: ${claim.degraded}`);

    // ── 6.5) 이메일 발송 ──
    const mail = await sendReportEmail({
      to: email,
      userName,
      productName,
      pdf,
      orderId,
      chapters: cleanedChapters.map((c) => ({ chapterTitle: c.chapterTitle, content: c.content })),
    });

    // ── 6.6) 고객 이메일 추적: 로컬 JSONL + 운영자 알림 메일 (2026-11-30) ──
    // 메일 성공/실패 모두 기록한다 — 실패도 "결제한 고객의 주소"는 남아야 재발송할 수 있다.
    customerRecorded = await recordCustomerDelivery({
      email,
      productId,
      productName,
      tier: planId,
      orderId,
      emailSent: mail.sent,
      emailPath: mail.via ?? null,
      emailSaved: emailSave.saved,
      reason: mail.sent ? null : mail.reason ?? null,
    });

    if (!mail.sent) {
      await releaseIssuance(orderId);
      throw new Error(`EMAIL_SEND_FAILED: ${mail.reason ?? "unknown"}`);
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

    // ── 실패해도 고객 이메일은 남긴다 (재발송·문의 대응용) — 이미 기록했으면 건너뜀 ──
    if (!customerRecorded && email) {
      customerRecorded = await recordCustomerDelivery({
        email,
        productId,
        productName,
        tier: planId,
        orderId,
        emailSent: false,
        emailPath: null,
        emailSaved: emailSaveResult.saved,
        reason: raw.slice(0, 300),
      });
    }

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
