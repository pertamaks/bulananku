import { NextResponse } from "next/server";
import type { GroupType, AllocationType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { recomputePeriod } from "@/lib/recompute";

export const dynamic = "force-dynamic";
export const runtime = "edge";

/**
 * POST /api/allocations — add a new allocation item (Tabungan / Pengeluaran).
 * Body: { periodId, title, amount, group, allocationType?, percentageValue? }
 */
export async function POST(request: Request) {
  let body: {
    periodId: string;
    title: string;
    amount: number;
    group: GroupType;
    allocationType?: AllocationType;
    percentageValue?: number;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.periodId || !body.title || body.amount === undefined || !body.group) {
    return NextResponse.json(
      { error: "Field periodId, title, amount, dan group wajib diisi" },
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

  const newAllocation = await prisma.budgetAllocation.create({
    data: {
      periodId: body.periodId,
      title: body.title,
      group: body.group,
      allocationType: body.allocationType ?? "PERCENTAGE",
      percentageValue: body.percentageValue ?? 0,
      allocatedAmount: body.amount,
    },
  });

  await recomputePeriod(period.id);

  return NextResponse.json(newAllocation, { status: 201 });
}
