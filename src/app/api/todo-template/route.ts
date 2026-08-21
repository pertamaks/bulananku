import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "edge";

/** List the master to-do templates (used to seed new periods). */
export async function GET() {
  const templates = await prisma.todoTemplate.findMany({
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json(templates);
}

/** Add a new template task. */
export async function POST(request: Request) {
  let body: { taskName?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const taskName = body.taskName?.trim();
  if (!taskName) {
    return NextResponse.json(
      { error: "Nama tugas wajib diisi" },
      { status: 400 },
    );
  }

  const template = await prisma.todoTemplate.create({ data: { taskName } });
  return NextResponse.json(template, { status: 201 });
}
