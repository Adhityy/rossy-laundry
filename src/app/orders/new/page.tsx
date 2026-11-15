"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { motion } from "framer-motion";
import { Package, FileText, Bike, Truck, Minus, Plus, Send, Search, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { DELIVERY_FEE, MIN_ORDER_KG, LAUNDRY_INFO } from "@/lib/data";
import { formatCurrency, normalizePhone } from "@/lib/utils";
import type { PriceItem } from "@/lib/types";

type Service = "kiloan" | "satuan";
type Delivery = "PICKUP" | "DELIVERY";
type WashType = "LAUNDRY" | "DRY_CLEAN";

const CATEGORY_LABELS: Record<string, string> = {
  PAKAIAN: "Pakaian",
  RUMAH_TANGGA: "Rumah tangga",
};

const KILOAN_OPTIONS = [
  { value: "CUCI_SETRIKA", label: "Cuci Setrika", desc: "Cuci, kering, setrika", rate: 7000 },
  { value: "SETRIKA", label: "Setrika Saja", desc: "Baju bersih tinggal disetrika", rate: 5000 },
  { value: "CUCI_LIPAT", label: "Cuci Lipat", desc: "Tanpa setrika, langsung dilipat", rate: 5000 },
  { value: "EXPRESS_1", label: "Express 1 Hari", desc: "Selesai dalam 1 hari", rate: 12000 },
  { value: "EXPRESS_2", label: "Express 2 Hari", desc: "Selesai dalam 2 hari", rate: 10000 },
] as const;

type KiloanValue = (typeof KILOAN_OPTIONS)[number]["value"];

const optionCard =
  "flex cursor-pointer items-start gap-3 rounded-lg border p-4 transition-colors " +
  "has-[:checked]:border-primary has-[:checked]:bg-primary/5 has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50";

function priceOf(item: PriceItem, wash: WashType): number | null {
  return wash === "LAUNDRY" ? item.laundryPrice : item.dryCleanPrice;
}

export default function NewOrderPage() {
  const router = useRouter();
  const { status } = useSession();
  const [manual, setManual] = useState(false);

  const [service, setService] = useState<Service>("kiloan");
  const [kiloanType, setKiloanType] = useState<KiloanValue>("CUCI_SETRIKA");
  const [washType, setWashType] = useState<WashType>("LAUNDRY");
  const [delivery, setDelivery] = useState<Delivery>("PICKUP");
  const [pickupAddress, setPickupAddress] = useState("");
  const [weight, setWeight] = useState(MIN_ORDER_KG);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [query, setQuery] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [nameHint, setNameHint] = useState<string | null>(null);
  const [externalLookupConsent, setExternalLookupConsent] = useState(false);
  const [canDeleteLookupRecord, setCanDeleteLookupRecord] = useState(false);
  const [notes, setNotes] = useState("");
  const [prices, setPrices] = useState<PriceItem[]>([]);
  const [pricesLoading, setPricesLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setManual(new URLSearchParams(window.location.search).get("manual") === "1");
  }, []);

  useEffect(() => {
    if (manual || status !== "authenticated") return;
    let alive = true;
    fetch("/api/profile")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { phone?: string | null; name?: string | null } | null) => {
        if (alive) {
          if (d?.phone) setWhatsapp((prev) => prev || d.phone || "");
          if (d?.name) setCustomerName((prev) => prev || d.name || "");
        }
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [status, manual]);

  useEffect(() => {
    if (!manual || whatsapp.replace(/\D/g, "").length < 10) {
      setNameHint(null);
      return;
    }
    let alive = true;
    const t = window.setTimeout(() => {
      fetch(`/api/customers/lookup?phone=${encodeURIComponent(whatsapp)}&externalConsent=${externalLookupConsent ? "1" : "0"}`)
        .then((r) => (r.ok ? r.json() : { found: false }))
        .then((d: { found?: boolean; name?: string; source?: string; detail?: string | null }) => {
          if (!alive) return;
          setCanDeleteLookupRecord(d.source === "catatan" || d.source === "osint");
          if (d.found && d.name) {
            const asal = d.source === "catatan" ? ", dari catatan sebelumnya" : d.source === "osint" ? ", lewat OSINT" : "";
            setNameHint(`Ditemukan: ${d.name}${asal}`);
            setCustomerName((prev) => prev || d.name || "");
          } else {
            setNameHint(
              d.detail === "pencarian eksternal belum disetujui"
                ? "Belum ditemukan di data lokal. Pencarian eksternal hanya dilakukan setelah persetujuan."
                : d.detail
                  ? `Belum ketemu (${d.detail}). Isi nama pelanggan di bawah.`
                  : "Belum ketemu di data lokal maupun pencarian eksternal. Isi nama pelanggan di bawah."
            );
          }
        })
        .catch(() => { if (alive) setNameHint(null); });
    }, 450);
    return () => { alive = false; window.clearTimeout(t); };
  }, [externalLookupConsent, manual, whatsapp]);

  async function forgetLookupRecord() {
    const response = await fetch(`/api/customers/lookup?phone=${encodeURIComponent(whatsapp)}`, {
      method: "DELETE",
    });
    if (!response.ok) {
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      throw new Error(data?.error || "Catatan pelanggan gagal dihapus.");
    }
    setCanDeleteLookupRecord(false);
    setNameHint(null);
    setCustomerName("");
    setExternalLookupConsent(false);
  }

  useEffect(() => {
    let alive = true;
    fetch("/api/prices")
      .then((r) => r.json())
      .then((d: unknown) => {
        if (!alive) return;
        setPrices(Array.isArray(d) ? (d as PriceItem[]) : []);
        setPricesLoading(false);
      })
      .catch(() => { if (alive) setPricesLoading(false); });
    return () => { alive = false; };
  }, []);

  const kiloanOption = KILOAN_OPTIONS.find((o) => o.value === kiloanType)!;
  const kiloanRate = kiloanOption.rate;

  const selected = useMemo(() => prices.filter((p) => (qty[p.id] ?? 0) > 0), [prices, qty]);

  const subtotal =
    service === "kiloan"
      ? kiloanRate * weight
      : selected.reduce((sum, p) => {
          const unit = priceOf(p, washType);
          return unit === null ? sum : sum + unit * (qty[p.id] ?? 0);
        }, 0);

  const deliveryFee = delivery === "DELIVERY" ? DELIVERY_FEE : 0;
  const total = subtotal + deliveryFee;
  const itemCount = selected.reduce((n, p) => n + (qty[p.id] ?? 0), 0);

  const visiblePrices = useMemo(() => {
    const q = query.trim().toLowerCase();
    return prices.filter((p) => (q ? p.name.toLowerCase().includes(q) : true));
  }, [prices, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, PriceItem[]>();
    for (const p of visiblePrices) {
      const arr = map.get(p.category) ?? [];
      arr.push(p);
      map.set(p.category, arr);
    }
    return [...map.entries()];
  }, [visiblePrices]);

  function bump(id: string, delta: number) {
    setQty((prev) => {
      const next = Math.max(0, (prev[id] ?? 0) + delta);
      const copy = { ...prev };
      if (next === 0) delete copy[id];
      else copy[id] = next;
      return copy;
    });
  }

  async function handleSubmit() {
    setError(null);
    const wa = normalizePhone(whatsapp);
    
    if (!wa) { 
      setError("Nomor WhatsApp wajib diisi dengan benar, contoh 08xxxxxxxxxx."); 
      return; 
    }

    if ((status !== "authenticated" || manual) && customerName.trim().length < 3) {
      setError("Nama lengkap wajib diisi minimal 3 karakter.");
      return;
    }

    if (delivery === "DELIVERY" && pickupAddress.trim().length < 10) { 
      setError("Alamat penjemputan wajib diisi, minimal 10 karakter."); 
      return; 
    }
    
    if (service === "kiloan" && weight < MIN_ORDER_KG) { 
      setError(`Minimal order ${MIN_ORDER_KG} kg.`); 
      return; 
    }
    
    if (service === "satuan") {
      const items = selected.map((p) => ({ name: p.name, qty: qty[p.id] ?? 0, price: priceOf(p, washType) ?? 0 })).filter((i) => i.qty > 0);
      if (items.length === 0) { setError("Pilih minimal satu item."); return; }
    }

    setLoading(true);
    try {
      const items =
        service === "kiloan"
          ? [{ name: `Kiloan - ${kiloanOption.label}`, qty: weight, price: kiloanRate }]
          : selected.map((p) => ({ name: p.name, qty: qty[p.id] ?? 0, price: priceOf(p, washType) ?? 0 })).filter((i) => i.qty > 0);

      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service: service.toUpperCase(),
          washType,
          kiloanType: service === "kiloan" ? kiloanType : undefined,
          items,
          weight: service === "kiloan" ? weight : undefined,
          whatsapp: wa,
          deliveryType: delivery,
          pickupAddress: delivery === "DELIVERY" ? pickupAddress.trim() : undefined,
          deliveryFee,
          notes: notes || undefined,
          customerName: customerName.trim() || undefined,
        }),
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(body?.error || "Gagal membuat pesanan. Coba lagi.");
        return;
      }
      const created = (await res.json()) as { id?: string; orderNumber?: string };
      if (created.id) {
        router.push(`/orders/${created.id}?phone=${encodeURIComponent(wa)}`);
      } else {
        router.push("/orders");
      }
    } catch {
      setError("Tidak bisa terhubung ke server. Coba lagi.");
    } finally {
      setLoading(false);
    }
  }

  if (pricesLoading) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-12 sm:px-6">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-36 w-full rounded-xl" />
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      className="mx-auto max-w-3xl space-y-5 px-4 py-12 sm:px-6"
    >
      <header>
        <h1 className="text-3xl font-semibold tracking-tight">Buat pesanan</h1>
        <p className="mt-2 max-w-[56ch] text-sm leading-relaxed text-muted-foreground">
          Tarif diambil langsung dari daftar resmi Rossy. Isi item yang dicuci, totalnya dihitung otomatis.
        </p>
      </header>

      {manual && (
        <Alert>
          <Info size={16} />
          <AlertTitle>Pesanan untuk pelanggan yang datang langsung</AlertTitle>
          <AlertDescription>
            Isi nomor WhatsApp dan nama pelanggan. Pesanan ini akan tersimpan atas nama pelanggan tersebut.
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader className="space-y-0 pb-3"><CardTitle className="text-base">Jenis layanan</CardTitle></CardHeader>
        <CardContent>
          <RadioGroup value={service} onValueChange={(v) => setService(v as Service)} className="grid gap-3 sm:grid-cols-2">
            <label className={optionCard} htmlFor="svc-kiloan">
              <RadioGroupItem id="svc-kiloan" value="kiloan" className="mt-0.5" />
              <span>
                <span className="flex items-center gap-2 font-medium"><Package size={16} strokeWidth={1.75} /> Kiloan</span>
                <span className="mt-1 block text-sm text-muted-foreground">Mulai {formatCurrency(5000)}/kg, min {MIN_ORDER_KG} kg</span>
              </span>
            </label>
            <label className={optionCard} htmlFor="svc-satuan">
              <RadioGroupItem id="svc-satuan" value="satuan" className="mt-0.5" />
              <span>
                <span className="flex items-center gap-2 font-medium"><FileText size={16} strokeWidth={1.75} /> Satuan</span>
                <span className="mt-1 block text-sm text-muted-foreground">Per potong, pilih dari daftar tarif</span>
              </span>
            </label>
          </RadioGroup>
        </CardContent>
      </Card>

      {service === "kiloan" ? (
        <>
          <Card>
            <CardHeader className="space-y-0 pb-3"><CardTitle className="text-base">Jenis cucian kiloan</CardTitle></CardHeader>
            <CardContent>
              <RadioGroup value={kiloanType} onValueChange={(v) => setKiloanType(v as KiloanValue)} className="grid gap-3 sm:grid-cols-2">
                {KILOAN_OPTIONS.map((o) => (
                  <label key={o.value} className={optionCard} htmlFor={`k-${o.value}`}>
                    <RadioGroupItem id={`k-${o.value}`} value={o.value} className="mt-0.5" />
                    <span className="flex-1">
                      <span className="flex items-center justify-between gap-2 font-medium">
                        <span>{o.label}</span>
                        <span className="tabular text-sm text-primary">{formatCurrency(o.rate)}/kg</span>
                      </span>
                      <span className="mt-1 block text-sm text-muted-foreground">{o.desc}</span>
                    </span>
                  </label>
                ))}
              </RadioGroup>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="space-y-0 pb-3"><CardTitle className="text-base">Berat cucian</CardTitle></CardHeader>
            <CardContent>
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-1.5">
                  <Button type="button" variant="outline" size="icon" aria-label="Kurangi berat" onClick={() => setWeight((w) => Math.max(MIN_ORDER_KG, w - 1))}><Minus size={15} strokeWidth={2} /></Button>
                  <input type="number" min={MIN_ORDER_KG} value={weight} aria-label="Berat dalam kilogram" onChange={(e) => setWeight(Math.max(MIN_ORDER_KG, Number(e.target.value) || MIN_ORDER_KG))} className="tabular h-9 w-20 rounded-md border border-input bg-transparent px-2 text-center text-sm font-medium focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50" />
                  <Button type="button" variant="outline" size="icon" aria-label="Tambah berat" onClick={() => setWeight((w) => w + 1)}><Plus size={15} strokeWidth={2} /></Button>
                  <span className="text-sm text-muted-foreground">kg</span>
                </div>
                <p className="text-sm text-muted-foreground">Minimum {MIN_ORDER_KG} kg</p>
              </div>
            </CardContent>
          </Card>
        </>
      ) : (
        <>
          <Card>
            <CardHeader className="space-y-0 pb-3"><CardTitle className="text-base">Jenis cucian</CardTitle></CardHeader>
            <CardContent>
              <RadioGroup value={washType} onValueChange={(v) => setWashType(v as WashType)} className="grid gap-3 sm:grid-cols-2">
                <label className={optionCard} htmlFor="wash-laundry"><RadioGroupItem id="wash-laundry" value="LAUNDRY" className="mt-0.5" /><span><span className="font-medium">Laundry</span><span className="mt-1 block text-sm text-muted-foreground">Cuci kering, setrika</span></span></label>
                <label className={optionCard} htmlFor="wash-dry"><RadioGroupItem id="wash-dry" value="DRY_CLEAN" className="mt-0.5" /><span><span className="font-medium">Dry clean</span><span className="mt-1 block text-sm text-muted-foreground">Tanpa air, untuk bahan sensitif</span></span></label>
              </RadioGroup>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="space-y-3 pb-3">
              <CardTitle className="text-base">Pilih item {itemCount > 0 && (<span className="tabular ml-2 text-sm font-normal text-muted-foreground">{itemCount} potong</span>)}</CardTitle>
              <div className="relative"><Search size={15} strokeWidth={1.75} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" /><Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari jenis cucian" aria-label="Cari jenis cucian" className="pl-9" /></div>
            </CardHeader>
            <CardContent className="space-y-6">
              {grouped.length === 0 && (<p className="text-sm text-muted-foreground">Tidak ada item yang cocok dengan pencarian.</p>)}
              {grouped.map(([category, items]) => (
                <div key={category} className="border-t border-border pt-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{CATEGORY_LABELS[category] ?? category}</h3>
                  <ul className="mt-3 grid gap-x-8 gap-y-1 sm:grid-cols-2">
                    {items.map((item) => {
                      const unit = priceOf(item, washType);
                      const count = qty[item.id] ?? 0;
                      const orderable = unit !== null;
                      return (
                        <li key={item.id} className={"flex items-center justify-between gap-3 rounded-md px-2 py-1.5 " + (count > 0 ? "bg-primary/5" : "")}>
                          <span className={"min-w-0 truncate text-sm " + (orderable ? "" : "text-muted-foreground/70")} title={item.note ?? undefined}>{item.name}</span>
                          {orderable ? (
                            count > 0 ? (
                              <span className="flex shrink-0 items-center gap-1">
                                <button type="button" aria-label={`Kurangi ${item.name}`} onClick={() => bump(item.id, -1)} className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"><Minus size={14} strokeWidth={2} /></button>
                                <span className="tabular w-6 text-center text-sm font-semibold">{count}</span>
                                <button type="button" aria-label={`Tambah ${item.name}`} onClick={() => bump(item.id, 1)} className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"><Plus size={14} strokeWidth={2} /></button>
                                <span className="tabular w-24 text-right text-sm font-medium">{formatCurrency(unit * count)}</span>
                              </span>
                            ) : (
                              <button type="button" onClick={() => bump(item.id, 1)} className="tabular flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">{formatCurrency(unit)}<Plus size={13} strokeWidth={2} /></button>
                            )
                          ) : (<span className="shrink-0 text-xs text-muted-foreground/70">Hubungi kami</span>)}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </CardContent>
          </Card>
        </>
      )}

      <Card>
        <CardHeader className="space-y-1 pb-3">
          <CardTitle className="text-base">Informasi Pemesan</CardTitle>
          <p className="text-sm text-muted-foreground">Data ini dipakai untuk melacak pesanan Anda.</p>
        </CardHeader>
        <CardContent className="space-y-4">
          {(status !== "authenticated" || manual) && (
            <div className="space-y-2">
              <Label htmlFor="o-name">Nama Lengkap</Label>
              <Input
                id="o-name"
                value={customerName}
                maxLength={80}
                placeholder="Masukkan nama Anda"
                onChange={(e) => setCustomerName(e.target.value)}
              />
              {nameHint && (
                <p role="status" className={["text-xs", nameHint.startsWith("Ditemukan") ? "text-primary" : "text-muted-foreground"].join(" ")}>
                  {nameHint}
                </p>
              )}
              {canDeleteLookupRecord && (
                <button
                  type="button"
                  className="text-xs text-destructive underline underline-offset-2"
                  onClick={() => {
                    forgetLookupRecord().then(
                      () => setNameHint("Catatan nama dan persetujuan pencarian eksternal telah dihapus."),
                      (error: unknown) => setNameHint(error instanceof Error ? error.message : "Catatan gagal dihapus.")
                    );
                  }}
                >
                  Hapus catatan nama dan persetujuan pencarian
                </button>
              )}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="o-wa">Nomor WhatsApp</Label>
            <Input
              id="o-wa"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="08xxxxxxxxxx"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              aria-describedby="o-wa-hint"
            />
            <p id="o-wa-hint" className="text-xs text-muted-foreground">
              {manual
                ? "Nomor pelanggan yang meneruskan cucian."
                : status === "authenticated"
                  ? "Terisi otomatis dari profil, boleh diganti."
                    : "Wajib diisi untuk menghubungi Anda terkait pesanan."}
            </p>
            {manual && (
              <label className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                <input
                  type="checkbox"
                  checked={externalLookupConsent}
                  onChange={(event) => setExternalLookupConsent(event.target.checked)}
                  className="mt-0.5 accent-primary"
                />
                <span>
                  Pelanggan menyetujui pencarian nama nomor ini melalui layanan pihak ketiga
                  (Truecaller). Nomor akan dikirim ke layanan tersebut; jika tidak dicentang,
                  pencarian hanya memakai data lokal.
                </span>
              </label>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="space-y-0 pb-3"><CardTitle className="text-base">Pengambilan</CardTitle></CardHeader>
        <CardContent>
          <RadioGroup value={delivery} onValueChange={(v) => setDelivery(v as Delivery)} className="grid gap-3 sm:grid-cols-2">
            <label className={optionCard} htmlFor="dlv-pickup"><RadioGroupItem id="dlv-pickup" value="PICKUP" className="mt-0.5" /><span><span className="flex items-center gap-2 font-medium"><Bike size={16} strokeWidth={1.75} /> Antar ke toko</span><span className="mt-1 block text-sm text-muted-foreground">Gratis</span></span></label>
            <label className={optionCard} htmlFor="dlv-delivery"><RadioGroupItem id="dlv-delivery" value="DELIVERY" className="mt-0.5" /><span><span className="flex items-center gap-2 font-medium"><Truck size={16} strokeWidth={1.75} /> Antar jemput</span><span className="mt-1 block text-sm text-muted-foreground">{DELIVERY_FEE > 0 ? `+${formatCurrency(DELIVERY_FEE)}` : "Gratis"}</span></span></label>
          </RadioGroup>
          
          {/* BAGIAN ALAMAT YANG SUDAH DISEDERHANAKAN */}
          {delivery === "DELIVERY" && (
            <div className="mt-4 space-y-3 border-t border-border pt-4">
              <div className="space-y-2">
                <Label htmlFor="o-addr">Alamat penjemputan</Label>
                <Textarea 
                  id="o-addr" 
                  rows={3} 
                  className="resize-none" 
                  value={pickupAddress} 
                  onChange={(e) => setPickupAddress(e.target.value)} 
                  placeholder="Tulis alamat lengkap (Nama jalan, nomor rumah, RT/RW, kelurahan)" 
                />
                <p className="text-xs text-muted-foreground">
                  Pastikan alamat jelas dan lengkap agar kurir tidak tersesat.
                </p>
              </div>
              <p className="text-sm text-muted-foreground">Kami akan menghubungi Anda lewat WhatsApp untuk mengatur jadwal jemput.</p>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="space-y-2">
        <Label htmlFor="notes">Catatan (opsional)</Label>
        <Textarea id="notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Misal: baju putih jangan disetrika terlalu panas" className="resize-none" />
      </div>

      <Card>
        <CardHeader className="space-y-0 pb-3"><CardTitle className="text-base">Ringkasan</CardTitle></CardHeader>
        <CardContent className="space-y-2.5">
          <div className="flex items-baseline justify-between gap-4 text-sm"><span className="text-muted-foreground">{service === "kiloan" ? `${kiloanOption.label} ${weight} kg × ${formatCurrency(kiloanRate)}` : `${itemCount} potong, ${washType === "LAUNDRY" ? "laundry" : "dry clean"}`}</span><span className="tabular">{formatCurrency(subtotal)}</span></div>
          <div className="flex items-baseline justify-between gap-4 text-sm"><span className="text-muted-foreground">Ongkos antar</span><span className="tabular">{deliveryFee > 0 ? formatCurrency(deliveryFee) : "Gratis"}</span></div>
          <div className="flex items-baseline justify-between gap-4 border-t border-border pt-3"><span className="font-medium">Total</span><span className="tabular text-lg font-semibold">{formatCurrency(total)}</span></div>
        </CardContent>
      </Card>

      {error && (<Alert variant="destructive"><AlertTitle>Pesanan belum terkirim</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>)}

      <Button size="lg" className="w-full" onClick={handleSubmit} disabled={loading}>
        {loading ? "Mengirim..." : (<><Send size={16} strokeWidth={2} /> Kirim Pesanan</>)}
      </Button>
    </motion.div>
  );
}