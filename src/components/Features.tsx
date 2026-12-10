"use client";
import Image from "next/image";
import { motion, useReducedMotion } from "framer-motion";
import { UserPlus, MousePointerClick, Radar, MessageCircle } from "lucide-react";

const features = [
  {
    icon: UserPlus,
    title: "Buat akun sendiri",
    desc: "Satu akun pelanggan. Pesanan dan riwayat tersimpan otomatis.",
  },
  {
    icon: MousePointerClick,
    title: "Pesan sekali klik",
    desc: "Pilih kiloan atau satuan, isi alamat antar jemput, pesanan terkirim.",
  },
  {
    icon: Radar,
    title: "Lacak status cucian",
    desc: "Bergerak dari Menunggu sampai Siap Diambil, terlihat langsung di layar.",
  },
  {
    icon: MessageCircle,
    title: "Kabari lewat WhatsApp",
    desc: "Notifikasi perubahan status dikirim ke nomor Anda.",
  },
] as const;

export function Features() {
  const reduce = useReducedMotion();
  const reveal = (i: number) =>
    reduce
      ? {}
      : {
          initial: { opacity: 0, y: 16 },
          whileInView: { opacity: 1, y: 0 },
          viewport: { once: true, amount: 0.3 },
          transition: { duration: 0.5, delay: i * 0.04, ease: [0.16, 1, 0.3, 1] as const },
        };

  return (
    <section className="bg-card">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-12 lg:items-start lg:gap-14 lg:py-24">
        <div className="lg:col-span-4 lg:sticky lg:top-24">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            Kenapa Rossy Laundry
          </p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
            Yang Anda dapat
          </h2>
          <p className="mt-4 max-w-[42ch] text-base leading-relaxed text-muted-foreground">
            Pesan antar jemput, pantau status cucian, dan terima kabar langsung lewat
            WhatsApp tanpa perlu datang bolak-balik.
          </p>
          <div className="relative mt-8 aspect-[4/3] overflow-hidden rounded-2xl border border-blue-200/70 bg-muted shadow-md dark:border-blue-900/40">
            <Image
              src="/clothespins.jpg"
              alt="Jepitan kayu pada rak jemuran"
              fill
              sizes="(max-width: 1024px) 100vw, 33vw"
              className="object-cover"
            />
          </div>
        </div>

        <ul className="grid gap-6 border-t border-border pt-8 sm:grid-cols-2 lg:col-span-8 lg:border-t-0 lg:pt-0">
          {features.map((f, i) => (
            <motion.li
              key={f.title}
              {...reveal(i)}
              className="rounded-2xl border border-border/80 bg-background/60 p-5 transition-colors hover:border-primary/30 hover:bg-accent/40"
            >
              <span className="grid size-10 place-items-center rounded-xl bg-accent text-primary">
                <f.icon size={18} strokeWidth={1.85} />
              </span>
              <h3 className="mt-3.5 text-base font-semibold">{f.title}</h3>
              <p className="mt-1.5 max-w-[36ch] text-sm leading-relaxed text-muted-foreground">
                {f.desc}
              </p>
            </motion.li>
          ))}
        </ul>
      </div>
    </section>
  );
}
