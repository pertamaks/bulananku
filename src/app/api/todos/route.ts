import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "edge";

/** POST /api/todos — add a new task to an existing period. */
export async function POST(request: Request) {
  let body: { periodId?: string; taskName?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { periodId, taskName } = body;

  if (!periodId) {
    return NextResponse.json({ error: "periodId wajib diisi" }, { status: 400 });
  }
  const name = taskName?.trim();
  if (!name) {
    return NextResponse.json({ error: "Nama tugas wajib diisi" }, { status: 400 });
  }

  const period = await prisma.monthlyPeriod.findUnique({ where: { id: periodId } });
  if (!period) {
    return NextResponse.json({ error: "Periode tidak ditemukan" }, { status: 404 });
  }

  const todo = await prisma.monthlyTodo.create({
    data: { periodId, taskName: name },
  });

  return NextResponse.json(todo, { status: 201 });
}
