import { NextResponse } from "next/server";
import { eq, desc, asc } from "drizzle-orm";
import { getDb } from "@/db";
import { monthlyPeriod, incomeItem, budgetAllocation, monthlyTodo } from "@/db/schema";

export const dynamic = "force-dynamic";
export const runtime = "edge";

/**
 * SRD 5.2: GET /api/periods/[monthYear]
 * Full financial snapshot: net income, snapshotted allocations
 * (with loans), income items, and todo checklist.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ monthYear: string }> },
) {
  const { monthYear } = await params;
  const db = getDb();

  const period = await db.query.monthlyPeriod.findFirst({
    where: eq(monthlyPeriod.monthYear, monthYear),
    with: {
      // INCOME rows first (I > D alphabetically, so desc puts them on top)
      incomes: { orderBy: [desc(incomeItem.type)] },
      allocations: {
        orderBy: [asc(budgetAllocation.group), asc(budgetAllocation.title)],
      },
      todos: { orderBy: [asc(monthlyTodo.taskName)] },
    },
  });

  if (!period) {
    return NextResponse.json(
      { error: `Periode ${monthYear} tidak ditemukan` },
      { status: 404 },
    );
  }

  return NextResponse.json(period);
}

/**
 * DELETE /api/periods/[monthYear] — remove the whole month snapshot.
 * Kasbon are standalone and are NOT affected by deleting a period.
 */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ monthYear: string }> },
) {
  const { monthYear } = await params;
  const db = getDb();

  const period = await db.query.monthlyPeriod.findFirst({
    where: eq(monthlyPeriod.monthYear, monthYear),
  });
  if (!period) {
    return NextResponse.json(
      { error: `Periode ${monthYear} tidak ditemukan` },
      { status: 404 },
    );
  }

  await db.delete(monthlyPeriod).where(eq(monthlyPeriod.monthYear, monthYear));

  return NextResponse.json({ ok: true });
}
