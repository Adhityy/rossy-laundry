import { createHash, timingSafeEqual } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { STATUS_CANCELLED } from "@/lib/data";
import { paymentMethodForMidtrans, paymentStatusForMidtrans, toRupiah } from "@/lib/business";

export function isValidMidtransSignature(
  orderId: string,
  statusCode: string,
  grossAmount: string,
  signatureKey: string,
  serverKey: string
): boolean {
  if (!/^[a-f\d]{128}$/i.test(signatureKey)) return false;
  const expected = createHash("sha512")
    .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
    .digest();
  const supplied = Buffer.from(signatureKey, "hex");
  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}

export async function applyMidtransEvent(
  orderNumber: string,
  event: {
    transactionId: string;
    transactionStatus: string;
    grossAmount: number;
    fraudStatus?: string;
    paymentType?: string;
    refundKey?: string;
    refundAmount?: number;
  }
): Promise<boolean> {
  let grossAmount: number;
  try {
    grossAmount = toRupiah(event.grossAmount);
  } catch {
    return false;
  }
  if (!Number.isFinite(event.grossAmount) || event.grossAmount < 0 || event.grossAmount !== grossAmount) {
    return false;
  }

  const order = await prisma.order.findUnique({ where: { orderNumber } });
  if (!order || toRupiah(order.total) !== grossAmount) return false;

  const paymentStatus = paymentStatusForMidtrans(event.transactionStatus, event.fraudStatus);
  const isRefund = paymentStatus === "REFUND" || paymentStatus === "PARTIAL_REFUND";
  let refundAmount: number | null = null;
  if (isRefund) {
    const rawRefundAmount = event.refundAmount ?? (paymentStatus === "REFUND" ? grossAmount : null);
    if (rawRefundAmount === null || !Number.isFinite(rawRefundAmount)) return false;
    try {
      refundAmount = toRupiah(rawRefundAmount);
    } catch {
      return false;
    }
    if (rawRefundAmount !== refundAmount || refundAmount <= 0 || refundAmount > order.total) return false;
  }

  const eventKey = isRefund
    ? `${event.transactionId}:${event.refundKey || `${event.transactionStatus}:${refundAmount}`}`
    : `${event.transactionId}:${event.transactionStatus}`;

  return prisma.$transaction(async (transaction) => {
    const existingEvent = await transaction.paymentEvent.findUnique({
      where: { eventKey },
      select: { refundAmount: true },
    });

    if (refundAmount !== null) {
      const currentOrder = await transaction.order.findUnique({
        where: { id: order.id },
        select: { refundedAmount: true },
      });
      if (!currentOrder) return false;
      const totalRefunded = currentOrder.refundedAmount - (existingEvent?.refundAmount ?? 0) + refundAmount;
      if (totalRefunded > order.total) return false;

      await transaction.paymentEvent.upsert({
        where: { eventKey },
        update: {
          grossAmount,
          refundAmount,
          fraudStatus: event.fraudStatus ?? null,
          paymentType: event.paymentType ?? null,
        },
        create: {
          orderId: order.id,
          transactionId: event.transactionId,
          transactionStatus: event.transactionStatus,
          eventKey,
          grossAmount,
          refundAmount,
          fraudStatus: event.fraudStatus ?? null,
          paymentType: event.paymentType ?? null,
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
        fraudStatus: event.fraudStatus ?? null,
        paymentType: event.paymentType ?? null,
      },
      create: {
        orderId: order.id,
        transactionId: event.transactionId,
        transactionStatus: event.transactionStatus,
        eventKey,
        grossAmount,
        fraudStatus: event.fraudStatus ?? null,
        paymentType: event.paymentType ?? null,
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
          metodePembayaran: paymentMethodForMidtrans(event.paymentType),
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
}
