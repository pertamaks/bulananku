import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { monthlyPeriod, budgetAllocation } from "@/db/schema";
import type { GroupType, AllocationType } from "@/lib/types";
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

  const db = getDb();

  const period = await db.query.monthlyPeriod.findFirst({
    where: eq(monthlyPeriod.id, body.periodId),
  });

  if (!period) {
    return NextResponse.json(
      { error: "Periode tidak ditemukan" },
      { status: 404 },
    );
  }

  const newId = crypto.randomUUID();
  await db.insert(budgetAllocation).values({
    id: newId,
    periodId: body.periodId,
    title: body.title,
    group: body.group,
    allocationType: body.allocationType ?? "PERCENTAGE",
    percentageValue: body.percentageValue ?? 0,
    allocatedAmount: body.amount,
  });

  await recomputePeriod(db, period.id);

  const created = await db.query.budgetAllocation.findFirst({
    where: eq(budgetAllocation.id, newId),
  });

  return NextResponse.json(created, { status: 201 });
}
