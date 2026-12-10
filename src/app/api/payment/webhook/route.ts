import { NextResponse } from "next/server";
import { z } from "zod";
import { applyMidtransEvent, isValidMidtransSignature } from "@/lib/midtrans";

const webhookSchema = z.object({
  order_id: z.string().min(1),
  status_code: z.union([z.string(), z.number()]).transform(String),
  gross_amount: z.union([z.string(), z.number()]).transform(String),
  signature_key: z.string().regex(/^[a-f\d]{128}$/i),
  transaction_status: z.string().min(1),
  transaction_id: z.string().min(1),
  custom_field1: z.string().optional(),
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
  if (!isValidMidtransSignature(
    body.order_id,
    body.status_code,
    body.gross_amount,
    body.signature_key,
    serverKey
  )) {
    return NextResponse.json({ error: "Signature pembayaran tidak valid." }, { status: 403 });
  }

  const orderMatch = /^(RL-\d{6}-\d{4})-(\d{10,})$/.exec(body.order_id);
  const orderNumber = body.custom_field1 ?? orderMatch?.[1];
  if (!orderMatch || !orderNumber || orderNumber !== orderMatch[1]) {
    return NextResponse.json({ error: "Nomor transaksi tidak cocok." }, { status: 400 });
  }

  const grossAmount = Number(body.gross_amount);
  if (!Number.isFinite(grossAmount) || grossAmount < 0) {
    return NextResponse.json({ error: "Jumlah pembayaran harus Rupiah bulat." }, { status: 400 });
  }

  try {
    const applied = await applyMidtransEvent(orderNumber, {
      transactionId: body.transaction_id,
      transactionStatus: body.transaction_status,
      grossAmount,
      fraudStatus: body.fraud_status,
      paymentType: body.payment_type,
      refundKey: body.refund_key,
      refundAmount: body.refund_amount,
    });

    if (!applied) {
      return NextResponse.json(
        { error: "Nomor transaksi atau nominal pembayaran/refund tidak sesuai dengan pesanan." },
        { status: 400 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Gagal memproses notifikasi Midtrans", error);
    return NextResponse.json({ error: "Gagal memproses notifikasi pembayaran." }, { status: 500 });
  }
}
