import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { paymentMethodForMidtrans, paymentStatusForMidtrans, toRupiah } from "@/lib/business";
import { STATUS_CANCELLED } from "@/lib/data";

const webhookSchema = z.object({
  order_id: z.string().min(1),
  status_code: z.union([z.string(), z.number()]).transform(String),
  gross_amount: z.union([z.string(), z.number()]).transform((value) => Number(value)),
  signature_key: z.string().regex(/^[a-f\d]{128}$/i),
  transaction_status: z.string().min(1),
  transaction_id: z.string().min(1),
  custom_field1: z.string().min(1),
  fraud_status: z.string().optional(),
  payment_type: z.string().optional(),
  refund_key: z.string().max(100).optional(),
  refund_amount: z.union([z.string(), z.number()]).transform((value) => Number(value)).optional(),
});

export async function POST(request: Request) {
  const serverKey = process.env.MIDTRANS_SERVER_KEY;
  if (!serverKey) {
    console.error("MIDTRANS_SERVER_KEY belum diatur untuk webhook.");
    return NextResponse.json({ error: "Konfigurasi pembayaran tidak tersedia." }, { status: 503 });
  }

  const parsed = webhookSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Notifikasi pembayaran tidak valid." }, { status: 400 });
  }
  const body = parsed.data;
  const digest = createHash("sha512")
    .update(`${body.order_id}${body.status_code}${body.gross_amount}${serverKey}`)
    .digest();
  const supplied = Buffer.from(body.signature_key, "hex");
  if (digest.length !== supplied.length || !timingSafeEqual(digest, supplied)) {
    return NextResponse.json({ error: "Signature pembayaran tidak valid." }, { status: 403 });
  }

  const orderNumber = body.custom_field1;
  if (!body.order_id.startsWith(`${orderNumber}-`)) {
    return NextResponse.json({ error: "Nomor transaksi tidak cocok." }, { status: 400 });
  }

  let grossAmount: number;
  try {
    grossAmount = toRupiah(body.gross_amount);
  } catch {
    return NextResponse.json({ error: "Jumlah pembayaran tidak valid." }, { status: 400 });
  }
  if (!Number.isFinite(body.gross_amount) || body.gross_amount < 0 || body.gross_amount !== grossAmount) {
    return NextResponse.json({ error: "Jumlah pembayaran harus Rupiah bulat." }, { status: 400 });
  }

  try {
    const order = await prisma.order.findUnique({ where: { orderNumber } });
    if (!order) return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
    if (toRupiah(order.total) !== grossAmount) {
      return NextResponse.json({ error: "Jumlah transaksi tidak sesuai dengan pesanan." }, { status: 400 });
    }

    const paymentStatus = paymentStatusForMidtrans(body.transaction_status, body.fraud_status);
    const isRefund = paymentStatus === "REFUND" || paymentStatus === "PARTIAL_REFUND";
    let refundAmount: number | null = null;
    if (isRefund) {
      const rawRefundAmount = body.refund_amount ?? (paymentStatus === "REFUND" ? grossAmount : null);
      if (rawRefundAmount === null || !Number.isFinite(rawRefundAmount)) {
        return NextResponse.json({ error: "Jumlah refund tidak valid." }, { status: 400 });
      }
      try {
        refundAmount = toRupiah(rawRefundAmount);
      } catch {
        return NextResponse.json({ error: "Jumlah refund harus Rupiah bulat." }, { status: 400 });
      }
      if (rawRefundAmount !== refundAmount || refundAmount <= 0 || refundAmount > order.total) {
        return NextResponse.json({ error: "Refund harus berupa Rupiah bulat dan tidak melebihi nilai pesanan." }, { status: 400 });
      }
    }

    const eventKey = isRefund
      ? `${body.transaction_id}:${body.refund_key || `${body.transaction_status}:${refundAmount}`}`
      : `${body.transaction_id}:${body.transaction_status}`;
    const refundResult = await prisma.$transaction(async (transaction) => {
      const existingEvent = await transaction.paymentEvent.findUnique({
        where: { eventKey },
        select: { refundAmount: true },
      });
      if (refundAmount !== null) {
        const currentOrder = await transaction.order.findUnique({
          where: { id: order.id },
          select: { refundedAmount: true },
        });
        if (!currentOrder) throw new Error("Pesanan tidak ditemukan saat menyimpan refund.");
        const totalRefunded = currentOrder.refundedAmount - (existingEvent?.refundAmount ?? 0) + refundAmount;
        if (totalRefunded > order.total) return false;

        await transaction.paymentEvent.upsert({
          where: { eventKey },
          update: {
            grossAmount,
            refundAmount,
            fraudStatus: body.fraud_status ?? null,
            paymentType: body.payment_type ?? null,
          },
          create: {
            orderId: order.id,
            transactionId: body.transaction_id,
            transactionStatus: body.transaction_status,
            eventKey,
            grossAmount,
            refundAmount,
            fraudStatus: body.fraud_status ?? null,
            paymentType: body.payment_type ?? null,
          },
        });
        const nextRefundTotal = (await transaction.paymentEvent.aggregate({
          where: { orderId: order.id, refundAmount: { not: null } },
          _sum: { refundAmount: true },
        }))._sum.refundAmount ?? 0;
        await transaction.order.update({
          where: { id: order.id },
          data: {
            refundedAmount: nextRefundTotal,
            statusPembayaran: nextRefundTotal >= order.total ? "DIKEMBALIKAN" : "REFUND_SEBAGIAN",
          },
        });
        return true;
      }

      await transaction.paymentEvent.upsert({
        where: { eventKey },
        update: {
          grossAmount,
          fraudStatus: body.fraud_status ?? null,
          paymentType: body.payment_type ?? null,
        },
        create: {
          orderId: order.id,
          transactionId: body.transaction_id,
          transactionStatus: body.transaction_status,
          eventKey,
          grossAmount,
          fraudStatus: body.fraud_status ?? null,
          paymentType: body.payment_type ?? null,
        },
      });

      if (paymentStatus === "LUNAS") {
        await transaction.order.updateMany({
          where: {
            id: order.id,
            status: { not: STATUS_CANCELLED },
            refundedAmount: 0,
          },
          data: {
            statusPembayaran: "LUNAS",
            metodePembayaran: paymentMethodForMidtrans(body.payment_type),
            dibayarPada: new Date(),
          },
        });
      } else if (paymentStatus === "BELUM_LUNAS") {
        await transaction.order.updateMany({
          where: {
            id: order.id,
            statusPembayaran: { notIn: ["LUNAS", "DP", "DIKEMBALIKAN", "REFUND_SEBAGIAN"] },
          },
          data: {
            statusPembayaran: "BELUM_LUNAS",
            metodePembayaran: null,
            dibayarPada: null,
          },
        });
      }
      return true;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if (!refundResult) {
      return NextResponse.json({ error: "Total refund melebihi nilai pesanan." }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Gagal memproses notifikasi Midtrans", error);
    return NextResponse.json({ error: "Gagal memproses notifikasi pembayaran." }, { status: 500 });
  }
}
