import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { normalizePhone } from "@/lib/utils";
import { STATUS_CANCELLED } from "@/lib/data";
import { z } from "zod";
import { isStaffRole } from "@/lib/roles";

// Perbarui schema agar bisa menerima action "cancel" atau "pay"
const actionSchema = z.object({
  action: z.enum(["cancel", "pay"]),
  reason: z.string().trim().max(300).optional(),
  phone: z.string().optional(),
});

type Ctx = { params: Promise<{ id: string }> };

async function authorize(id: string, phoneHint?: string) {
  const session = await auth();
  if (!session?.user) return { kind: "unauthorized" as const };

  const order = await prisma.order.findUnique({
    where: { id },
    include: { statusLogs: { orderBy: { createdAt: "asc" } }, review: true },
  });
  if (!order) return { kind: "not_found" as const };

  const userId = (session.user as { id?: string }).id;
  const role = (session.user as { role?: string }).role;

  if (isStaffRole(role)) return { kind: "admin" as const, order };
  if (userId && order.userId === userId) return { kind: "owner" as const, order };

  const hint = normalizePhone(phoneHint ?? "");
  if (hint && hint === order.whatsapp) return { kind: "phone" as const, order };

  return { kind: "forbidden" as const };
}

export async function GET(req: Request, { params }: Ctx) {
  const { id } = await params;
  const url = new URL(req.url);
  const res = await authorize(id, url.searchParams.get("phone") ?? undefined);

  if (res.kind === "unauthorized") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (res.kind === "not_found") {
    return NextResponse.json({ error: "Pesanan tidak ditemukan" }, { status: 404 });
  }
  if (res.kind === "forbidden") {
    return NextResponse.json(
      { error: "Nomor WhatsApp tidak cocok dengan pesanan ini. Cari ulang lewat /orders." },
      { status: 403 }
    );
  }

  const o = res.order;
  const base = {
    id: o.id,
    orderNumber: o.orderNumber,
    whatsapp: o.whatsapp,
    service: o.service,
    washType: o.washType,
    status: o.status,
    // --- TAMBAHAN: Field Pembayaran agar terbaca di frontend ---
    statusPembayaran: o.statusPembayaran,
    refundedAmount: o.refundedAmount,
    metodePembayaran: o.metodePembayaran,
    dibayarPada: o.dibayarPada,
    // -----------------------------------------------------------
    cancelReason: o.cancelReason,
    cancelledAt: o.cancelledAt,
    deliveryType: o.deliveryType,
    pickupAddress: o.pickupAddress,
    deliveryFee: o.deliveryFee,
    items: o.items,
    weight: o.weight,
    total: o.total,
    notes: o.notes,
    createdAt: o.createdAt,
    statusLogs: o.statusLogs,
    review: o.review,
    customerName: o.customerName,
  };

  if (res.kind === "admin") {
    const u = o.userId
      ? await prisma.user.findUnique({
          where: { id: o.userId },
          select: { id: true, name: true, email: true, phone: true, address: true, createdAt: true },
        })
      : null;
    return NextResponse.json({ ...base, user: u });
  }

  return NextResponse.json(base);
}

export async function PATCH(req: Request, { params }: Ctx) {
  const { id } = await params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Format permintaan salah" }, { status: 400 });
  }

  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Permintaan tidak valid" }, { status: 400 });
  }

  const url = new URL(req.url);
  const phoneHint = parsed.data.phone ?? url.searchParams.get("phone") ?? undefined;
  const res = await authorize(id, phoneHint);

  if (res.kind === "unauthorized") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (res.kind === "not_found") {
    return NextResponse.json({ error: "Pesanan tidak ditemukan" }, { status: 404 });
  }
  if (res.kind === "forbidden") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const order = res.order;

  // --- LOGIKA BARU: TANDAI LUNAS (CASH) ---
  if (parsed.data.action === "pay") {
    if (res.kind !== "admin") {
      return NextResponse.json({ error: "Hanya admin yang bisa menandai lunas" }, { status: 403 });
    }
    if (order.status === STATUS_CANCELLED) {
      return NextResponse.json({ error: "Pesanan yang dibatalkan tidak dapat ditandai lunas." }, { status: 400 });
    }
    if (order.statusPembayaran === "LUNAS") {
      return NextResponse.json({ error: "Pesanan ini sudah lunas." }, { status: 409 });
    }
    if (order.statusPembayaran === "DIKEMBALIKAN" || order.statusPembayaran === "REFUND_SEBAGIAN") {
      return NextResponse.json({ error: "Pembayaran yang sudah direfund perlu direkonsiliasi terlebih dahulu." }, { status: 409 });
    }

    try {
      const updated = await prisma.order.update({
        where: { id },
        data: {
          statusPembayaran: "LUNAS",
          metodePembayaran: "CASH",
          dibayarPada: new Date(),
        },
      });
      return NextResponse.json(updated);
    } catch {
      return NextResponse.json({ error: "Gagal mengubah status pembayaran" }, { status: 500 });
    }
  }

  // --- LOGIKA LAMA: PEMBATALAN ---
  if (parsed.data.action === "cancel") {
    if (order.status === STATUS_CANCELLED) {
      return NextResponse.json({ error: "Pesanan sudah dibatalkan." }, { status: 400 });
    }

    if (res.kind !== "admin" && order.status !== "MENUNGGU") {
      return NextResponse.json(
        { error: "Pesanan sudah diproses dan tidak bisa dibatalkan." },
        { status: 400 }
      );
    }

    const reason = parsed.data.reason?.trim();

    if (res.kind === "admin" && !reason) {
      return NextResponse.json({ error: "Alasan pembatalan wajib diisi." }, { status: 400 });
    }

    try {
      const updated = await prisma.order.update({
        where: { id },
        data: {
          status: STATUS_CANCELLED,
          cancelReason: reason || null,
          cancelledAt: new Date(),
          statusLogs: {
            create: {
              status: STATUS_CANCELLED,
              note: reason || (res.kind === "admin" ? "Dibatalkan admin" : "Dibatalkan pelanggan"),
            },
          },
        },
        include: { statusLogs: { orderBy: { createdAt: "asc" } } },
      });
      return NextResponse.json(updated);
    } catch {
      return NextResponse.json({ error: "Gagal membatalkan pesanan" }, { status: 500 });
    }
  }

  return NextResponse.json({ error: "Action tidak dikenal" }, { status: 400 });
}

export const dynamic = "force-dynamic";