Berikut adalah dokumen **Software Requirement Document (SRD) - bulananku**

```markdown
# Software Requirement Document (SRD)
## Project Name: Home Finance Management Web App

---

## 1. Executive Summary & Objective

Build a lightweight, highly secure, single-user household financial management web application. The system transitions an existing multi-sheet Excel financial model into a web dashboard, focusing on monthly net income calculation, dynamic percentage-based allocation, internal debt/loan tracking (Kasbon Tabungan), and early-month operational checklists.

---

## 2. Core Architecture & Tech Stack Specifications

- **Framework:** Next.js (App Router, TypeScript)
- **Styling UI:** Tailwind CSS, shadcn/ui components
- **Database & ORM:** SQLite / Cloudflare D1 managed via **Prisma ORM**
- **Deployment Target:** Cloudflare Pages / Workers
- **Authentication:** Network-level Authentication via Cloudflare Zero Trust (Access Control) / Single-user Auth

---

## 3. Critical Business Logic Requirements

### 3.1 Historical Data Isolation (Snapshot Concept)
- **Requirement:** Changing default allocation percentages or fixed settings in current or future months **MUST NOT** affect historical records.
- **Implementation:** When a monthly period is initialized, calculated allocation amounts (in IDR) and the specific percentage applied at that time must be permanently saved (*snapshotted*) as static rows in the database for that period.

### 3.2 Net Income Formula
```text
Total Net Income = Sum(INCOME Items) - Sum(DEDUCTION Items)

```

* **INCOME Items:** Gaji Mas, Gaji Adek, Bonus, etc.
* **DEDUCTION Items:** Tanggungan Ortu, Tanggungan CC, KPR, Cicilan, etc.

### 3.3 Allocation Rules

Each allocation belongs to either **TABUNGAN** (Savings) or **PENGELUARAN** (Expenses).

* **PERCENTAGE Type:** `Allocated Amount = Total Net Income * (Percentage / 100)`
* **FIXED Type:** `Allocated Amount = Fixed Value`

### 3.4 Internal Loan Tracker (Kasbon Tabungan)

* Tracks internal loans taken from specific savings buckets (e.g., buying electronics using "Tabungan Rumah").
* Calculates remaining balance: `Remaining = Total Amount - (Paid Months * Monthly Installment)`.
* Updates status to `LUNAS` automatically when `Paid Months == Term Months` or `Remaining == 0`.

### 3.5 Monthly To-Do Checklist

* Early-month operational tasks (e.g., Transfer Malang, Isi Kartu Belanja, Bayar Kasbon).
* Supports simple state toggling (`Boolean: true / false`).

---

## 4. Database Schema Specification (Prisma ORM)

```prisma
datasource db {
  provider = "sqlite"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}

model MonthlyPeriod {
  id              String             @id @default(uuid())
  monthYear       String             @unique // Format: "YYYY-MM" (e.g., "2026-08")
  totalNetIncome  Float              @default(0)
  incomes         IncomeItem[]
  allocations     BudgetAllocation[]
  todos           MonthlyTodo[]
  createdAt       DateTime           @default(now())
  updatedAt       DateTime           @updatedAt
}

enum IncomeType {
  INCOME
  DEDUCTION
}

model IncomeItem {
  id              String        @id @default(uuid())
  periodId        String
  period          MonthlyPeriod @relation(fields: [periodId], references: [id], onDelete: Cascade)
  title           String        // e.g., "Gaji Mas", "Tanggungan Ortu"
  amount          Float         @default(0)
  type            IncomeType    @default(INCOME)
}

enum GroupType {
  TABUNGAN
  PENGELUARAN
}

enum AllocationType {
  PERCENTAGE
  FIXED
}

model BudgetAllocation {
  id              String         @id @default(uuid())
  periodId        String
  period          MonthlyPeriod  @relation(fields: [periodId], references: [id], onDelete: Cascade)
  title           String         // e.g., "Tabungan Anak", "Listrik"
  group           GroupType
  allocationType  AllocationType
  percentageValue Float?         // e.g., 10 for 10%
  allocatedAmount Float          @default(0) // Static snapshotted IDR amount
  loans           InternalLoan[]
}

enum LoanStatus {
  LUNAS
  BELUM_LUNAS
}

model InternalLoan {
  id                  String           @id @default(uuid())
  sourceAllocationId  String
  sourceAllocation    BudgetAllocation @relation(fields: [sourceAllocationId], references: [id])
  itemName            String           // e.g., "iPhone", "Skuter"
  totalAmount         Float
  termMonths          Int              // Total Tenure
  paidMonths          Int              @default(0)
  monthlyInstallment  Float
  status              LoanStatus       @default(BELUM_LUNAS)
  createdAt           DateTime         @default(now())
}

model MonthlyTodo {
  id              String        @id @default(uuid())
  periodId        String
  period          MonthlyPeriod @relation(fields: [periodId], references: [id], onDelete: Cascade)
  taskName        String        // e.g., "Transfer Malang", "Isi Kartu Belanja"
  isDone          Boolean       @default(false)
}

```

---

## 5. API & Functional Specifications

### 5.1 POST `/api/periods` (Initialize New Month)

* **Input:** `monthYear` (string), `incomes` (array), `allocationSettings` (array), `todos` (array).
* **Process:**
1. Calculate `totalNetIncome`.
2. Compute allocation amounts based on settings.
3. Create `MonthlyPeriod` along with relation entries in a single database transaction.


* **Output:** Created period object with snapshotted allocations.

### 5.2 GET `/api/periods/[monthYear]`

* Retrieves full financial snapshot for a specific month, including net income, snapshotted allocations, loan status, and todo checklist.

### 5.3 PATCH `/api/todos/[id]`

* Toggle `isDone` status of a specific task.

### 5.4 POST `/api/loans`

* Add a new internal loan attached to a specific `BudgetAllocation` source.

---

## 6. Directory & File Structure Plan

```text
├── REQUIREMENTS.md
├── prisma/
│   └── schema.prisma
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── loans/
│   │   │   │   └── route.ts
│   │   │   ├── periods/
│   │   │   │   ├── [monthYear]/
│   │   │   │   │   └── route.ts
│   │   │   │   └── route.ts
│   │   │   └── todos/
│   │   │       └── [id]/
│   │   │           └── route.ts
│   │   ├── layout.tsx
│   │   └── page.tsx
│   ├── components/
│   │   ├── AllocationTable.tsx
│   │   ├── IncomeSection.tsx
│   │   ├── LoanTracker.tsx
│   │   ├── MonthSelector.tsx
│   │   └── TodoChecklist.tsx
│   └── lib/
│       ├── calculation.ts
│       └── prisma.ts

```

```

```