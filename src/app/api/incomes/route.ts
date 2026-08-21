import { NextResponse } from "next/server";
import type { IncomeType, AllocationType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { recomputePeriod } from "@/lib/recompute";

export const dynamic = "force-dynamic";
export const runtime = "edge";

/**
 * POST /api/incomes — add a new income/deduction item to a period.
 * Body: { periodId, title, amount, type, deductionType?, percentageValue?, targetIncomeId? }
 */
export async function POST(request: Request) {
  let body: {
    periodId: string;
    title: string;
    amount: number;
    type: IncomeType;
    deductionType?: AllocationType;
    percentageValue?: number;
    targetIncomeId?: string | null;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.periodId || !body.title || body.amount === undefined || !body.type) {
    return NextResponse.json(
      { error: "Field periodId, title, amount, dan type wajib diisi" },
      { status: 400 },
    );
  }

  const period = await prisma.monthlyPeriod.findUnique({
    where: { id: body.periodId },
  });

  if (!period) {
    return NextResponse.json(
      { error: "Periode tidak ditemukan" },
      { status: 404 },
    );
  }

  const newIncome = await prisma.incomeItem.create({
    data: {
      periodId: body.periodId,
      title: body.title,
      amount: body.amount,
      type: body.type,
      deductionType: body.deductionType ?? "FIXED",
      percentageValue: body.percentageValue ?? 0,
      targetIncomeId: body.targetIncomeId ?? null,
    },
  });

  await recomputePeriod(period.id);

  return NextResponse.json(newIncome, { status: 201 });
}
