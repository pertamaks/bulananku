import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "edge";

/**
 * PATCH /api/todos/[id]
 * - { taskName }        -> rename the task
 * - { isDone }          -> set completion state
 * - empty body          -> toggle isDone (SRD 5.3)
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  let body: { taskName?: string; isDone?: boolean } = {};
  try {
    body = await request.json();
  } catch {
    // empty body -> toggle
  }

  const todo = await prisma.monthlyTodo.findUnique({ where: { id } });
  if (!todo) {
    return NextResponse.json({ error: "Todo tidak ditemukan" }, { status: 404 });
  }

  const updated = await prisma.monthlyTodo.update({
    where: { id },
    data: {
      ...(body.taskName !== undefined ? { taskName: body.taskName } : {}),
      ...(body.isDone !== undefined
        ? { isDone: body.isDone }
        : body.taskName === undefined
          ? { isDone: !todo.isDone }
          : {}),
    },
  });

  return NextResponse.json(updated);
}

/** DELETE /api/todos/[id] — remove one task from the period. */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const todo = await prisma.monthlyTodo.findUnique({ where: { id } });
  if (!todo) {
    return NextResponse.json({ error: "Todo tidak ditemukan" }, { status: 404 });
  }

  await prisma.monthlyTodo.delete({ where: { id } });

  return NextResponse.json({ ok: true });
}
