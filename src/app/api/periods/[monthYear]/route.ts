import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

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

  const period = await prisma.monthlyPeriod.findUnique({
    where: { monthYear },
    include: {
      // INCOME rows first (I > D alphabetically, so desc puts them on top)
      incomes: { orderBy: { type: "desc" } },
      allocations: {
        orderBy: [{ group: "asc" }, { title: "asc" }],
      },
      todos: { orderBy: { taskName: "asc" } },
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

  const period = await prisma.monthlyPeriod.findUnique({
    where: { monthYear },
  });
  if (!period) {
    return NextResponse.json(
      { error: `Periode ${monthYear} tidak ditemukan` },
      { status: 404 },
    );
  }

  await prisma.monthlyPeriod.delete({ where: { monthYear } });

  return NextResponse.json({ ok: true });
}
