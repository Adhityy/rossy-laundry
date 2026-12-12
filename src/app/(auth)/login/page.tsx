"use client";
import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  Shirt,
  Sparkles,
} from "lucide-react";
import { signIn, getSession } from "next-auth/react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await signIn("credentials", { email, password, redirect: false });
      if (res?.error) {
        setError("Email atau password salah.");
        return;
      }

      const session = await getSession();

      const role = (session?.user as { role?: string } | undefined)?.role;
      if (role === "ADMIN" || role === "OWNER") {
        router.push("/admin");
      } else {
        const requestedPath = new URLSearchParams(window.location.search).get("callbackUrl");
        const destination = requestedPath?.startsWith("/orders") ? requestedPath : "/";
        router.push(destination);
      }

      router.refresh();
    } catch {
      setError("Tidak bisa terhubung ke server. Coba lagi.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-[calc(100dvh-4rem)] overflow-hidden bg-gradient-to-br from-blue-50 via-background to-sky-100/70 px-4 py-8 dark:from-blue-950/40 dark:via-background dark:to-slate-950 sm:px-6 lg:px-8 lg:py-12">
      <div
        aria-hidden
        className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-blue-300/20 blur-3xl dark:bg-blue-500/10"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-sky-300/25 blur-3xl dark:bg-sky-500/10"
      />

      <div className="relative mx-auto grid min-h-[calc(100dvh-8rem)] w-full max-w-6xl overflow-hidden rounded-[28px] border border-blue-100/80 bg-card shadow-2xl shadow-blue-950/10 dark:border-blue-900/50 lg:grid-cols-[0.95fr_1.05fr]">
        <section className="flex items-center px-6 py-10 sm:px-10 lg:px-14">
          <div className="mx-auto w-full max-w-md">
            <div className="mb-8 inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300">
              <Sparkles size={14} aria-hidden />
              Laundry lebih mudah dengan akun
            </div>

            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              Selamat datang kembali
            </h1>
            <p className="mt-3 max-w-[42ch] text-sm leading-relaxed text-muted-foreground sm:text-base">
              Masuk untuk melihat riwayat pesanan, melacak cucian, dan mengatur profil Anda.
            </p>

            <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
              <div className="space-y-2">
                <Label htmlFor="email" className="text-sm font-medium">
                  Email
                </Label>
                <div className="relative">
                  <Mail
                    size={17}
                    aria-hidden
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground"
                  />
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@email.com"
                    className="h-11 rounded-xl pl-10"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="password" className="text-sm font-medium">
                  Password
                </Label>
                <div className="relative">
                  <LockKeyhole
                    size={17}
                    aria-hidden
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground"
                  />
                  <Input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password"
                    className="h-11 rounded-xl pl-10 pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((visible) => !visible)}
                    className="absolute right-3 top-1/2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
                  </button>
                </div>
              </div>

              {error && (
                <p
                  role="alert"
                  className="rounded-xl border border-destructive/20 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
                >
                  {error}
                </p>
              )}

              <Button
                type="submit"
                size="lg"
                className="h-12 w-full rounded-xl shadow-lg shadow-primary/20"
                disabled={loading}
              >
                {loading ? "Memproses..." : "Masuk"}
                {!loading && <ArrowRight size={17} aria-hidden />}
              </Button>
            </form>

            <p className="mt-7 text-center text-sm text-muted-foreground">
              Belum punya akun?{" "}
              <Link href="/register" className="font-semibold text-primary hover:underline">
                Daftar sekarang
              </Link>
            </p>
          </div>
        </section>

        <aside className="relative hidden overflow-hidden bg-blue-950 lg:block">
          <Image
            src="/rossy-laundry.jpg"
            alt="Ruang laundry Rossy dengan mesin cuci"
            fill
            priority
            sizes="(min-width: 1024px) 50vw"
            className="object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-blue-950 via-blue-950/45 to-blue-950/10" />
          <div
            aria-hidden
            className="absolute -right-20 -top-20 h-72 w-72 rounded-full border-[46px] border-white/10"
          />

          <div className="relative flex h-full flex-col justify-between p-10 text-white">
            <div className="flex justify-end">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/15 px-3.5 py-2 text-xs font-medium backdrop-blur-md">
                <Shirt size={15} aria-hidden />
                Rossy Laundry
              </span>
            </div>

            <div className="max-w-lg">
              <p className="mb-4 inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.18em] text-blue-200">
                <Sparkles size={14} aria-hidden />
                Bersih, rapi, dan wangi
              </p>
              <h2 className="text-4xl font-semibold leading-tight tracking-tight">
                Cucian beres, waktu Anda tetap punya banyak cerita.
              </h2>
              <p className="mt-4 max-w-[46ch] text-sm leading-relaxed text-blue-100/90">
                Kelola pesanan, pantau progres, dan nikmati layanan laundry tanpa ribet.
              </p>

              <div className="mt-7 grid gap-3 text-sm sm:grid-cols-2">
                <span className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3.5 py-3 backdrop-blur-sm">
                  <CheckCircle2 size={17} className="text-blue-300" aria-hidden />
                  Update status pesanan
                </span>
                <span className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3.5 py-3 backdrop-blur-sm">
                  <CheckCircle2 size={17} className="text-blue-300" aria-hidden />
                  Riwayat selalu tersimpan
                </span>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}