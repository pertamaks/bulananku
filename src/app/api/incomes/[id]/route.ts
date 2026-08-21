import { NextResponse } from "next/server";
import type { AllocationType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { recomputePeriod } from "@/lib/recompute";

export const dynamic = "force-dynamic";
export const runtime = "edge";

/**
 * PATCH /api/incomes/[id] — edit one income/deduction item.
 * After the edit the whole basis chain of THIS period is recomputed
 * (other periods untouched). Body:
 * - INCOME rows:  { title?, amount? }
 * - DEDUCTION:    { title?, type?, amount?, deductionType?, percentageValue? }
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  let body: {
    title?: string;
    amount?: number;
    type?: "INCOME" | "DEDUCTION";
    deductionType?: AllocationType;
    percentageValue?: number;
    targetIncomeId?: string | null;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const item = await prisma.incomeItem.findUnique({ where: { id } });
  if (!item) {
    return NextResponse.json(
      { error: "Item pemasukan tidak ditemukan" },
      { status: 404 },
    );
  }

  await prisma.incomeItem.update({
    where: { id },
    data: {
      ...(body.title !== undefined ? { title: body.title } : {}),
      ...(body.type ? { type: body.type } : {}),
      ...(typeof body.amount === "number" ? { amount: body.amount } : {}),
      ...(body.deductionType
        ? { deductionType: body.deductionType }
        : {}),
      ...(body.percentageValue !== undefined
        ? { percentageValue: body.percentageValue }
        : {}),
      ...(body.targetIncomeId !== undefined
        ? { targetIncomeId: body.targetIncomeId }
        : {}),
    },
  });

  await recomputePeriod(item.periodId);

  const updated = await prisma.incomeItem.findUnique({ where: { id } });
  return NextResponse.json(updated);
}

/** DELETE /api/incomes/[id] — remove one item, then recompute the chain. */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const item = await prisma.incomeItem.findUnique({ where: { id } });
  if (!item) {
    return NextResponse.json(
      { error: "Item pemasukan tidak ditemukan" },
      { status: 404 },
    );
  }

  await prisma.incomeItem.delete({ where: { id } });
  await recomputePeriod(item.periodId);

  return NextResponse.json({ ok: true });
}
