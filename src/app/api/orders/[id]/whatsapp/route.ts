import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { isStaffRole } from "@/lib/roles";
import { sendOrderCompletionNotification } from "@/lib/whatsapp-notifications";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (!session?.user || !isStaffRole(role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: session?.user ? 403 : 401 });
  }

  try {
    const { id } = await params;
    const result = await sendOrderCompletionNotification(id);
    return NextResponse.json(result, { status: result.sent ? 200 : 502 });
  } catch (error) {
    console.error("Gagal memproses retry notifikasi WhatsApp", error);
    return NextResponse.json({ error: "Gagal memproses notifikasi." }, { status: 500 });
  }
}

export const runtime = "nodejs";
