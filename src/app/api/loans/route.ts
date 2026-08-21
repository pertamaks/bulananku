import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { deriveLoanStatus } from "@/lib/calculation";

export const dynamic = "force-dynamic";
export const runtime = "edge";

/** List all kasbon (standalone — not tied to any monthly period). */
export async function GET() {
  const loans = await prisma.internalLoan.findMany({
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
  });
  return NextResponse.json(loans);
}

/**
 * POST /api/loans — add a standalone internal loan (kasbon).
 * sourceName is a free label of the savings bucket (e.g., "Tabungan Rumah").
 */
export async function POST(request: Request) {
  let body: {
    sourceName?: string;
    itemName?: string;
    totalAmount?: number;
    termMonths?: number;
    monthlyInstallment?: number;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const {
    sourceName,
    itemName,
    totalAmount,
    termMonths,
    monthlyInstallment,
  } = body;

  if (
    !sourceName?.trim() ||
    !itemName?.trim() ||
    typeof totalAmount !== "number" ||
    totalAmount <= 0
  ) {
    return NextResponse.json(
      { error: "Sumber, nama item, dan total pinjaman wajib diisi" },
      { status: 400 },
    );
  }

  const months = Math.max(0, Math.floor(termMonths ?? 0));
  const installment = Math.max(0, monthlyInstallment ?? 0);

  // SRD 3.4: derive status from paid months vs term.
  const status = deriveLoanStatus({
    termMonths: months,
    paidMonths: 0,
    totalAmount,
    monthlyInstallment: installment,
  });

  const loan = await prisma.internalLoan.create({
    data: {
      sourceName: sourceName.trim(),
      itemName: itemName.trim(),
      totalAmount,
      termMonths: months,
      paidMonths: 0,
      monthlyInstallment: installment,
      status,
    },
  });

  return NextResponse.json(loan, { status: 201 });
}
