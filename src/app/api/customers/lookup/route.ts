import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { normalizePhone, phoneVariants } from "@/lib/utils";
import { lookupPhoneName } from "@/lib/osint";
import { isStaffRole } from "@/lib/roles";

/**
 * Ambil nama pemilik nomor WhatsApp - khusus admin, dipakai form pesanan datang langsung.
 *
 * Tiga sumber, berurutan, berhenti di yang pertama cocok:
 *   1. akun      - akun terdaftar di aplikasi ini (dapat email + alamat)
 *   2. catatan   - nama yang pernah admin input untuk nomor itu
 *   3. osint     - Truecaller, untuk nomor yang belum pernah tercatat sama sekali
 *
 * Hasil OSINT disimpan ke Contact supaya hitungan berikutnya instan dan tidak menghabiskan
 * kuota pencarian.
 */
export async function GET(req: Request) {
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (!session?.user || !isStaffRole(role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: session?.user ? 403 : 401 });
  }

  const raw = new URL(req.url).searchParams.get("phone") ?? "";
  const variants = phoneVariants(raw);
  if (variants.length === 0) {
    return NextResponse.json({ error: "Nomor tidak valid" }, { status: 400 });
  }
  const normalized = normalizePhone(raw) || "";
  const externalConsent = new URL(req.url).searchParams.get("externalConsent") === "1";

  // 1. akun terdaftar
  const user = await prisma.user.findFirst({
    where: { phone: { in: variants } },
    select: { name: true, email: true, address: true, createdAt: true },
  });
  if (user) {
    return NextResponse.json({ found: true, source: "akun", ...user });
  }

  // 2. catatan lokal
  const contact = normalized
    ? await prisma.contact.findUnique({ where: { phone: normalized } })
    : null;
  if (contact) {
    return NextResponse.json({
      found: true,
      source: "catatan",
      name: contact.name,
      email: null,
      address: null,
      updatedAt: contact.updatedAt,
    });
  }

  if (!externalConsent) {
    return NextResponse.json({
      found: false,
      source: "lokal",
      detail: "pencarian eksternal belum disetujui",
    });
  }

  const adminUserId = (session.user as { id?: string }).id;
  if (!adminUserId) {
    return NextResponse.json({ error: "Identitas admin tidak tersedia" }, { status: 401 });
  }
  await prisma.phoneLookupConsent.upsert({
    where: { phone: normalized },
    update: { adminUserId, consentAt: new Date() },
    create: { phone: normalized, adminUserId },
  });

  // 3. OSINT only after the customer has explicitly agreed to this lookup.
  const hit = await lookupPhoneName(normalized || raw);
  if (hit.name && normalized) {
    await prisma.contact.upsert({
      where: { phone: normalized },
      update: { name: hit.name },
      create: { phone: normalized, name: hit.name },
    });
    return NextResponse.json({ found: true, source: "osint", name: hit.name, email: null, address: null });
  }

  return NextResponse.json({
    found: false,
    source: "osint",
    detail: hit.detail ?? null,
  });
}

export async function DELETE(req: Request) {
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (!session?.user || !isStaffRole(role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: session?.user ? 403 : 401 });
  }

  const phone = normalizePhone(new URL(req.url).searchParams.get("phone") ?? "");
  if (!phone) return NextResponse.json({ error: "Nomor tidak valid" }, { status: 400 });

  await prisma.$transaction([
    prisma.contact.deleteMany({ where: { phone } }),
    prisma.phoneLookupConsent.deleteMany({ where: { phone } }),
  ]);
  return NextResponse.json({ ok: true });
}
