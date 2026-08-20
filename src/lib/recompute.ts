import { prisma } from "@/lib/prisma";
import { computeMonthlySnapshot } from "@/lib/calculation";

/**
 * Recompute the whole basis chain for ONE period after any edit inside it
 * (income/deduction/allocation changed). PERCENTAGE items are re-derived
 * from their stored percentage; FIXED items keep their stored amount.
 * Other periods are never touched.
 */
export async function recomputePeriod(periodId: string) {
  const period = await prisma.monthlyPeriod.findUnique({
    where: { id: periodId },
    include: { incomes: true, allocations: true },
  });
  if (!period) return;

  const snapshot = computeMonthlySnapshot(
    period.incomes.map((i) => ({
      id: i.id,
      title: i.title,
      type: i.type,
      amount: i.amount,
      deductionType: i.deductionType,
      percentageValue: i.percentageValue,
      targetIncomeId: i.targetIncomeId,
    })),
    period.allocations.map((a) => ({
      id: a.id,
      title: a.title,
      group: a.group,
      allocationType: a.allocationType,
      percentageValue: a.percentageValue,
      fixedValue: a.allocatedAmount,
    })),
  );

  await prisma.$transaction([
    prisma.monthlyPeriod.update({
      where: { id: periodId },
      data: { totalNetIncome: snapshot.basisB },
    }),
    ...snapshot.incomes.map((i) =>
      prisma.incomeItem.update({
        where: { id: i.id as string },
        data: { amount: i.amount },
      }),
    ),
    ...snapshot.allocations.map((a) =>
      prisma.budgetAllocation.update({
        where: { id: a.id as string },
        data: { allocatedAmount: a.allocatedAmount },
      }),
    ),
  ]);
}
