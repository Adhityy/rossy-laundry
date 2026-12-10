"use client";
import Link from "next/link";
import Image from "next/image";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, MessageCircle, MapPin, Sparkles, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LAUNDRY_INFO, SERVICE_AREA } from "@/lib/data";

const WA_LINK = `https://wa.me/${LAUNDRY_INFO.whatsapp}`;

export function Hero() {
  const reduce = useReducedMotion();
  const rise = (delay: number) =>
    reduce
      ? {}
      : {
          initial: { opacity: 0, y: 22 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.7, delay, ease: [0.16, 1, 0.3, 1] as const },
        };

  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-blue-50/80 via-background to-background dark:from-blue-950/30 dark:via-background">
      {/* Dekorasi glow biru lembut di sudut kanan atas */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 right-0 h-[420px] w-[420px] rounded-full bg-sky-400/15 blur-3xl dark:bg-blue-500/15"
      />

      <div className="relative mx-auto grid min-h-[calc(100dvh-4rem)] max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:gap-14 lg:py-20">
        <div className="lg:col-span-6">
          <motion.div {...rise(0)}>
            <span className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3.5 py-1.5 text-xs font-medium text-blue-700 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300">
              <Sparkles size={13} strokeWidth={2} />
              Antar Jemput Gratis · Area Kunciran
            </span>
          </motion.div>

          <motion.h1
            {...rise(0.05)}
            className="mt-5 text-4xl font-semibold leading-[1.06] tracking-tight sm:text-5xl lg:text-6xl"
          >
            Cuci kiloan,
            <span className="block text-primary">selesai dua hari.</span>
          </motion.h1>

          <motion.p
            {...rise(0.1)}
            className="mt-5 max-w-[46ch] text-base leading-relaxed text-muted-foreground sm:text-lg"
          >
            Pakaian bersih, rapi, dan wangi tanpa ribet. Antar jemput gratis dengan harga
            transparan per kilo.
          </motion.p>

          <motion.div {...rise(0.16)} className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg" className="shadow-md shadow-primary/20">
              <Link href="/orders/new">
                Buat Pesanan <ArrowRight size={16} strokeWidth={2} />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="bg-card/80 backdrop-blur-sm">
              <a href={WA_LINK} target="_blank" rel="noopener noreferrer">
                <MessageCircle size={16} strokeWidth={2} /> Chat WhatsApp
              </a>
            </Button>
          </motion.div>

          <motion.div
            {...rise(0.22)}
            className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-muted-foreground"
          >
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 size={14} className="text-primary" /> Mulai Rp 7.000/kg
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 size={14} className="text-primary" /> Update via WhatsApp
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 size={14} className="text-primary" /> Lacak Status Online
            </span>
          </motion.div>

          {/* Info area layanan */}
          <motion.p
            {...rise(0.26)}
            className="mt-5 flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground/80"
          >
            <MapPin size={13} className="mt-0.5 shrink-0 text-primary" strokeWidth={2} />
            <span className="max-w-[46ch]">{SERVICE_AREA}</span>
          </motion.p>
        </div>

        <motion.div
          {...(reduce
            ? {}
            : {
                initial: { opacity: 0, y: 28 },
                animate: { opacity: 1, y: 0 },
                transition: { duration: 0.8, delay: 0.12, ease: [0.16, 1, 0.3, 1] as const },
              })}
          className="relative lg:col-span-6"
        >
          <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-blue-200/70 bg-muted shadow-xl shadow-blue-900/10 dark:border-blue-900/50 lg:aspect-auto lg:h-[min(560px,62vh)]">
            <Image
              src="/rossy-laundry.jpg"
              alt="Deretan mesin cuci di ruang laundry"
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="object-cover"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-slate-950/60 to-transparent" />
            <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-3 rounded-xl border border-white/25 bg-white/90 px-4 py-3 text-slate-900 shadow-lg backdrop-blur-md dark:border-slate-700/70 dark:bg-slate-900/90 dark:text-slate-100 sm:right-auto">
              <div>
                <p className="text-xs font-medium text-primary">Layanan Express & Reguler</p>
                <p className="text-sm font-semibold">Bersih, Rapi & Wangi Tahan Lama</p>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
