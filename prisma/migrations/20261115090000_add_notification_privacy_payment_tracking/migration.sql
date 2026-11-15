ALTER TABLE "Order"
ADD COLUMN "waNotificationSentAt" TIMESTAMP(3),
ADD COLUMN "waNotificationLastError" TEXT,
ADD COLUMN "waNotificationAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "waNotificationLockAt" TIMESTAMP(3),
ADD COLUMN "refundedAmount" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "Order"
ALTER COLUMN "total" TYPE INTEGER USING ROUND("total"::numeric)::integer,
ALTER COLUMN "deliveryFee" TYPE INTEGER USING ROUND("deliveryFee"::numeric)::integer;

ALTER TABLE "Expense"
ALTER COLUMN "amount" TYPE INTEGER USING ROUND("amount"::numeric)::integer;

CREATE TABLE "PhoneLookupConsent" (
    "phone" TEXT NOT NULL,
    "adminUserId" TEXT NOT NULL,
    "consentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PhoneLookupConsent_pkey" PRIMARY KEY ("phone")
);

CREATE TABLE "PaymentEvent" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "transactionStatus" TEXT NOT NULL,
    "eventKey" TEXT NOT NULL,
    "grossAmount" INTEGER NOT NULL,
    "refundAmount" INTEGER,
    "fraudStatus" TEXT,
    "paymentType" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PaymentEvent_eventKey_key" ON "PaymentEvent"("eventKey");

CREATE INDEX "PaymentEvent_orderId_receivedAt_idx"
ON "PaymentEvent"("orderId", "receivedAt");

ALTER TABLE "PaymentEvent"
ADD CONSTRAINT "PaymentEvent_orderId_fkey"
FOREIGN KEY ("orderId") REFERENCES "Order"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
