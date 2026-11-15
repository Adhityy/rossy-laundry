const BUSINESS_TIME_ZONE = "Asia/Jakarta";

export function toRupiah(amount: number): number {
  if (!Number.isFinite(amount) || amount < 0 || !Number.isSafeInteger(Math.round(amount))) {
    throw new RangeError("Jumlah Rupiah tidak valid.");
  }
  return Math.round(amount);
}

export function jakartaDateParts(value: Date | string) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) throw new RangeError("Tanggal tidak valid.");

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: BUSINESS_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: "year" | "month" | "day") => {
    const value = parts.find((item) => item.type === type)?.value;
    if (!value) throw new Error(`Bagian tanggal ${type} tidak tersedia.`);
    return Number(value);
  };
  return { year: part("year"), month: part("month") - 1, day: part("day") };
}

export function currentJakartaDateInput(now = new Date()): string {
  const { year, month, day } = jakartaDateParts(now);
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function jakartaDateAsUtc(value: Date | string): Date {
  const { year, month, day } = jakartaDateParts(value);
  return new Date(Date.UTC(year, month, day));
}

export function belongsToPeriod(
  value: Date | string,
  period: { year: number; month?: number }
): boolean {
  const date = jakartaDateParts(value);
  return date.year === period.year && (period.month === undefined || date.month === period.month);
}

export function nextOrderStatus(
  statuses: readonly string[],
  current: string,
  requested: string
): { valid: true } | { valid: false; reason: "unknown" | "same" | "backward" | "skip" } {
  const from = statuses.indexOf(current);
  const to = statuses.indexOf(requested);
  if (from < 0 || to < 0) return { valid: false, reason: "unknown" };
  if (to === from) return { valid: false, reason: "same" };
  if (to < from) return { valid: false, reason: "backward" };
  if (to !== from + 1) return { valid: false, reason: "skip" };
  return { valid: true };
}

export function paymentStatusForMidtrans(
  status: string,
  fraudStatus?: string
): "LUNAS" | "BELUM_LUNAS" | "REFUND" | "PARTIAL_REFUND" | null {
  if (status === "settlement") return "LUNAS";
  if (status === "capture") return fraudStatus === "accept" ? "LUNAS" : null;
  if (status === "refund") return "REFUND";
  if (status === "partial_refund") return "PARTIAL_REFUND";
  if (["pending", "expire", "cancel", "deny", "failure"].includes(status)) {
    return "BELUM_LUNAS";
  }
  return null;
}

export function paymentMethodForMidtrans(paymentType?: string): string {
  const labels: Record<string, string> = {
    qris: "QRIS",
    bank_transfer: "Transfer bank",
    echannel: "Transfer bank",
    cstore: "Gerai retail",
    gopay: "GoPay",
    shopeepay: "ShopeePay",
    credit_card: "Kartu kredit",
    akulaku: "Akulaku",
    kredivo: "Kredivo",
    uob_ezpay: "UOB EZPay",
    bca_klikpay: "BCA KlikPay",
    bri_epay: "BRI E-Pay",
    danamon_online: "Danamon Online",
  };
  return paymentType ? labels[paymentType] ?? "Online" : "Online";
}
