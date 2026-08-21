import { NextResponse } from "next/server";
import type { AllocationType, GroupType, IncomeType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { computeMonthlySnapshot } from "@/lib/calculation";

export const dynamic = "force-dynamic";
export const runtime = "edge";

const MONTH_YEAR_RE = /^\d{4}-\d{2}$/;

type IncomeInput = {
  title: string;
  amount: number;
  type: IncomeType;
  deductionType?: AllocationType;
  percentageValue?: number | null;
  targetIncomeId?: string | null;
};
type AllocationSettingInput = {
  title: string;
  group: GroupType;
  allocationType: AllocationType;
  percentageValue?: number | null;
  fixedValue?: number;
};
type TodoInput = { taskName: string };

/**
 * POST /api/periods — initialize a new month using the basis chain:
 * A = Σ pemasukan; B = A − potongan; C = B − tabungan;
 * sisa = C − pengeluaran (uang bulanan tidak teralokasi).
 * All amounts are snapshotted for this period (SRD 3.1).
 */
export async function POST(request: Request) {
  let body: {
    monthYear?: string;
    incomes?: IncomeInput[];
    allocationSettings?: AllocationSettingInput[];
    todos?: TodoInput[];
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { monthYear, incomes = [], allocationSettings = [] } = body;

  if (!monthYear || !MONTH_YEAR_RE.test(monthYear)) {
    return NextResponse.json(
      { error: 'monthYear must be in "YYYY-MM" format' },
      { status: 400 },
    );
  }

  const existing = await prisma.monthlyPeriod.findUnique({
    where: { monthYear },
  });
  if (existing) {
    return NextResponse.json(
      { error: `Periode ${monthYear} sudah ada` },
      { status: 409 },
    );
  }

  // When no explicit todo list is sent, seed from the active templates
  // ("To-Do Awal Bulan" master list).
  let todos = body.todos;
  if (todos === undefined) {
    const templates = await prisma.todoTemplate.findMany({
      where: { isActive: true },
      orderBy: { createdAt: "asc" },
    });
    todos = templates.map((t) => ({ taskName: t.taskName }));
  }

  const snapshot = computeMonthlySnapshot(
    incomes.map((item) => ({
      title: item.title,
      type: item.type,
      amount: item.amount,
      deductionType:
        item.type === "DEDUCTION" ? (item.deductionType ?? "FIXED") : "FIXED",
      percentageValue:
        item.type === "DEDUCTION" && item.deductionType === "PERCENTAGE"
          ? (item.percentageValue ?? 0)
          : null,
      targetIncomeId:
        item.type === "DEDUCTION" && item.deductionType === "PERCENTAGE"
          ? item.targetIncomeId
          : null,
    })),
    allocationSettings.map((setting) => ({
      title: setting.title,
      group: setting.group,
      allocationType: setting.allocationType,
      percentageValue:
        setting.allocationType === "PERCENTAGE"
          ? (setting.percentageValue ?? 0)
          : null,
      fixedValue: setting.allocationType === "FIXED" ? (setting.fixedValue ?? 0) : null,
    })),
  );

  const period = await prisma.$transaction(async (tx) => {
    const created = await tx.monthlyPeriod.create({
      data: { monthYear, totalNetIncome: snapshot.basisB },
    });
    if (snapshot.incomes.length > 0) {
      await tx.incomeItem.createMany({
        data: snapshot.incomes.map((item) => ({
          periodId: created.id,
          title: item.title,
          amount: item.amount,
          type: item.type,
          deductionType: item.deductionType,
          percentageValue: item.percentageValue,
          targetIncomeId: item.targetIncomeId,
        })),
      });
    }
    if (snapshot.allocations.length > 0) {
      await tx.budgetAllocation.createMany({
        data: snapshot.allocations.map((item) => ({
          periodId: created.id,
          title: item.title,
          group: item.group,
          allocationType: item.allocationType,
          percentageValue: item.percentageValue,
          allocatedAmount: item.allocatedAmount,
        })),
      });
    }
    if (todos.length > 0) {
      await tx.monthlyTodo.createMany({
        data: todos.map((todo) => ({
          periodId: created.id,
          taskName: todo.taskName,
        })),
      });
    }
    return tx.monthlyPeriod.findUniqueOrThrow({
      where: { id: created.id },
      include: { incomes: true, allocations: true, todos: true },
    });
  });

  return NextResponse.json(period, { status: 201 });
}

/** List all periods (for the month selector). */
export async function GET() {
  const periods = await prisma.monthlyPeriod.findMany({
    orderBy: { monthYear: "desc" },
    select: { id: true, monthYear: true, totalNetIncome: true },
  });
  return NextResponse.json(periods);
}
