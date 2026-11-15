// Response shapes returned by the route handlers in src/app/api.

export type OrderItemPayload = {
  name: string;
  qty: number;
  price: number;
};

export type OrderStatusLog = {
  id: string;
  status: string;
  note: string;
  createdAt: string;
};

export type Order = {
  id: string;
  orderNumber: string;
  userId?: string | null;
  whatsapp: string;
  service: string; // KILOAN | SATUAN
  washType: "LAUNDRY" | "DRY_CLEAN";
  status: string; // see ORDER_STATUSES, or DIBATALKAN
  statusPembayaran?: "BELUM_LUNAS" | "LUNAS" | "DP" | "REFUND_SEBAGIAN" | "DIKEMBALIKAN";
  refundedAmount?: number;
  metodePembayaran?: string | null;
  waNotificationSentAt?: string | null;
  waNotificationLastError?: string | null;
  waNotificationAttempts?: number;
  cancelReason?: string | null;
  cancelledAt?: string | null;
  deliveryType: "PICKUP" | "DELIVERY";
  pickupAddress: string | null;
  deliveryFee: number;
  /** Stored as a JSON string by POST /api/orders; older rows may already be parsed. */
  items: string | OrderItemPayload[];
  weight: number | null;
  total: number;
  notes: string | null;
  customerName?: string | null;
  review?: Review | null;
  createdAt: string;
  updatedAt: string;
  statusLogs?: OrderStatusLog[];
  user?: { name: string; email: string; phone: string | null };
};

export type Review = {
  id: string;
  orderId: string | null;
  name: string;
  rating: number; // 1..5
  comment: string;
  createdAt: string;
};

export type PriceItem = {
  id: string;
  category: string; // PAKAIAN | RUMAH_TANGGA
  name: string;
  laundryPrice: number | null;
  dryCleanPrice: number | null;
  note: string | null;
};

export type Expense = {
  id: string;
  description: string;
  amount: number;
  category: string;
  date: string;
};

/** Items may arrive as a JSON string, so normalise before rendering. */
export function parseItems(items: Order["items"]): OrderItemPayload[] {
  if (Array.isArray(items)) return items;
  try {
    const parsed = JSON.parse(items) as unknown;
    return Array.isArray(parsed) ? (parsed as OrderItemPayload[]) : [];
  } catch {
    return [];
  }
}
