import { NextRequest, NextResponse } from "next/server";
import { calculateSaju, formatSaju } from "@/engine/saju-engine";
import { selectYongSin } from "@/engine/yong-sin-calculator";
import {
  calculateCompatibility,
  formatCompatibility,
} from "@/engine/compatibility-calculator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function err(msg: string, status = 400) {
  return NextResponse.json({ error: msg }, { status });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const a = body.a ?? {};
    const b = body.b ?? {};
    const relationType: "연애" | "결혼" | "사업" | "친구" | "일반" = [
      "연애", "결혼", "사업", "친구", "일반",
    ].includes(body.relationType)
      ? body.relationType
      : "연애";

    const mk = (p: Record<string, unknown>) => {
      const year = Number(p.year);
      const month = Number(p.month);
      const day = Number(p.day);
      const hour =
        p.hour === null || p.hour === undefined || p.hour === "" ? null : Number(p.hour);
      const gender: "남" | "여" = p.gender === "여" ? "여" : "남";
      if (!Number.isInteger(year) || year < 1900 || year > 2100) throw new Error("year 1900~2100");
      if (!Number.isInteger(month) || month < 1 || month > 12) throw new Error("month 1~12");
      if (!Number.isInteger(day) || day < 1 || day > 31) throw new Error("day 1~31");
      if (hour !== null && (!Number.isInteger(hour) || hour < 0 || hour > 23))
        throw new Error("hour 0~23");
      return { year, month, day, hour, gender };
    };

    const pa = mk(a);
    const pb = mk(b);
    const nameA = typeof a.userName === "string" && a.userName.trim() ? a.userName.trim().slice(0, 40) : "Aさん";
    const nameB = typeof b.userName === "string" && b.userName.trim() ? b.userName.trim().slice(0, 40) : "Bさん";
    const sajuA = calculateSaju(pa.year, pa.month, pa.day, pa.hour, pa.gender);
    const sajuB = calculateSaju(pb.year, pb.month, pb.day, pb.hour, pb.gender);
    const yongA = selectYongSin({
      yearPillar: sajuA.yearPillar,
      monthPillar: sajuA.monthPillar,
      dayPillar: sajuA.dayPillar,
      hourPillar: sajuA.hourPillar,
      gender: pa.gender,
    });
    const yongB = selectYongSin({
      yearPillar: sajuB.yearPillar,
      monthPillar: sajuB.monthPillar,
      dayPillar: sajuB.dayPillar,
      hourPillar: sajuB.hourPillar,
      gender: pb.gender,
    });

    const result = calculateCompatibility(
      {
        yearPillar: sajuA.yearPillar,
        monthPillar: sajuA.monthPillar,
        dayPillar: sajuA.dayPillar,
        hourPillar: sajuA.hourPillar,
        gender: pa.gender,
      },
      {
        yearPillar: sajuB.yearPillar,
        monthPillar: sajuB.monthPillar,
        dayPillar: sajuB.dayPillar,
        hourPillar: sajuB.hourPillar,
        gender: pb.gender,
      },
      yongA,
      yongB,
      sajuA.gyeokGuk?.name ?? null,
      sajuB.gyeokGuk?.name ?? null,
      sajuA.majorLuck.map((d) => ({ pillar: d.pillar, startAge: d.startAge, endAge: d.endAge })),
      sajuB.majorLuck.map((d) => ({ pillar: d.pillar, startAge: d.startAge, endAge: d.endAge })),
      new Date().getFullYear() - pa.year,
      new Date().getFullYear() - pb.year,
      relationType
    );

    return NextResponse.json({
      score: result.totalScore,
      ratio: result.ratio,
      grade: result.grade,
      interpretation: result.interpretation,
      strengths: result.strengths,
      weaknesses: result.weaknesses,
      advice: result.advice,
      items: result.items,
      formatted: formatCompatibility(result),
      personA: { name: nameA, birth: { year: pa.year, month: pa.month, day: pa.day, hour: pa.hour, gender: pa.gender } },
      personB: { name: nameB, birth: { year: pb.year, month: pb.month, day: pb.day, hour: pb.hour, gender: pb.gender } },
      sajuA: { name: nameA, pillars: [sajuA.yearPillar, sajuA.monthPillar, sajuA.dayPillar, sajuA.hourPillar], text: formatSaju(sajuA) },
      sajuB: { name: nameB, pillars: [sajuB.yearPillar, sajuB.monthPillar, sajuB.dayPillar, sajuB.hourPillar], text: formatSaju(sajuB) },
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "궁합 계산 오류";
    return err(msg, 500);
  }
}
