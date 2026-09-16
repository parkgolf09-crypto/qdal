import { NextRequest, NextResponse } from "next/server";
import { calculateSaju, calcYearlyLuckRange, type YearlyLuck } from "@/engine/saju-engine";
import { selectYongSin, judgeDayMasterStrength } from "@/engine/yong-sin-calculator";
import {
  planIdFromProduct,
  getPlan,
  toSajuDataBlock,
  buildMonthCalendar,
  buildYearCalendar,
  type PlanId,
  type YearlyLuckItem,
} from "@/lib/prompts";
import { generateFullReport } from "@/lib/gpt-service";
import type { CompatibilityResult } from "@/engine/compatibility-calculator";
import { calculateFullCompatibility } from "@/engine/compatibility-calculator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

function err(msg: string, status = 400) {
  return NextResponse.json({ error: msg }, { status });
}

/**
 * POST /api/saju/report
 * 통합 리포트 생성 라우트: productId → planId 자동 매핑.
 * body: { year, month, day, hour|null, gender:"남"|"여", productId, userName?,
 *         targetYear?, targetMonth?, personB? }
 */
export async function POST(req: NextRequest) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return err("OPENAI_API_KEY が設定されていません。.env.local にキーを入れてください。", 503);
  }

  try {
    const body = await req.json();
    const year = Number(body.year);
    const month = Number(body.month);
    const day = Number(body.day);
    const hour = body.hour === null || body.hour === undefined || body.hour === "" ? null : Number(body.hour);
    const gender: "남" | "여" = body.gender === "여" ? "여" : "남";
    const userName = typeof body.userName === "string" ? body.userName.trim().slice(0, 40) : "";
    const productId = typeof body.productId === "string" ? body.productId : "saju-standard";
    const targetYear = body.targetYear ? Number(body.targetYear) : new Date().getFullYear();
    const targetMonth = body.targetMonth ? Number(body.targetMonth) : new Date().getMonth() + 1;

    if (!Number.isInteger(year) || year < 1900 || year > 2100) return err("year は 1900〜2100 の整数で入力してください");
    if (!Number.isInteger(month) || month < 1 || month > 12) return err("month は 1〜12 の整数で入力してください");
    if (!Number.isInteger(day) || day < 1 || day > 31) return err("day は 1〜31 の整数で入力してください");
    if (hour !== null && (!Number.isInteger(hour) || hour < 0 || hour > 23)) return err("hour は 0〜23 または null");

    // ── 1) 사주 + 용신 + 강약 계산 ──
    const saju = calculateSaju(year, month, day, hour, gender);
    const yongSin = selectYongSin({
      yearPillar: saju.yearPillar,
      monthPillar: saju.monthPillar,
      dayPillar: saju.dayPillar,
      hourPillar: saju.hourPillar,
      gender,
    });
    const strength = judgeDayMasterStrength({
      yearPillar: saju.yearPillar,
      monthPillar: saju.monthPillar,
      dayPillar: saju.dayPillar,
      hourPillar: saju.hourPillar,
      gender,
    });

    // ── 2) plan 결정 ──
    const planId: PlanId = planIdFromProduct(productId);
    const planDef = getPlan(planId);

    // ── 3) 데이터 블록 조립 ──
    const yearlyLuck: YearlyLuck[] = calcYearlyLuckRange(targetYear - 1, targetYear + 2, saju.dayMaster.index);
    const yearlyLuckItems: YearlyLuckItem[] = yearlyLuck.map((y) => ({
      year: y.year,
      stem: { han: y.stem.han },
      branch: { han: y.branch.han },
      tenGod: { name: y.tenGod.name },
      twelveStage: { stage: y.twelveStage.stage, han: y.twelveStage.han },
    }));

    let data;
    if (planDef.needsCompat) {
      // 궁합: 두 사람 입력 필요
      const pb = body.personB as { year: number; month: number; day: number; hour: number | null; gender: "남" | "여"; userName?: string } | undefined;
      if (!pb) return err("相性鑑定には personB（相手の生年月日）が必要です");
      const sajuB = calculateSaju(pb.year, pb.month, pb.day, pb.hour ?? null, pb.gender === "여" ? "여" : "남");
      const genderB = pb.gender === "여" ? "여" as const : "남" as const;
      const inputA = { yearPillar: saju.yearPillar, monthPillar: saju.monthPillar, dayPillar: saju.dayPillar, hourPillar: saju.hourPillar, gender };
      const inputB = { yearPillar: sajuB.yearPillar, monthPillar: sajuB.monthPillar, dayPillar: sajuB.dayPillar, hourPillar: sajuB.hourPillar, gender: genderB };
      const yongSinB = selectYongSin(inputB);
      const now = new Date();
      const ageA = now.getFullYear() - saju.lunarDate.year;
      const ageB = now.getFullYear() - sajuB.lunarDate.year;
      const compat: CompatibilityResult = calculateFullCompatibility(
        inputA, inputB,
        yongSin, yongSinB,
        saju.gyeokGuk?.name ?? null,
        sajuB.gyeokGuk?.name ?? null,
        saju.majorLuck.map((d) => ({ pillar: d.pillar, startAge: d.startAge, endAge: d.endAge })),
        sajuB.majorLuck.map((d) => ({ pillar: d.pillar, startAge: d.startAge, endAge: d.endAge })),
        ageA, ageB,
        "연애"
      );
      const blockA = toSajuDataBlock(saju, yongSin, strength, { year, month, day, hour, gender }, { yearlyLuck: yearlyLuckItems });
      const personLabel = (name: string | undefined, fallback: string): string => {
        const clean = (name ?? "").trim().replace(/[様さん]+$/u, "");
        return clean ? `${clean}さん` : fallback;
      };
      const blockB = toSajuDataBlock(
        sajuB, yongSinB, null,
        { year: pb.year, month: pb.month, day: pb.day, hour: pb.hour ?? null, gender: pb.gender === "여" ? "여" : "남" },
        { yearlyLuck: [] }
      );
      data = {
        person1: { ...blockA, label: personLabel(userName, "Aさん") },
        person2: { ...blockB, label: personLabel(pb.userName, "Bさん") },
        comparison: {
          dayStemRelation: `Aさんの日干 ${saju.dayMaster.han} とBさんの日干 ${sajuB.dayMaster.han} の関係。`,
          dayBranchRelation: `Aさんの日支 ${saju.dayPillar.branch.han} とBさんの日支 ${sajuB.dayPillar.branch.han} の関係。`,
          stemRelations: compat.items.filter((i) => i.category.includes("干")).map((i) => `${i.category}: ${i.description}`),
          branchRelations: compat.items.filter((i) => i.category.includes("支") || i.category.includes("合") || i.category.includes("冲")).map((i) => `${i.category}: ${i.description}`),
          elementComplement: compat.items.filter((i) => i.category.includes("五行")).map((i) => i.detail).join("／"),
          tenGodRelation: compat.items.filter((i) => i.category.includes("十神") || i.category.includes("十星")).map((i) => i.detail).join("／"),
        },
        engine: {
          score: compat.totalScore,
          ratio: compat.ratio,
          grade: compat.grade,
          strengths: compat.strengths,
          weaknesses: compat.weaknesses,
          advice: compat.advice,
        },
      };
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
      data = toSajuDataBlock(saju, yongSin, strength, { year, month, day, hour, gender }, extras);
    }

    // ── 4) GPT 순차 생성 ──
    const report = await generateFullReport({
      apiKey,
      planId,
      data,
      userName,
      onProgress: (done, total, title) => console.log(`[saju/report] ${done}/${total} ${title}`),
    });

    return NextResponse.json({ success: true, report, data });
  } catch (e: unknown) {
    const raw = e instanceof Error ? e.message : "report generation error";
    // 고객에게는 일본어 안내만 노출. 기술 상세는 서버 로그에만 기록.
    let msg = "現在レポートを生成できない状態です。しばらくしてからもう一度お試しください。";
    if (raw.includes("429") || raw.toLowerCase().includes("no credits") || raw.includes("insufficient_quota")) {
      msg = "大変申し訳ございません。現在鑑定文の生成環境が混み合っております。時間をおいてもう一度お試しください。";
    } else if (raw.includes("401")) {
      msg = "大変申し訳ございません。鑑定システムの設定に問題があります。運営までお問い合わせください。";
    }
    console.error("[saju/report] raw error:", raw);
    console.error("[saju/report]", e);
    return err(msg, 502);
  }
}
