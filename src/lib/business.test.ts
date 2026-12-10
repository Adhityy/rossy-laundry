import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { isValidMidtransSignature } from "./midtrans";
import {
  belongsToPeriod,
  jakartaDateParts,
  paymentMethodForMidtrans,
  nextOrderStatus,
  paymentStatusForMidtrans,
  toRupiah,
} from "./business";

test("Rupiah totals are rounded to safe whole Rupiah", () => {
  assert.equal(toRupiah(17_500.4), 17_500);
  assert.equal(toRupiah(17_500.5), 17_501);
  assert.throws(() => toRupiah(Number.NaN), RangeError);
  assert.throws(() => toRupiah(-1), RangeError);
});

test("financial periods use Jakarta calendar dates for every transaction", () => {
  assert.deepEqual(jakartaDateParts("2026-10-31T16:59:59.000Z"), {
    year: 2026,
    month: 9,
    day: 31,
  });
  assert.equal(belongsToPeriod("2026-10-31T16:59:59.000Z", { year: 2026, month: 9 }), true);
  assert.equal(belongsToPeriod("2026-10-31T17:00:00.000Z", { year: 2026, month: 9 }), false);
  assert.equal(belongsToPeriod("2026-10-31T17:00:00.000Z", { year: 2026, month: 10 }), true);
});

test("order status can move forward exactly one step", () => {
  const statuses = ["MENUNGGU", "DIPROSES", "SIAP_DIAMBIL", "SELESAI"];
  assert.deepEqual(nextOrderStatus(statuses, "MENUNGGU", "DIPROSES"), { valid: true });
  assert.deepEqual(nextOrderStatus(statuses, "MENUNGGU", "SELESAI"), { valid: false, reason: "skip" });
  assert.deepEqual(nextOrderStatus(statuses, "DIPROSES", "MENUNGGU"), { valid: false, reason: "backward" });
  assert.deepEqual(nextOrderStatus(statuses, "DIPROSES", "DIPROSES"), { valid: false, reason: "same" });
});

test("Midtrans states distinguish paid, unpaid, challenge and refund notifications", () => {
  assert.equal(paymentStatusForMidtrans("settlement"), "LUNAS");
  assert.equal(paymentStatusForMidtrans("capture", "accept"), "LUNAS");
  assert.equal(paymentStatusForMidtrans("capture"), null);
  assert.equal(paymentStatusForMidtrans("capture", "challenge"), null);
  assert.equal(paymentStatusForMidtrans("expire"), "BELUM_LUNAS");
  assert.equal(paymentStatusForMidtrans("refund"), "REFUND");
  assert.equal(paymentStatusForMidtrans("partial_refund"), "PARTIAL_REFUND");
});

test("payment methods shown to customers match the selected Midtrans channel", () => {
  assert.equal(paymentMethodForMidtrans("qris"), "QRIS");
  assert.equal(paymentMethodForMidtrans("bank_transfer"), "Transfer bank");
  assert.equal(paymentMethodForMidtrans(), "Online");
});

test("Midtrans webhook signatures preserve the exact gross_amount string", () => {
  const orderId = "RL-261123-9785-1795452123456";
  const statusCode = "200";
  const grossAmount = "21000.00";
  const serverKey = "test-server-key";
  const signature = createHash("sha512")
    .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
    .digest("hex");

  assert.equal(isValidMidtransSignature(orderId, statusCode, grossAmount, signature, serverKey), true);
  assert.equal(isValidMidtransSignature(orderId, statusCode, "21000", signature, serverKey), false);
  assert.equal(isValidMidtransSignature(orderId, statusCode, grossAmount, "invalid", serverKey), false);
});
