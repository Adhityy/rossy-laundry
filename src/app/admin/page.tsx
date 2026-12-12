"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  Package,
  DollarSign,
  TrendingUp,
  Clock,
  FilePlus,
  Send,
  Search,
  Tags,
  Wallet,
  BarChart3,
  CheckCircle2,
  Eye,
} from "lucide-react";
import { toast } from "sonner";
import {
  Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/StatusBadge";
import { ORDER_STATUSES, STATUS_IN_PROGRESS, STATUS_CANCELLED } from "@/lib/data";
import { isOwnerRole } from "@/lib/roles";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import { jakartaDateParts } from "@/lib/business";
import type { Order } from "@/lib/types";

function nextOf(status: string) {
  const i = ORDER_STATUSES.findIndex((s) => s.key === status);
  return i >= 0 ? ORDER_STATUSES[i + 1] : undefined;
}

const SELESAI_KEY = ORDER_STATUSES.find((s) => s.label === "Selesai")?.key ?? "SELESAI";
const SIAP_DIAMBIL_KEY = ORDER_STATUSES.find((s) => s.label === "Siap Diambil")?.key ?? "SIAP_DIAMBIL";

type QuickFilter = "ALL" | "IN_PROGRESS" | "UNPAID" | "DONE";

export default function AdminDashboard() {
  const { data: session } = useSession();
  const isOwner = isOwnerRole((session?.user as { role?: string } | undefined)?.role);

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [pendingPaymentOrder, setPendingPaymentOrder] = useState<Order | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("ALL");

  const fetchOrders = () => {
    fetch("/api/orders/admin")
      .then((r) => r.json())
      .then((d: unknown) => {
        setOrders(Array.isArray(d) ? (d as Order[]) : []);
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchOrders();
    const timer = setInterval(fetchOrders, 5000);
    return () => clearInterval(timer);
  }, []);

  async function changeStatus(orderId: string, next: string) {
    const previous = orders;
    setSavingId(orderId);
    setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status: next } : o)));
    try {
      const res = await fetch(`/api/orders/${orderId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      if (!res.ok) {
        setOrders(previous);
        toast.error("Gagal mengubah status");
        return;
      }

      const result = (await res.json()) as {
        whatsappNotification?: { sent: boolean; error?: string };
      };
      if (next === SIAP_DIAMBIL_KEY) {
        if (result.whatsappNotification?.sent) {
          toast.success("Pesanan siap diambil dan notifikasi WhatsApp terkirim");
        } else {
          toast.warning(
            `Status siap diambil, tetapi notifikasi WhatsApp gagal: ${
              result.whatsappNotification?.error || "bot tidak terhubung."
            }`
          );
        }
      }
    } catch {
      setOrders(previous);
      toast.error("Tidak bisa terhubung ke server");
    }
    finally { setSavingId(null); }
  }

  async function handleTandaiLunas(orderId: string) {
    setPayingId(orderId);
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "pay" }),
      });

      if (res.ok) {
        toast.success("Pesanan berhasil ditandai LUNAS");
        setOrders((prev) =>
          prev.map((o) => (o.id === orderId ? { ...o, statusPembayaran: "LUNAS", metodePembayaran: "CASH" } : o))
        );
        setPendingPaymentOrder(null);
      } else {
        toast.error("Gagal mengubah status");
      }

    } catch {
      toast.error("Terjadi kesalahan sistem");
    } finally {
      setPayingId(null);
    }
  }

  async function retryWhatsApp(orderId: string) {
    setRetryingId(orderId);
    try {
      const response = await fetch(`/api/orders/${orderId}/whatsapp`, { method: "POST" });
      const result = (await response.json()) as { sent?: boolean; error?: string };
      if (!response.ok || !result.sent) {
        throw new Error(result.error || "Notifikasi WhatsApp gagal dikirim.");
      }
      setOrders((prev) => prev.map((order) => order.id === orderId
        ? { ...order, waNotificationSentAt: new Date().toISOString(), waNotificationLastError: null }
        : order));
      toast.success("Notifikasi WhatsApp terkirim.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Notifikasi WhatsApp gagal dikirim.");
    } finally {
      setRetryingId(null);
    }
  }

  const { year: todayYear, month: todayMonth, day: todayDay } = jakartaDateParts(new Date());
  const todayOrders = orders.filter((order) => {
    const date = jakartaDateParts(order.createdAt);
    return date.year === todayYear && date.month === todayMonth && date.day === todayDay;
  });

  const todayRevenue = todayOrders
    .filter((o) => o.status === SELESAI_KEY)
    .reduce((sum, o) => sum + o.total - (o.refundedAmount ?? 0), 0);
  const totalRevenue = orders
    .filter((o) => o.status === SELESAI_KEY)
    .reduce((sum, o) => sum + o.total - (o.refundedAmount ?? 0), 0);

  const inProgress = orders.filter((o) => STATUS_IN_PROGRESS.includes(o.status as never));
  const activeOrders = orders.filter((o) => o.status !== STATUS_CANCELLED);
  const unpaidOrders = activeOrders.filter((o) => o.statusPembayaran === "BELUM_LUNAS");
  const completedOrders = orders.filter((o) => o.status === SELESAI_KEY);

  const stats = [
    {
      icon: Package,
      label: "Pesanan Hari Ini",
      value: String(todayOrders.length),
      highlight: false,
    },
    {
      icon: Clock,
      label: "Perlu Dikerjakan",
      value: String(inProgress.length),
      highlight: inProgress.length > 0,
    },
    {
      icon: DollarSign,
      label: "Uang Masuk Hari Ini",
      value: formatCurrency(todayRevenue),
      highlight: false,
    },
    {
      icon: TrendingUp,
      label: "Total Pendapatan",
      value: formatCurrency(totalRevenue),
      highlight: false,
    },
  ];

  // --- FILTER DATA: Sederhana, 1 kotak cari + 4 tombol filter cepat ---
  const normalizedSearch = searchQuery.trim().toLocaleLowerCase();
  const filteredOrders = activeOrders.filter((order) => {
    const customerName = (order.customerName || order.user?.name || "Tanpa nama").toLocaleLowerCase();
    const matchesSearch =
      !normalizedSearch ||
      order.orderNumber.toLocaleLowerCase().includes(normalizedSearch) ||
      customerName.includes(normalizedSearch);

    if (!matchesSearch) return false;
    if (quickFilter === "IN_PROGRESS") return STATUS_IN_PROGRESS.includes(order.status as never);
    if (quickFilter === "UNPAID") return order.statusPembayaran === "BELUM_LUNAS";
    if (quickFilter === "DONE") return order.status === SELESAI_KEY;
    return true;
  });

  const filterTabs: { key: QuickFilter; label: string; count: number }[] = [
    { key: "ALL", label: "Semua Aktif", count: activeOrders.length },
    { key: "IN_PROGRESS", label: "Perlu Dikerjakan", count: inProgress.length },
    { key: "UNPAID", label: "Belum Bayar", count: unpaidOrders.length },
    { key: "DONE", label: "Selesai", count: completedOrders.length },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Kelola Pesanan Laundry
          </h1>
          <p className="mt-1 text-sm text-muted-foreground sm:text-base">
            Lihat cucian yang masuk, ubah status pengerjaan, dan catat pembayaran di sini.
          </p>
        </div>
        <Button asChild size="lg" className="h-11 px-5 text-base shadow-sm">
          <Link href="/orders/new?manual=1">
            <FilePlus size={18} strokeWidth={2} /> + Catat Pesanan Baru
          </Link>
        </Button>
      </header>

      {/* Menu Cepat untuk Admin & Pemilik */}
      <div className="flex flex-wrap gap-2.5">
        <Button asChild variant="outline" className="h-10 bg-card">
          <Link href="/admin/prices">
            <Tags size={16} className="text-primary" /> Atur Daftar Harga
          </Link>
        </Button>
        {isOwner && (
          <>
            <Button asChild variant="outline" className="h-10 bg-card">
              <Link href="/admin/expenses">
                <Wallet size={16} className="text-primary" /> Catat Pengeluaran
              </Link>
            </Button>
            <Button asChild variant="outline" className="h-10 bg-card">
              <Link href="/admin/reports">
                <BarChart3 size={16} className="text-primary" /> Laporan Untung Rugi
              </Link>
            </Button>
          </>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {loading
          ? [0, 1, 2, 3].map((i) => (
              <div key={i} className="rounded-2xl border border-border bg-card p-4 sm:p-5">
                <Skeleton className="h-9 w-9" />
                <Skeleton className="mt-3 h-3.5 w-24" />
                <Skeleton className="mt-2 h-6 w-28" />
              </div>
            ))
          : stats.map((s) => (
              <div
                key={s.label}
                className={
                  "rounded-2xl border p-4 sm:p-5 " +
                  (s.highlight
                    ? "border-primary/40 bg-accent/60"
                    : "border-border bg-card")
                }
              >
                <span
                  className={
                    "grid size-9 place-items-center rounded-xl " +
                    (s.highlight
                      ? "bg-primary text-primary-foreground"
                      : "bg-accent text-primary")
                  }
                >
                  <s.icon size={18} strokeWidth={1.85} />
                </span>
                <p className="mt-3 text-xs font-medium text-muted-foreground sm:text-sm">
                  {s.label}
                </p>
                <p className="tabular mt-1 text-xl font-semibold sm:text-2xl">{s.value}</p>
              </div>
            ))}
      </div>

      <Card className="rounded-2xl">
        <CardHeader className="space-y-4 pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle className="text-lg">Daftar Pesanan</CardTitle>
            <div className="relative w-full sm:w-80">
              <Search
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                aria-label="Cari nama pelanggan atau nomor nota"
                placeholder="Cari nama pelanggan atau no. nota..."
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                className="h-10 pl-9 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {filterTabs.map((tab) => {
              const active = quickFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setQuickFilter(tab.key)}
                  className={
                    "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors cursor-pointer " +
                    (active
                      ? "border-primary bg-primary text-primary-foreground shadow-xs"
                      : "border-border bg-background text-foreground hover:bg-accent")
                  }
                >
                  <span>{tab.label}</span>
                  <span
                    className={
                      "tabular rounded-full px-1.5 py-0.5 text-xs " +
                      (active ? "bg-white/20 text-white" : "bg-muted text-muted-foreground")
                    }
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {loading ? (
            <div className="space-y-2 px-6 pb-6">
              {[0, 1, 2, 3, 4].map((i) => (<Skeleton key={i} className="h-12 w-full" />))}
            </div>
          ) : (
            <>
              <div className="md:hidden">
                {filteredOrders.length > 0 && (
                  <p className="mb-3 px-4 text-sm text-muted-foreground">
                    Menampilkan {filteredOrders.length} pesanan.
                  </p>
                )}
                <ul className="space-y-3 px-4 pb-4">
                  {filteredOrders.map((o: any) => (
                    <li key={o.id} className="rounded-xl border border-border bg-background/50 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <span className="tabular text-xs font-medium text-muted-foreground">{o.orderNumber}</span>
                        <span className="tabular text-base font-semibold">{formatCurrency(o.total)}</span>
                      </div>
                      <div className="mt-1.5 text-base font-semibold">{o.customerName || o.user?.name || "Tanpa nama"}</div>
                      {o.pickupAddress && (
                        <div className="mt-1 truncate text-xs text-muted-foreground">Jemput: {o.pickupAddress}</div>
                      )}
                      <div className="mt-1 text-xs text-muted-foreground">{formatDateTime(o.createdAt)}</div>

                      <div className="mt-3 flex flex-col gap-2.5 items-stretch">
                        {nextOf(o.status) ? (
                          <Button
                            size="default"
                            disabled={savingId === o.id}
                            onClick={() => changeStatus(o.id, nextOf(o.status)!.key)}
                            className="w-full justify-center"
                          >
                            {savingId === o.id ? "Menyimpan..." : `Lanjut: ${nextOf(o.status)!.label}`}
                          </Button>
                        ) : (
                          <div>
                            <StatusBadge status={o.status} />
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          {o.statusPembayaran === "DIKEMBALIKAN" || o.statusPembayaran === "REFUND_SEBAGIAN" ? (
                            <span className="inline-flex items-center rounded-lg bg-purple-100 px-3 py-1.5 text-xs font-medium text-purple-700">
                              {o.statusPembayaran === "DIKEMBALIKAN" ? "Dikembalikan" : `Refund ${formatCurrency(o.refundedAmount ?? 0)}`}
                            </span>
                          ) : o.statusPembayaran === 'LUNAS' ? (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-green-100 px-3 py-1.5 text-xs font-semibold text-green-800">
                              <CheckCircle2 size={14} /> Lunas ({o.metodePembayaran || "QRIS"})
                            </span>
                          ) : (
                            <button
                              onClick={() => setPendingPaymentOrder(o)}
                              disabled={payingId === o.id}
                              className="inline-flex items-center rounded-lg bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/20 hover:bg-amber-200 transition-colors cursor-pointer"
                            >
                              {payingId === o.id ? "Memproses..." : "Tandai Lunas (Cash)"}
                            </button>
                          )}

                          <Button asChild size="sm" variant="outline">
                            <Link href={`/orders/${o.id}`}>
                              <Eye size={14} /> Lihat Nota
                            </Link>
                          </Button>
                        </div>
                      </div>
                      {o.status === SIAP_DIAMBIL_KEY && !o.waNotificationSentAt && (
                        <div className="mt-3 space-y-1 border-t border-border pt-2.5">
                          {o.waNotificationLastError && (
                            <p className="text-xs text-destructive">{o.waNotificationLastError}</p>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={retryingId === o.id}
                            onClick={() => retryWhatsApp(o.id)}
                            className="w-full"
                          >
                            <Send size={14} />
                            {retryingId === o.id ? "Mengirim..." : "Kirim ulang WhatsApp"}
                          </Button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
                {filteredOrders.length === 0 && (
                  <p className="px-4 pb-6 text-sm text-muted-foreground">
                    {activeOrders.length === 0 ? "Belum ada pesanan aktif." : "Tidak ada pesanan yang cocok."}
                  </p>
                )}
              </div>

              <div className="hidden overflow-x-auto md:block">
                <Table>
                  <TableCaption className="pb-4">
                    {filteredOrders.length === 0
                      ? activeOrders.length === 0
                        ? "Belum ada pesanan aktif."
                        : "Tidak ada pesanan yang cocok."
                      : `Menampilkan ${filteredOrders.length} pesanan.`}
                  </TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-6">No. Nota</TableHead>
                      <TableHead>Pelanggan</TableHead>
                      <TableHead>Tanggal</TableHead>
                      <TableHead>Proses & Pembayaran</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead className="pr-6 text-right">Nota</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredOrders.map((o: any) => (
                      <TableRow key={o.id}>
                        <TableCell className="tabular pl-6 text-xs font-medium">{o.orderNumber}</TableCell>
                        <TableCell>
                          <div className="font-medium">{o.customerName || o.user?.name || "Tanpa nama"}</div>
                          {o.pickupAddress && (
                            <div className="mt-0.5 max-w-[30ch] truncate text-xs text-muted-foreground">Jemput: {o.pickupAddress}</div>
                          )}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">{formatDateTime(o.createdAt)}</TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-2">
                            {nextOf(o.status) ? (
                              <Button
                                size="sm"
                                disabled={savingId === o.id}
                                onClick={() => changeStatus(o.id, nextOf(o.status)!.key)}
                              >
                                {savingId === o.id ? "Menyimpan..." : `Lanjut: ${nextOf(o.status)!.label}`}
                              </Button>
                            ) : (
                              <StatusBadge status={o.status} />
                            )}

                            {o.statusPembayaran === "DIKEMBALIKAN" || o.statusPembayaran === "REFUND_SEBAGIAN" ? (
                              <span className="inline-flex items-center rounded-lg bg-purple-100 px-3 py-1.5 text-xs font-medium text-purple-700">
                                {o.statusPembayaran === "DIKEMBALIKAN" ? "Dikembalikan" : `Refund ${formatCurrency(o.refundedAmount ?? 0)}`}
                              </span>
                            ) : o.statusPembayaran === 'LUNAS' ? (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-green-100 px-3 py-1.5 text-xs font-semibold text-green-800">
                                <CheckCircle2 size={14} /> Lunas ({o.metodePembayaran || "QRIS"})
                              </span>
                            ) : (
                              <button
                                onClick={() => setPendingPaymentOrder(o)}
                                disabled={payingId === o.id}
                                className="inline-flex items-center rounded-lg bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/20 hover:bg-amber-200 transition-colors cursor-pointer"
                                title="Klik jika pelanggan sudah bayar tunai"
                              >
                                {payingId === o.id ? "Memproses..." : "Tandai Lunas (Cash)"}
                              </button>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="tabular text-right text-sm font-semibold">{formatCurrency(o.total)}</TableCell>
                        <TableCell className="pr-6 text-right">
                          <div className="flex items-center justify-end gap-2">
                            {o.status === SIAP_DIAMBIL_KEY && !o.waNotificationSentAt && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={retryingId === o.id}
                                onClick={() => retryWhatsApp(o.id)}
                                title={o.waNotificationLastError || "Kirim ulang notifikasi WhatsApp"}
                              >
                                <Send size={14} />
                                {retryingId === o.id ? "Mengirim..." : "Kirim WA"}
                              </Button>
                            )}
                            <Button asChild size="sm" variant="outline">
                              <Link href={`/orders/${o.id}`}>
                                <Eye size={14} /> Lihat Nota
                              </Link>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={pendingPaymentOrder !== null}
        onOpenChange={(open) => {
          if (!open && payingId !== pendingPaymentOrder?.id) {
            setPendingPaymentOrder(null);
          }
        }}
      >
        <DialogContent showCloseButton={payingId !== pendingPaymentOrder?.id}>
          <DialogHeader>
            <div className="mb-2 flex size-11 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <Wallet size={22} />
            </div>
            <DialogTitle>Konfirmasi Pembayaran Tunai</DialogTitle>
            <DialogDescription>
              Pastikan pelanggan sudah membayar sebelum menandai pesanan ini sebagai lunas.
            </DialogDescription>
          </DialogHeader>

          {pendingPaymentOrder && (
            <div className="rounded-xl border bg-muted/40 p-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Pesanan</p>
                  <p className="mt-1 font-semibold">{pendingPaymentOrder.orderNumber}</p>
                  {pendingPaymentOrder.customerName && (
                    <p className="mt-1 text-sm text-muted-foreground">{pendingPaymentOrder.customerName}</p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Total</p>
                  <p className="mt-1 font-semibold tabular">{formatCurrency(pendingPaymentOrder.total)}</p>
                </div>
              </div>
              <div className="mt-3 border-t pt-3 text-sm">
                <span className="text-muted-foreground">Metode pembayaran:</span>{" "}
                <span className="font-medium">Tunai (Cash)</span>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              disabled={payingId === pendingPaymentOrder?.id}
              onClick={() => setPendingPaymentOrder(null)}
            >
              Batal
            </Button>
            <Button
              disabled={payingId === pendingPaymentOrder?.id}
              onClick={() => {
                if (pendingPaymentOrder) {
                  void handleTandaiLunas(pendingPaymentOrder.id);
                }
              }}
            >
              <CheckCircle2 size={16} />
              {payingId === pendingPaymentOrder?.id ? "Memproses..." : "Ya, Tandai Lunas"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}