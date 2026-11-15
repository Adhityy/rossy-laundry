import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isStaffRole } from "@/lib/roles";
import { STATUS_CANCELLED } from "@/lib/data";
import { z } from "zod";

const requestSchema = z.object({ orderId: z.string().min(1) });

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Silakan masuk untuk membayar pesanan." }, { status: 401 });
  }

  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Nomor pesanan tidak valid." }, { status: 400 });
  }

  const serverKey = process.env.MIDTRANS_SERVER_KEY;
  if (!serverKey) {
    console.error("MIDTRANS_SERVER_KEY belum diatur.");
    return NextResponse.json({ error: "Pembayaran online belum tersedia." }, { status: 503 });
  }

  const order = await prisma.order.findUnique({
    where: { orderNumber: parsed.data.orderId },
    select: {
      id: true,
      orderNumber: true,
      userId: true,
      total: true,
      status: true,
      statusPembayaran: true,
    },
  });
  if (!order) return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });

  const userId = (session.user as { id?: string }).id;
  const role = (session.user as { role?: string }).role;
  if (!isStaffRole(role) && (!userId || order.userId !== userId)) {
    return NextResponse.json({ error: "Tidak berhak membayar pesanan ini." }, { status: 403 });
  }
  if (order.status === STATUS_CANCELLED) {
    return NextResponse.json({ error: "Pesanan yang dibatalkan tidak dapat dibayar." }, { status: 400 });
  }
  if (order.statusPembayaran === "LUNAS") {
    return NextResponse.json({ error: "Pesanan ini sudah lunas." }, { status: 409 });
  }
  if (order.statusPembayaran !== "BELUM_LUNAS") {
    return NextResponse.json(
      { error: "Status pembayaran ini perlu direkonsiliasi oleh staf sebelum pembayaran online." },
      { status: 409 }
    );
  }

  const isProduction = process.env.MIDTRANS_IS_PRODUCTION === "true";
  const baseUrl = isProduction
    ? "https://app.midtrans.com"
    : "https://app.sandbox.midtrans.com";
  const response = await fetch(`${baseUrl}/snap/v1/transactions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: `Basic ${Buffer.from(`${serverKey}:`).toString("base64")}`,
    },
    body: JSON.stringify({
      transaction_details: {
        order_id: `${order.orderNumber}-${Date.now()}`,
        gross_amount: order.total,
      },
      custom_field1: order.orderNumber,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  const result = await response.json().catch(() => null) as
    | { token?: string; error_messages?: string[] }
    | null;
  if (!response.ok || !result?.token) {
    console.error("Midtrans gagal membuat token pembayaran:", response.status, result?.error_messages);
    return NextResponse.json({ error: "Gagal memulai pembayaran. Silakan coba lagi." }, { status: 502 });
  }

  return NextResponse.json({ token: result.token });
}
