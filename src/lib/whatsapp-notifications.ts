import { prisma } from "@/lib/prisma";
import { parseItems } from "@/lib/types";

function buildCompletionMessage(order: {
  whatsapp: string;
  orderNumber: string;
  customerName: string | null;
  createdAt: Date;
  service: string;
  washType: string;
  items: string;
  total: number;
  deliveryFee: number;
  deliveryType: string;
  statusPembayaran: string;
  metodePembayaran: string | null;
}) {
  const formatRupiah = (amount: number) => `Rp${Math.round(amount).toLocaleString("id-ID")}`;
  const items = parseItems(order.items);
  const itemLines = items.slice(0, 8).map((item) => {
    const quantity = order.service === "KILOAN"
      ? `${item.qty.toLocaleString("id-ID")} kg`
      : `${item.qty} pcs`;
    return `- ${item.name} (${quantity}) ${formatRupiah(item.price * item.qty)}`;
  });
  if (items.length > 8) itemLines.push(`- dan ${items.length - 8} jenis item lainnya`);

  const serviceLabel = order.service === "KILOAN" ? "Kiloan" : "Satuan";
  const washLabel = order.washType === "DRY_CLEAN" ? "Dry Clean" : "Laundry";
  const paymentLabel =
    order.statusPembayaran === "LUNAS"
      ? `Lunas${order.metodePembayaran ? ` (${order.metodePembayaran})` : ""}`
      : order.statusPembayaran === "DP"
        ? "Uang muka"
        : "Belum lunas";
  const orderDate = new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeZone: "Asia/Jakarta",
  }).format(order.createdAt);
  const greeting = order.customerName?.trim()
    ? `Halo, Kak ${order.customerName.trim()}! 👋`
    : "Halo, Kak! 👋";
  const completionMessage = order.deliveryType === "DELIVERY"
    ? "Cucian Anda sudah selesai diproses. Kami akan menghubungi Anda untuk pengantaran."
    : "Kabar baik, cucian Anda sudah selesai diproses dan siap diambil di Rossy Laundry. 😊";

  return [
    greeting,
    "",
    completionMessage,
    "",
    "🧺 *STRUK ROSSY LAUNDRY*",
    `No. pesanan: ${order.orderNumber}`,
    `Tanggal masuk: ${orderDate}`,
    `Layanan: ${serviceLabel} · ${washLabel}`,
    "",
    "Rincian pesanan:",
    ...(itemLines.length ? itemLines : ["- Rincian item tidak tersedia"]),
    ...(order.deliveryFee > 0
      ? [
          `Subtotal: ${formatRupiah(order.total - order.deliveryFee)}`,
          `Biaya antar-jemput: ${formatRupiah(order.deliveryFee)}`,
        ]
      : []),
    `*Total: ${formatRupiah(order.total)}*`,
    `Pembayaran: ${paymentLabel}`,
    "",
    "Terima kasih telah mempercayakan pakaian Anda kepada kami. Kami tunggu kedatangan Anda! 🙏",
  ].join("\n");
}

export async function sendOrderCompletionNotification(orderId: string) {
  const now = new Date();
  const claimed = await prisma.order.updateMany({
    where: {
      id: orderId,
      status: "SELESAI",
      waNotificationSentAt: null,
      OR: [
        { waNotificationLockAt: null },
        { waNotificationLockAt: { lt: new Date(now.getTime() - 5 * 60 * 1000) } },
      ],
    },
    data: {
      waNotificationLockAt: now,
      waNotificationAttempts: { increment: 1 },
    },
  });

  if (claimed.count === 0) {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      select: { status: true, waNotificationSentAt: true, waNotificationLockAt: true },
    });
    if (!order) return { sent: false, error: "Pesanan tidak ditemukan." };
    if (order.status !== "SELESAI") return { sent: false, error: "Notifikasi hanya tersedia untuk pesanan selesai." };
    if (order.waNotificationSentAt) return { sent: true, alreadySent: true };
    return { sent: false, error: "Notifikasi sedang dikirim. Coba lagi beberapa saat." };
  }

  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) {
    throw new Error("Pesanan menghilang setelah klaim notifikasi.");
  }

  const token = process.env.WA_BOT_TOKEN;
  if (!token) {
    const error = "WA_BOT_TOKEN belum diatur pada proses aplikasi.";
    await prisma.order.update({
      where: { id: orderId },
      data: { waNotificationLastError: error, waNotificationLockAt: null },
    });
    return { sent: false, error };
  }

  const botUrl = (process.env.WA_BOT_URL || "http://127.0.0.1:3001").replace(/\/+$/, "");
  try {
    const response = await fetch(`${botUrl}/send`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ to: order.whatsapp, text: buildCompletionMessage(order) }),
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      let detail = `Bot WhatsApp merespons HTTP ${response.status}.`;
      try {
        const result = (await response.json()) as { error?: string };
        detail = result.error || detail;
      } catch {
        // Keep the HTTP status when the bot returns a non-JSON error.
      }
      await prisma.order.update({
        where: { id: orderId },
        data: { waNotificationLastError: detail, waNotificationLockAt: null },
      });
      console.error(`[WhatsApp] Notifikasi pesanan ${order.orderNumber} gagal: ${detail}`);
      return { sent: false, error: detail };
    }

    await prisma.order.update({
      where: { id: orderId },
      data: {
        waNotificationSentAt: new Date(),
        waNotificationLastError: null,
        waNotificationLockAt: null,
      },
    });
    return { sent: true };
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Tidak dapat menghubungi bot WhatsApp.";
    await prisma.order.update({
      where: { id: orderId },
      data: { waNotificationLastError: detail, waNotificationLockAt: null },
    });
    console.error(`[WhatsApp] Notifikasi pesanan ${order.orderNumber} gagal:`, error);
    return { sent: false, error: detail };
  }
}
