import { Info } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { prisma } from "@/lib/prisma";
import { LAUNDRY_INFO, DELIVERY_FEE, MIN_ORDER_KG } from "@/lib/data";
import { formatCurrency } from "@/lib/utils";
import { PriceTabs } from "@/components/PriceTabs";

export async function PriceTable() {
  const prices = await prisma.priceItem.findMany({
    where: { active: true },
    orderBy: [{ category: "asc" }, { sortOrder: "asc" }],
    select: {
      id: true,
      category: true,
      name: true,
      laundryPrice: true,
      dryCleanPrice: true,
      note: true,
    },
  });

  return (
    <section id="harga" className="mx-auto max-w-7xl scroll-mt-0 px-4 py-20 sm:px-6 lg:py-28">
      <div className="max-w-[62ch]">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          Harga Transparan
        </p>
        <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Daftar harga</h2>
        <p className="mt-4 text-base leading-relaxed text-muted-foreground">
          Tarif per potong, berlaku sama dengan struk cetak di outlet. Harga terbuka, tanpa
          biaya tersembunyi.
        </p>
      </div>

      <div className="mt-8 grid gap-5 lg:grid-cols-12">
        <div className="flex flex-col justify-between rounded-2xl bg-gradient-to-br from-blue-600 via-blue-600 to-sky-500 p-7 text-white shadow-xl shadow-blue-600/20 lg:col-span-5">
          <div>
            <span className="inline-flex rounded-full bg-white/15 px-3 py-1 text-xs font-medium backdrop-blur-sm">
              Paling Populer · Cuci Kiloan
            </span>
            <p className="tabular mt-5 text-4xl font-semibold tracking-tight sm:text-5xl">
              {formatCurrency(LAUNDRY_INFO.kiloanRate)}
              <span className="ml-2 text-lg font-normal text-blue-100">/ kg</span>
            </p>
            <p className="mt-4 max-w-[34ch] text-sm leading-relaxed text-blue-100">
              Minimum {MIN_ORDER_KG} kg per order. Diskon 10% untuk order di atas 10 kg.
            </p>
          </div>
          <div className="mt-6 border-t border-white/20 pt-4 text-xs text-blue-100">
            Sudah termasuk cuci bersih, setrika rapi, dan pewangi tahan lama.
          </div>
        </div>

        <div className="lg:col-span-7">
          <PriceTabs items={prices} />
        </div>
      </div>

      <Alert className="mt-8">
        <Info size={16} />
        <AlertTitle>Syarat pesanan</AlertTitle>
        <AlertDescription>
          Minimal order kiloan {MIN_ORDER_KG} kg. Diskon 10% untuk order di atas 10 kg.
          Ongkos antar {DELIVERY_FEE > 0 ? formatCurrency(DELIVERY_FEE) : "gratis"}. Jam
          operasional {LAUNDRY_INFO.hours}.
        </AlertDescription>
      </Alert>
    </section>
  );
}