import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "edge";

/**
 * POST /api/todos/seed
 * Seeds all active TodoTemplates into a MonthlyPeriod's todo list.
 * Safe to call when todos are empty or missing — skips duplicates by taskName.
 */
export async function POST(request: Request) {
  let body: { periodId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { periodId } = body;
  if (!periodId) {
    return NextResponse.json({ error: "periodId wajib diisi" }, { status: 400 });
  }

  const period = await prisma.monthlyPeriod.findUnique({
    where: { id: periodId },
    include: { todos: { select: { taskName: true } } },
  });
  if (!period) {
    return NextResponse.json({ error: "Periode tidak ditemukan" }, { status: 404 });
  }

  const templates = await prisma.todoTemplate.findMany({
    where: { isActive: true },
    orderBy: { createdAt: "asc" },
  });

  if (templates.length === 0) {
    return NextResponse.json({ created: 0, message: "Tidak ada template aktif" });
  }

  // Skip tasks that already exist (same taskName) to avoid duplicate seeding
  const existingNames = new Set(period.todos.map((t) => t.taskName));
  const toCreate = templates.filter((t) => !existingNames.has(t.taskName));

  if (toCreate.length === 0) {
    return NextResponse.json({ created: 0, message: "Semua template sudah ada di periode ini" });
  }

  await prisma.monthlyTodo.createMany({
    data: toCreate.map((t) => ({ periodId, taskName: t.taskName })),
  });

  return NextResponse.json({ created: toCreate.length });
}
