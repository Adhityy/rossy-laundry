import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { ORDER_STATUSES, STATUS_CANCELLED } from "@/lib/data";
import { nextOrderStatus } from "@/lib/business";
import { isStaffRole } from "@/lib/roles";
import { prisma } from "@/lib/prisma";
import { sendOrderCompletionNotification } from "@/lib/whatsapp-notifications";

const allowedStatuses = ORDER_STATUSES.map((status) => status.key) as readonly string[];
const schema = z.object({
  status: z.string(),
  note: z.string().trim().max(300).optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (!session?.user || !isStaffRole(role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: session?.user ? 403 : 401 });
  }

  let data: z.infer<typeof schema>;
  try {
    data = schema.parse(await request.json());
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? "Permintaan tidak valid." }, { status: 400 });
    }
    return NextResponse.json({ error: "Format permintaan salah." }, { status: 400 });
  }

  const { id } = await params;
  if (!allowedStatuses.includes(data.status)) {
    return NextResponse.json(
      { error: `Status tidak dikenal. Pilihan: ${allowedStatuses.join(", ")}.` },
      { status: 400 }
    );
  }

  try {
    const current = await prisma.order.findUnique({
      where: { id },
      select: { status: true },
    });
    if (!current) return NextResponse.json({ error: "Pesanan tidak ditemukan" }, { status: 404 });
    if (current.status === STATUS_CANCELLED) {
      return NextResponse.json(
        { error: "Pesanan dibatalkan, statusnya tidak bisa diubah." },
        { status: 400 }
      );
    }

    const transition = nextOrderStatus(allowedStatuses, current.status, data.status);
    if (!transition.valid) {
      if (transition.reason === "same") {
        return NextResponse.json({ error: "Pesanan sudah berada di tahap itu." }, { status: 400 });
      }
      if (transition.reason === "backward") {
        return NextResponse.json({ error: "Status tidak bisa mundur." }, { status: 400 });
      }
      const nextLabel = ORDER_STATUSES[allowedStatuses.indexOf(current.status) + 1]?.label ?? "tahap berikutnya";
      return NextResponse.json(
        { error: `Hanya boleh maju satu langkah, yaitu ${nextLabel}.` },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (transaction) => {
      const changed = await transaction.order.updateMany({
        where: { id, status: current.status },
        data: { status: data.status },
      });
      if (changed.count !== 1) return null;

      await transaction.orderStatusLog.create({
        data: { orderId: id, status: data.status, note: data.note ?? "" },
      });
      return transaction.order.findUnique({
        where: { id },
        include: { statusLogs: { orderBy: { createdAt: "asc" } } },
      });
    });

    if (!result) {
      return NextResponse.json({ error: "Status pesanan berubah. Muat ulang lalu coba lagi." }, { status: 409 });
    }

    if (data.status === "SELESAI") {
      const whatsappNotification = await sendOrderCompletionNotification(id);
      return NextResponse.json({ ...result, whatsappNotification });
    }
    return NextResponse.json(result);
  } catch (error) {
    console.error("Gagal mengubah status pesanan", error);
    return NextResponse.json({ error: "Gagal update status" }, { status: 500 });
  }
}

export const runtime = "nodejs";
