import type {
  AllocationType,
  BudgetAllocation,
  GroupType,
  IncomeItem,
  IncomeType,
  MonthlyPeriod,
  MonthlyTodo,
} from "@prisma/client";

/** GET /api/periods/[monthYear] response (kasbon is standalone, not included) */
export type PeriodSnapshot = MonthlyPeriod & {
  incomes: IncomeItem[];
  allocations: BudgetAllocation[];
  todos: MonthlyTodo[];
};

/** GET /api/periods response */
export type PeriodSummary = Pick<
  MonthlyPeriod,
  "id" | "monthYear" | "totalNetIncome"
>;

/** POST /api/periods payload — todos omitted = seed from active templates */
export type NewPeriodPayload = {
  monthYear: string;
  incomes: {
    title: string;
    amount: number;
    type: IncomeType;
    deductionType?: AllocationType;
    percentageValue?: number | null;
    targetIncomeId?: string | null;
  }[];
  allocationSettings: {
    title: string;
    group: GroupType;
    allocationType: AllocationType;
    percentageValue: number | null;
    fixedValue: number | null;
  }[];
  todos?: { taskName: string }[];
};

/** Editable draft rows inside the new-period dialog */
export type DraftIncome = {
  id: string;
  title: string;
  type: IncomeType;
  // only meaningful for DEDUCTION rows: how the value is applied
  deductionType: AllocationType;
  // nominal for INCOME/FIXED rows; percentage for PERCENTAGE deductions
  value: string;
  targetIncomeId?: string | null;
};
export type DraftAllocation = {
  id: string;
  title: string;
  group: GroupType;
  allocationType: AllocationType;
  value: string;
};
