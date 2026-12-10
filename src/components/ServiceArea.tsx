"use client";
import { MapPin, Truck } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";

const AREAS = [
  "Kelurahan Kunciran Indah",
  "Kelurahan Kunciran Jaya",
  "Kelurahan Kunciran Baru",
  "Kelurahan Pinang",
  "Perumahan Fortune Regency (Kunciran Jaya)",
  "Sekitar Kecamatan Pinang",
];

const MAP_EMBED_SRC =
  "https://www.google.com/maps?q=Kunciran,+Pinang,+Tangerang&output=embed";

export function ServiceArea() {
  const reduce = useReducedMotion();
  const reveal = reduce
    ? {}
    : {
        initial: { opacity: 0, y: 18 },
        whileInView: { opacity: 1, y: 0 },
        viewport: { once: true, amount: 0.25 },
        transition: { duration: 0.55, ease: [0.16, 1, 0.3, 1] as const },
      };

  return (
    <section className="border-y border-border/80 bg-blue-50/40 dark:bg-blue-950/10">
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:py-24">
        <div className="grid gap-10 lg:grid-cols-2 lg:items-start lg:gap-14">
          {/* Kiri: judul + list area */}
          <motion.div {...reveal}>
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              Jangkauan Antar Jemput
            </p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
              Area layanan kami
            </h2>
            <p className="mt-4 max-w-[52ch] text-base leading-relaxed text-muted-foreground">
              Kami melayani antar jemput laundry untuk area berikut. Jika lokasi kamu belum
              tercantum, silakan hubungi kami.
            </p>

            <ul className="mt-8 grid gap-3 sm:grid-cols-2">
              {AREAS.map((area) => (
                <li
                  key={area}
                  className="flex items-start gap-2.5 rounded-xl border border-blue-100 bg-card p-3 shadow-2xs dark:border-blue-900/40"
                >
                  <MapPin
                    size={17}
                    strokeWidth={1.85}
                    className="mt-0.5 shrink-0 text-primary"
                  />
                  <span className="text-sm leading-snug">{area}</span>
                </li>
              ))}
            </ul>

            <p className="mt-6 inline-flex items-center gap-2 rounded-full bg-accent px-3.5 py-1.5 text-xs font-medium text-accent-foreground">
              <Truck size={15} strokeWidth={1.85} className="shrink-0 text-primary" />
              Gratis antar jemput untuk radius ±3 km dari toko.
            </p>
          </motion.div>

          {/* Kanan: peta */}
          <motion.div
            {...reveal}
            className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-blue-200/70 bg-muted shadow-lg shadow-blue-900/5 dark:border-blue-900/40"
          >
          <iframe
            title="Peta area layanan Rossy Laundry"
            src={MAP_EMBED_SRC}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            className="absolute inset-0 h-full w-full"
            style={{ border: 0 }}
            allowFullScreen
          />
          </motion.div>
        </div>
      </div>
    </section>
  );
}