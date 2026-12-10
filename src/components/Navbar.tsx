"use client";
import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { useSession } from "next-auth/react";
import { Menu, X, Shirt, ArrowRight, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isStaffRole, isOwnerRole } from "@/lib/roles";

const links = [
  { href: "/", label: "Beranda" },
  { href: "/#layanan", label: "Layanan" },
  { href: "/#harga", label: "Daftar Harga" },
  { href: "/orders/new", label: "Buat Pesanan" },
  { href: "/orders", label: "Riwayat" },
];

const adminLinks = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/prices", label: "Harga" },
];

export function Navbar() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const reduce = useReducedMotion();
  const role = (session?.user as { role?: string } | undefined | null)?.role;
  const isStaff = isStaffRole(role);
  const isOwner = isOwnerRole(role);
  const authed = status === "authenticated";
  const isGuest = status === "unauthenticated";
  const items = isStaff
    ? [
        ...adminLinks,
        ...(isOwner
          ? [
              { href: "/admin/reports", label: "Laporan" },
              { href: "/admin/expenses", label: "Pengeluaran" },
            ]
          : []),
      ]
    : links
        .filter((link) => !isGuest || link.href !== "/orders")
        .map((link) =>
          isGuest && link.href === "/orders/new"
            ? { ...link, href: "/login?callbackUrl=%2Forders%2Fnew" }
            : link
        );

  const accountLabel = authed ? "Profil" : "Masuk";
  const accountHref = authed ? "/profile" : "/login";
  const accountPrimary = !authed;

  const linkClass = (active: boolean) =>
    [
      "rounded-lg px-3 py-2 text-sm font-medium transition-colors",
      active
        ? "bg-accent text-accent-foreground"
        : "text-muted-foreground hover:bg-accent/70 hover:text-foreground",
    ].join(" ");

  const isActive = (href: string) => {
    if (href.includes("#")) return false;
    if (href === "/") return pathname === "/";
    return pathname.startsWith(href);
  };

  return (
    <nav className="fixed inset-x-0 top-0 z-50 border-b border-border/70 bg-background/85 backdrop-blur-xl">
      <div className="flex h-16 w-full items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
        {/* Logo — selalu di kiri */}
        <Link href="/" className="flex shrink-0 items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-lg bg-gradient-to-br from-blue-600 to-sky-500 text-white shadow-sm shadow-blue-500/25">
            <Shirt size={16} strokeWidth={2} />
          </span>
          <span className="text-[15px] font-semibold tracking-tight">Rossy Laundry</span>
        </Link>

        {/* Menu tengah — desktop */}
        <div className="hidden items-center gap-1 md:flex">
          {items.map((l) => (
            <Link key={l.href} href={l.href} className={linkClass(isActive(l.href))}>
              {l.label}
            </Link>
          ))}
        </div>

        {/* Aksi kanan — selalu di kanan */}
        <div className="flex items-center gap-1.5">
          <Button
            asChild
            variant={accountPrimary ? "default" : "outline"}
            className="hidden sm:inline-flex"
          >
            <Link href={accountHref} className="flex items-center gap-1.5">
              {!accountPrimary && <UserRound size={15} strokeWidth={2} />}
              {accountLabel}
              {accountPrimary && <ArrowRight size={15} strokeWidth={2} />}
            </Link>
          </Button>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? "Tutup menu" : "Buka menu"}
            aria-expanded={open}
            className="grid size-9 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 md:hidden"
          >
            {open ? <X size={19} strokeWidth={1.75} /> : <Menu size={19} strokeWidth={1.75} />}
          </button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={reduce ? { height: "auto" } : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={reduce ? { height: "auto" } : { height: 0, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden border-t border-border md:hidden"
          >
            <div className="flex flex-col gap-1 px-4 py-3 sm:px-6">
              {items.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  onClick={() => setOpen(false)}
                  className={linkClass(isActive(l.href))}
                >
                  {l.label}
                </Link>
              ))}
              <Button asChild variant={accountPrimary ? "default" : "outline"} className="mt-2">
                <Link href={accountHref} onClick={() => setOpen(false)}>
                  {accountLabel}
                </Link>
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  );
}