import { NextResponse } from "next/server";
import type { AllocationType, GroupType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { recomputePeriod } from "@/lib/recompute";

export const dynamic = "force-dynamic";
export const runtime = "edge";

/**
 * PATCH /api/allocations/[id] — edit one snapshotted allocation.
 * Stored semantics: PERCENTAGE rows keep percentageValue (amount derived
 * from their group base); FIXED rows keep allocatedAmount as the nominal.
 * After the edit the whole basis chain of THIS period is recomputed.
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  let body: {
    title?: string;
    group?: GroupType;
    allocationType?: AllocationType;
    percentageValue?: number;
    fixedValue?: number;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const allocation = await prisma.budgetAllocation.findUnique({
    where: { id },
  });
  if (!allocation) {
    return NextResponse.json(
      { error: "Alokasi tidak ditemukan" },
      { status: 404 },
    );
  }

  const nextType = body.allocationType ?? allocation.allocationType;
  await prisma.budgetAllocation.update({
    where: { id },
    data: {
      ...(body.title !== undefined ? { title: body.title } : {}),
      ...(body.group ? { group: body.group } : {}),
      ...(body.allocationType ? { allocationType: body.allocationType } : {}),
      ...(nextType === "PERCENTAGE"
        ? body.percentageValue !== undefined || body.allocationType
          ? { percentageValue: body.percentageValue ?? allocation.percentageValue ?? 0 }
          : {}
        : body.fixedValue !== undefined || body.allocationType
          ? {
              percentageValue: null,
              allocatedAmount: body.fixedValue ?? allocation.allocatedAmount,
            }
          : {}),
    },
  });

  await recomputePeriod(allocation.periodId);

  const updated = await prisma.budgetAllocation.findUnique({ where: { id } });
  return NextResponse.json(updated);
}

/** DELETE /api/allocations/[id] — remove one allocation, then recompute. */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const allocation = await prisma.budgetAllocation.findUnique({ where: { id } });
  if (!allocation) {
    return NextResponse.json(
      { error: "Alokasi tidak ditemukan" },
      { status: 404 },
    );
  }

  await prisma.budgetAllocation.delete({ where: { id } });
  await recomputePeriod(allocation.periodId);

  return NextResponse.json({ ok: true });
}
