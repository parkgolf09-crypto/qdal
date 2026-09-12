import { NextRequest, NextResponse } from "next/server";
import { calculateSaju, calcYearlyLuckRange } from "@/engine/saju-engine";
import { selectYongSin, judgeDayMasterStrength } from "@/engine/yong-sin-calculator";
import { formatSajuJa, splitDetailForDisplay } from "@/lib/manseryeok-ja";
import { buildMonthlySummary } from "@/lib/monthly-summary";
import { buildPersonalSummary } from "@/lib/personal-summary";
import { calculateZiwei } from "@/engine/ziwei-engine";
import {
  analyzeAllNayin,
  analyzeStemRelations as advStemRelations,
  judgeGyeokGuk,
  generateComprehensiveInterpretation,
  formatAdvancedAnalysis,
  getNayin,
  type NayinInfo,
} from "@/engine/saju-advanced";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function err(msg: string, status = 400) {
  return NextResponse.json({ error: msg }, { status });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const year = Number(body.year);
    const month = Number(body.month);
    const day = Number(body.day);
    const hour = body.hour === null || body.hour === undefined || body.hour === "" ? null : Number(body.hour);
    const gender: "남" | "여" = body.gender === "여" ? "여" : "남";

    if (!Number.isInteger(year) || year < 1900 || year > 2100) return err("year는 1900~2100 정수");
    if (!Number.isInteger(month) || month < 1 || month > 12) return err("month는 1~12 정수");
    if (!Number.isInteger(day) || day < 1 || day > 31) return err("day는 1~31 정수");
    if (hour !== null && (!Number.isInteger(hour) || hour < 0 || hour > 23)) return err("hour는 0~23 또는 null");
    if (!["남", "여"].includes(gender)) return err("gender는 남/여");

    // 1) 기본 사주 계산 (십성·운성·신살·대운·오행·격국 포함)
    const saju = calculateSaju(year, month, day, hour, gender);

    // 2) 용신 5법 선정 + 일간 강약 판정
    const yongSin = selectYongSin({
      yearPillar: saju.yearPillar,
      monthPillar: saju.monthPillar,
      dayPillar: saju.dayPillar,
      hourPillar: saju.hourPillar,
      gender,
    });
    const dayMasterStrength = judgeDayMasterStrength({
      yearPillar: saju.yearPillar,
      monthPillar: saju.monthPillar,
      dayPillar: saju.dayPillar,
      hourPillar: saju.hourPillar,
      gender,
    });

    // 3) 납음·천간관계·격국·종합해석 (saju-advanced)
    const nayin = analyzeAllNayin(saju.yearPillar, saju.monthPillar, saju.dayPillar, saju.hourPillar);
    const allStemIdxs = [
      saju.yearPillar.stemIndex,
      saju.monthPillar.stemIndex,
      saju.dayPillar.stemIndex,
      ...(saju.hourPillar ? [saju.hourPillar.stemIndex] : []),
    ];
    const stemPositions = ["년간", "월간", "일간", ...(saju.hourPillar ? ["시간"] : [])];
    const stemRelations = advStemRelations(allStemIdxs, stemPositions);
    const strong = yongSin.yongSinPresence.status === "강함";
    const gyeokGuk = judgeGyeokGuk(saju.dayMaster.index, saju.monthPillar.branchIndex, strong ? "강" : "약");
    const interpretation = generateComprehensiveInterpretation(
      saju.dayMaster.index,
      saju.yearPillar.branchIndex,
      saju.monthPillar.branchIndex,
      saju.dayPillar.branchIndex,
      saju.hourPillar?.branchIndex ?? null,
      gyeokGuk,
      nayin.day
    );

    // 4) 세운 5년 (2026~2030)
    const yearlyLuck = calcYearlyLuckRange(2026, 2030, saju.dayMaster.index);

    // 5) 심화 포맷 (프리미엄 등급에서 사용)
    const advancedText = formatAdvancedAnalysis(nayin, stemRelations, gyeokGuk, interpretation);

    // 6) 자미두수 계산 (사주원국과 같은 입력으로 — 시각 미상이면 unavailable)
    const ziwei = calculateZiwei(year, month, day, hour, gender);

    // 7) 만세력 텍스트 — 결과 화면 표시용은 일본어 (GPT 프롬프트는 별도 데이터블록 사용)
    //    사주 명식 + 독해 가이드 + 자미두수 섹션이 3부 구성으로 들어간다
    const manseryeokText = formatSajuJa(saju, { gender, ziwei });

    return NextResponse.json({
      saju,
      yongSin,
      nayin,
      stemRelations,
      gyeokGuk,
      interpretation,
      yearlyLuck,
      advancedText,
      /** 원자료+해설+자미두수가 포함된 전체 텍스트 (PDF·GPT 등에서 사용) */
      manseryeokText,
      /** 화면 카드 렌더링용 구조 분해 (원자료/대화형 해설/주의사항/자미두수) */
      manseryeokBlocks: splitDetailForDisplay(manseryeokText),
      ziwei,
      /** 월간운세 상품용 무료 요약 (계산 엔진 기반·GPT 불사용) */
      monthlySummary: buildMonthlySummary(saju, String(body.userName ?? ""), gender),
      /** 결과 페이지 개인화 해석 (후킹·강점·주의 패턴·대운·신살·용어 4단 해설) */
      personalSummary: buildPersonalSummary({
        saju,
        yongSin,
        strength: dayMasterStrength,
        userName: String(body.userName ?? ""),
        gender,
      }),
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "사주 계산 오류";
    return err(msg, 500);
  }
}
