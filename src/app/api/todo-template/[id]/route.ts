import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "edge";

/**
 * PATCH /api/todo-template/[id]
 * - { taskName }  -> rename
 * - { isActive }  -> activate/deactivate (inactive tasks are not copied
 *                    into new periods; existing period snapshots untouched)
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  let body: { taskName?: string; isActive?: boolean };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const template = await prisma.todoTemplate.findUnique({ where: { id } });
  if (!template) {
    return NextResponse.json(
      { error: "Template tidak ditemukan" },
      { status: 404 },
    );
  }

  if (body.taskName !== undefined && !body.taskName.trim()) {
    return NextResponse.json(
      { error: "Nama tugas wajib diisi" },
      { status: 400 },
    );
  }

  const updated = await prisma.todoTemplate.update({
    where: { id },
    data: {
      ...(body.taskName !== undefined ? { taskName: body.taskName.trim() } : {}),
      ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
    },
  });

  return NextResponse.json(updated);
}

/** DELETE /api/todo-template/[id] — existing periods are not affected. */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const template = await prisma.todoTemplate.findUnique({ where: { id } });
  if (!template) {
    return NextResponse.json(
      { error: "Template tidak ditemukan" },
      { status: 404 },
    );
  }

  await prisma.todoTemplate.delete({ where: { id } });

  return NextResponse.json({ ok: true });
}
