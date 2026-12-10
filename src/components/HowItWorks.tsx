"use client";
import { motion, useReducedMotion } from "framer-motion";
import { ClipboardList, Truck, Sparkles } from "lucide-react";

const steps = [
  {
    step: "01",
    icon: ClipboardList,
    title: "Pesan Online atau WA",
    desc: "Pilih layanan kiloan atau satuan dan tentukan alamat penjemputan.",
  },
  {
    step: "02",
    icon: Truck,
    title: "Kurir Jemput Gratis",
    desc: "Tim kami datang menjemput cucian langsung ke rumah Anda sesuai jadwal.",
  },
  {
    step: "03",
    icon: Sparkles,
    title: "Bersih & Diantar Kembali",
    desc: "Pakaian dicuci higienis, disetrika rapi, dan diantar kembali dalam 1–2 hari.",
  },
];

export function HowItWorks() {
  const reduce = useReducedMotion();

  return (
    <section className="border-y border-border/80 bg-blue-50/50 py-14 dark:bg-blue-950/15 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              Cara Kerja
            </p>
            <h2 className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl">
              Tiga langkah mudah, cucian beres
            </h2>
          </div>
          <p className="max-w-[42ch] text-sm text-muted-foreground">
            Tanpa perlu keluar rumah—pantau proses cucian dari HP Anda kapan saja.
          </p>
        </div>

        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {steps.map((item, i) => (
            <motion.div
              key={item.step}
              {...(reduce
                ? {}
                : {
                    initial: { opacity: 0, y: 16 },
                    whileInView: { opacity: 1, y: 0 },
                    viewport: { once: true, amount: 0.25 },
                    transition: { duration: 0.45, delay: i * 0.08 },
                  })}
              className="relative rounded-2xl border border-blue-100 bg-card p-6 shadow-xs transition-all hover:border-primary/30 hover:shadow-md hover:shadow-blue-500/5 dark:border-blue-900/40"
            >
              <div className="flex items-center justify-between">
                <span className="grid size-11 place-items-center rounded-xl bg-accent text-primary">
                  <item.icon size={20} strokeWidth={1.85} />
                </span>
                <span className="tabular text-xs font-semibold text-primary/60">
                  LANGKAH {item.step}
                </span>
              </div>
              <h3 className="mt-4 text-base font-semibold">{item.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                {item.desc}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
