import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isStaffRole } from "@/lib/roles";
import { STATUS_CANCELLED } from "@/lib/data";
import { applyMidtransEvent } from "@/lib/midtrans";

const requestSchema = z.object({
  orderNumber: z.string().regex(/^RL-\d{6}-\d{4}$/),
  midtransOrderId: z.string().min(1).max(64),
});

const statusResponseSchema = z.object({
  order_id: z.string(),
  transaction_id: z.string(),
  transaction_status: z.string(),
  status_code: z.union([z.string(), z.number()]).transform(String),
  gross_amount: z.union([z.string(), z.number()]).transform(Number),
  fraud_status: z.string().optional(),
  payment_type: z.string().optional(),
});

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Silakan masuk untuk memverifikasi pembayaran." }, { status: 401 });
  }

  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Data transaksi tidak valid." }, { status: 400 });
  }

  const { orderNumber, midtransOrderId } = parsed.data;
  const match = /^(RL-\d{6}-\d{4})-(\d{10,})$/.exec(midtransOrderId);
  if (!match || match[1] !== orderNumber) {
    return NextResponse.json({ error: "Transaksi tidak cocok dengan pesanan ini." }, { status: 400 });
  }

  const order = await prisma.order.findUnique({
    where: { orderNumber },
    select: { id: true, orderNumber: true, userId: true, status: true },
  });
  if (!order) return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });

  const role = (session.user as { role?: string }).role;
  const userId = (session.user as { id?: string }).id;
  if (!isStaffRole(role) && (!userId || order.userId !== userId)) {
    return NextResponse.json({ error: "Tidak berhak memverifikasi pesanan ini." }, { status: 403 });
  }
  if (order.status === STATUS_CANCELLED) {
    return NextResponse.json({ error: "Pesanan yang dibatalkan tidak dapat diverifikasi." }, { status: 400 });
  }

  const serverKey = process.env.MIDTRANS_SERVER_KEY;
  if (!serverKey) {
    console.error("MIDTRANS_SERVER_KEY belum diatur untuk verifikasi status.");
    return NextResponse.json({ error: "Verifikasi pembayaran belum tersedia." }, { status: 503 });
  }

  const isProduction = process.env.MIDTRANS_IS_PRODUCTION === "true";
  const baseUrl = isProduction ? "https://api.midtrans.com" : "https://api.sandbox.midtrans.com";
  try {
    const response = await fetch(
      `${baseUrl}/v2/${encodeURIComponent(midtransOrderId)}/status`,
      {
        headers: {
          Accept: "application/json",
          Authorization: `Basic ${Buffer.from(`${serverKey}:`).toString("base64")}`,
        },
        signal: AbortSignal.timeout(10_000),
        cache: "no-store",
      }
    );
    const raw = await response.json().catch(() => null);
    if (!response.ok) {
      console.error("Midtrans gagal memverifikasi transaksi:", response.status);
      return NextResponse.json({ error: "Midtrans belum dapat mengonfirmasi transaksi." }, { status: 502 });
    }

    const statusResult = statusResponseSchema.safeParse(raw);
    if (!statusResult.success || statusResult.data.order_id !== midtransOrderId) {
      console.error("Respons status Midtrans tidak valid atau order ID tidak cocok.");
      return NextResponse.json({ error: "Respons verifikasi Midtrans tidak valid." }, { status: 502 });
    }

    const applied = await applyMidtransEvent(orderNumber, {
      transactionId: statusResult.data.transaction_id,
      transactionStatus: statusResult.data.transaction_status,
      grossAmount: statusResult.data.gross_amount,
      fraudStatus: statusResult.data.fraud_status,
      paymentType: statusResult.data.payment_type,
    });
    if (!applied) {
      return NextResponse.json({ error: "Nominal transaksi tidak cocok dengan pesanan." }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      transactionStatus: statusResult.data.transaction_status,
      paymentStatus: ["settlement", "capture"].includes(statusResult.data.transaction_status)
        && (statusResult.data.transaction_status !== "capture" || statusResult.data.fraud_status === "accept")
        ? "LUNAS"
        : null,
    });
  } catch (error) {
    console.error("Gagal memverifikasi pembayaran ke Midtrans", error);
    return NextResponse.json({ error: "Tidak dapat menghubungi Midtrans untuk memverifikasi pembayaran." }, { status: 502 });
  }
}
