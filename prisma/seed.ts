import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { PRICES } from "./prices";

const prisma = new PrismaClient();

async function seedOwner() {
  const email = process.env.SEED_OWNER_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_OWNER_PASSWORD;
  const name = process.env.SEED_OWNER_NAME?.trim();
  if (!email || !password || !name) {
    throw new Error("SEED_OWNER_EMAIL, SEED_OWNER_NAME, dan SEED_OWNER_PASSWORD wajib diatur.");
  }
  if (password.length < 12) {
    throw new Error("SEED_OWNER_PASSWORD minimal 12 karakter.");
  }

  const hash = await bcrypt.hash(password, 12);
  await prisma.user.upsert({
    where: { email },
    update: { name, role: "OWNER" },
    create: {
      name,
      email,
      password: hash,
      role: "OWNER",
    },
  });
}

async function seedPrices() {
  for (const [i, row] of PRICES.entries()) {
    await prisma.priceItem.upsert({
      where: { category_name: { category: row.category, name: row.name } },
      update: {
        laundryPrice: row.laundry,
        dryCleanPrice: row.dryClean,
        note: row.note ?? null,
        sortOrder: i,
        active: true,
      },
      create: {
        category: row.category,
        name: row.name,
        laundryPrice: row.laundry,
        dryCleanPrice: row.dryClean,
        note: row.note ?? null,
        sortOrder: i,
      },
    });
  }
}

async function main() {
  await seedOwner();
  await seedPrices();

  const [users, prices] = await Promise.all([
    prisma.user.count(),
    prisma.priceItem.count(),
  ]);
  const priced = await prisma.priceItem.count({
    where: { laundryPrice: { not: null } },
  });
  console.log(`Seeded! users=${users} priceItems=${prices} (berharga=${priced})`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
