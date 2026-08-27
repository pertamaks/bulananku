import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { internalLoan } from "@/db/schema";
import { calculateLoanRemaining, deriveLoanStatus } from "@/lib/calculation";

export const dynamic = "force-dynamic";
export const runtime = "edge";

/**
 * PATCH /api/loans/[id]
 * - { action: "pay" | "unpay" } -> record one installment
 * - edit fields (sourceName, itemName, totalAmount, termMonths,
 *   monthlyInstallment, paidMonths) -> update and re-derive status.
 *
 * SRD 3.4: status flips to LUNAS automatically when
 * Paid Months == Term Months or Remaining == 0.
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  let body: {
    action?: string;
    sourceName?: string;
    itemName?: string;
    totalAmount?: number;
    termMonths?: number;
    monthlyInstallment?: number;
    paidMonths?: number;
  } = {};
  try {
    body = await request.json();
  } catch {
    body = { action: "pay" };
  }

  const db = getDb();
  const loan = await db.query.internalLoan.findFirst({
    where: eq(internalLoan.id, id),
  });
  if (!loan) {
    return NextResponse.json({ error: "Kasbon tidak ditemukan" }, { status: 404 });
  }

  if (body.action === "pay" || body.action === "unpay") {
    if (loan.status === "LUNAS" && body.action === "pay") {
      return NextResponse.json({
        ...loan,
        remaining: calculateLoanRemaining(loan),
      });
    }
    const delta = body.action === "unpay" ? -1 : 1;
    const paidMonths = Math.max(0, loan.paidMonths + delta);
    const newStatus = deriveLoanStatus({ ...loan, paidMonths });

    await db
      .update(internalLoan)
      .set({
        paidMonths,
        status: newStatus,
      })
      .where(eq(internalLoan.id, id));

    const updated = await db.query.internalLoan.findFirst({
      where: eq(internalLoan.id, id),
    });
    if (!updated) return NextResponse.json({ error: "Not found" }, { status: 404 });

    return NextResponse.json({
      ...updated,
      remaining: calculateLoanRemaining(updated),
    });
  }

  if (body.itemName !== undefined && !body.itemName.trim()) {
    return NextResponse.json(
      { error: "Nama item wajib diisi" },
      { status: 400 },
    );
  }

  const next = {
    sourceName: body.sourceName?.trim() || loan.sourceName,
    itemName: body.itemName?.trim() || loan.itemName,
    totalAmount: typeof body.totalAmount === "number" ? body.totalAmount : loan.totalAmount,
    termMonths:
      typeof body.termMonths === "number"
        ? Math.max(0, Math.floor(body.termMonths))
        : loan.termMonths,
    paidMonths:
      typeof body.paidMonths === "number"
        ? Math.max(0, Math.floor(body.paidMonths))
        : loan.paidMonths,
    monthlyInstallment:
      typeof body.monthlyInstallment === "number"
        ? Math.max(0, body.monthlyInstallment)
        : loan.monthlyInstallment,
  };

  const newStatus = deriveLoanStatus(next);

  await db
    .update(internalLoan)
    .set({
      sourceName: next.sourceName,
      itemName: next.itemName,
      totalAmount: next.totalAmount,
      termMonths: next.termMonths,
      paidMonths: next.paidMonths,
      monthlyInstallment: next.monthlyInstallment,
      status: newStatus,
    })
    .where(eq(internalLoan.id, id));

  const updated = await db.query.internalLoan.findFirst({
    where: eq(internalLoan.id, id),
  });
  if (!updated) return NextResponse.json({ error: "Not found" }, { status: 404 });

  return NextResponse.json({
    ...updated,
    remaining: calculateLoanRemaining(updated),
  });
}

/** DELETE /api/loans/[id] — remove one kasbon record. */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const db = getDb();

  const loan = await db.query.internalLoan.findFirst({
    where: eq(internalLoan.id, id),
  });
  if (!loan) {
    return NextResponse.json({ error: "Kasbon tidak ditemukan" }, { status: 404 });
  }

  await db.delete(internalLoan).where(eq(internalLoan.id, id));

  return NextResponse.json({ ok: true });
}
