import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "edge";

/**
 * POST /api/todos — Consolidated RPC endpoint for all todo operations
 * to reduce Cloudflare Worker edge bundle size.
 */
export async function POST(request: Request) {
  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { action, payload } = body;

  switch (action) {
    case "ADD": {
      const { periodId, taskName } = payload || {};
      if (!periodId) return NextResponse.json({ error: "periodId wajib diisi" }, { status: 400 });
      const name = taskName?.trim();
      if (!name) return NextResponse.json({ error: "Nama tugas wajib diisi" }, { status: 400 });

      const period = await prisma.monthlyPeriod.findUnique({ where: { id: periodId } });
      if (!period) return NextResponse.json({ error: "Periode tidak ditemukan" }, { status: 404 });

      const todo = await prisma.monthlyTodo.create({ data: { periodId, taskName: name } });
      return NextResponse.json(todo, { status: 201 });
    }

    case "SEED": {
      const { periodId } = payload || {};
      if (!periodId) return NextResponse.json({ error: "periodId wajib diisi" }, { status: 400 });

      const period = await prisma.monthlyPeriod.findUnique({
        where: { id: periodId },
        include: { todos: { select: { taskName: true } } },
      });
      if (!period) return NextResponse.json({ error: "Periode tidak ditemukan" }, { status: 404 });

      const templates = await prisma.todoTemplate.findMany({
        where: { isActive: true },
        orderBy: { createdAt: "asc" },
      });

      if (templates.length === 0) return NextResponse.json({ created: 0, message: "Tidak ada template aktif" });

      const existingNames = new Set(period.todos.map((t) => t.taskName));
      const toCreate = templates.filter((t) => !existingNames.has(t.taskName));

      if (toCreate.length === 0) return NextResponse.json({ created: 0, message: "Semua template sudah ada di periode ini" });

      await prisma.monthlyTodo.createMany({
        data: toCreate.map((t) => ({ periodId, taskName: t.taskName })),
      });
      return NextResponse.json({ created: toCreate.length });
    }

    case "UPDATE": {
      const { id, taskName, isDone } = payload || {};
      if (!id) return NextResponse.json({ error: "id wajib diisi" }, { status: 400 });

      const todo = await prisma.monthlyTodo.findUnique({ where: { id } });
      if (!todo) return NextResponse.json({ error: "Todo tidak ditemukan" }, { status: 404 });

      const updated = await prisma.monthlyTodo.update({
        where: { id },
        data: {
          ...(taskName !== undefined ? { taskName } : {}),
          ...(isDone !== undefined ? { isDone } : taskName === undefined ? { isDone: !todo.isDone } : {}),
        },
      });
      return NextResponse.json(updated);
    }

    case "DELETE": {
      const { id } = payload || {};
      if (!id) return NextResponse.json({ error: "id wajib diisi" }, { status: 400 });

      const todo = await prisma.monthlyTodo.findUnique({ where: { id } });
      if (!todo) return NextResponse.json({ error: "Todo tidak ditemukan" }, { status: 404 });

      await prisma.monthlyTodo.delete({ where: { id } });
      return NextResponse.json({ ok: true });
    }

    default:
      return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  }
}
