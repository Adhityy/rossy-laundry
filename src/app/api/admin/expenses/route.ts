import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isOwnerRole } from "@/lib/roles";
import { z } from "zod";

const schema = z.object({
  description: z.string().trim().min(1).max(200),
  amount: z.number().int().safe().positive(),
  category: z.enum(["BAHAN", "GAJI", "OPERASIONAL", "LAINNYA"]),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export async function GET() {
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (!session?.user || !isOwnerRole(role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: session?.user ? 403 : 401 });
  }

  const expenses = await prisma.expense.findMany({
    orderBy: { date: "desc" },
  });
  return NextResponse.json(expenses);
}

export async function POST(req: Request) {
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (!session?.user || !isOwnerRole(role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: session?.user ? 403 : 401 });
  }

  try {
    const body = await req.json();
    const data = schema.parse(body);
    const expenseDate = data.date ? new Date(`${data.date}T00:00:00.000Z`) : new Date();
    if (
      Number.isNaN(expenseDate.getTime()) ||
      (data.date && expenseDate.toISOString().slice(0, 10) !== data.date)
    ) {
      return NextResponse.json({ error: "Tanggal tidak valid" }, { status: 400 });
    }

    const expense = await prisma.expense.create({
      data: {
        description: data.description,
        amount: data.amount,
        category: data.category,
        date: expenseDate,
      },
    });

    return NextResponse.json(expense, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? "Data tidak valid" }, { status: 400 });
    }
    console.error("Gagal mencatat pengeluaran", error);
    return NextResponse.json({ error: "Gagal menambah pengeluaran" }, { status: 500 });
  }
}