# ROSSY Laundry

Sistem manajemen laundry: situs publik, pemesanan pelanggan, dan panel admin.

## Fitur

1. **Login & registrasi** — login wajib untuk membuat pesanan. Pelacakan pesanan tetap
   dapat dilakukan melalui nomor resi atau WhatsApp (NextAuth v5, credentials + JWT)
2. **Buat pesanan** — wajib login. Kiloan (per kg) atau satuan (per potong). Tarif per potong diambil
   dari database (`PriceItem`) dan **dihitung ulang di server**, pelanggan pilih jenis
   cucian Laundry / Dry Clean. **Nomor WhatsApp wajib diisi** — itu kunci pelacakan
3. **Cek pesanan** — `/orders` menampilkan **riwayat langsung** kalau sudah login (tanpa
   pencarian), dan **hanya satu kolom cari** (nomor resi atau nomor WhatsApp) kalau belum
   login. Nomor dinormalkan dulu supaya `0878 8056-8880` dan `6287880568880` cocok.
   Pesanan baru terikat akun pengguna, sedangkan pesanan lama tetap dapat dilacak melalui
   nomor resi atau WhatsApp
4. **Tracking 4 tahap** — Menunggu → Diproses → Siap Diambil → Selesai, plus riwayat
   status, polling tiap 5 detik
5. **Pembatalan** — pesanan hanya dapat dibatalkan saat status masih **Menunggu**.
   Setelah masuk tahap **Diproses**, pembatalan tidak dapat dilakukan. Status
   `DIBATALKAN` berdiri di luar tahapan dan tidak bisa diubah lagi
6. **Pesanan manual (owner)** — pelanggan yang antar ke toko diinput owner lewat tombol
   *Pesanan manual*: isi nomor WhatsApp pelanggan, sisanya seperti form biasa
7. **Informasi pelanggan (owner)** — di halaman `/orders/{id}`, owner melihat nama,
   nomor WhatsApp, email, dan alamat akun. Penampil tamu tidak melihat ini
8. **Kelola harga (admin & owner)** — edit tarif laundry & dry clean inline, sembunyikan item tanpa
   menghapus, tambah dan hapus item, satu tombol simpan untuk semua perubahan
9. **Profil** — foto profil (di-resize 160×160 di browser), nama, alamat, nomor WhatsApp,
   dan ganti password dengan konfirmasi password sekarang
10. **Laporan keuangan (owner)** — grafik pendapatan per bulan, laba/rugi, dan diagram
   pengeluaran per kategori
11. **Pembayaran** — token Midtrans dibuat dari nilai pesanan di database, webhook diverifikasi dan dicatat secara idempoten; refund tercatat dan mengurangi pendapatan bersih
12. **Notifikasi WhatsApp** — pesan otomatis dikirim melalui bot Baileys saat status pesanan menjadi **Siap Diambil**; kegagalan tercatat dan owner dapat mencoba kirim ulang

Cakupan layanan (ditampilkan di dashboard admin): `SERVICE_AREA` di `src/lib/data.ts`.

## Hak Akses

| Role | Hak akses |
|---|---|
| `CUSTOMER` | Login, membuat pesanan, melihat riwayat sendiri, dan mengubah profil |
| `ADMIN` | Melihat dashboard dan mengatur harga |
| `OWNER` | Semua fitur admin, ditambah mengatur harga, laporan keuangan, dan pengeluaran |

- Admin tidak dapat membuka laporan keuangan atau pengeluaran.
- Owner memiliki akses penuh terhadap harga, laporan keuangan, pengeluaran, dan
  fitur operasional lainnya.

## Stack

- Next.js 15 (App Router) + TypeScript (`strict`)
- Tailwind CSS **v4** (`@tailwindcss/postcss`, token di `@theme inline`)
- shadcn/ui primitives (registry `new-york-v4`) di `src/components/ui/`
- Prisma + **PostgreSQL** (Neon) — SQLite tidak didukung Vercel
- NextAuth v5 (credentials, strategi JWT)
- Recharts, Framer Motion, Lucide, Sonner, Zod
- Font Outfit lewat `next/font`

## Setup

Salin `.env.example` menjadi `.env`, lalu isi koneksi database dan secret. Buat
`NEXTAUTH_SECRET` acak dengan Node.js.

```powershell
Copy-Item .env.example .env
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

Kalau pakai Vercel + Neon: `vercel env pull` menarik semuanya otomatis.

```bash
# 1. Dependensi (postinstall menjalankan prisma generate)
npm install

# 2. Buat tabel
npm run db:push

# 3. Isi SEED_OWNER_EMAIL, SEED_OWNER_NAME, dan SEED_OWNER_PASSWORD di .env
#    sebelum menjalankan seed; password minimal 12 karakter.
npm run db:seed

# 4. Jalankan
npm run dev
```

`npm run db:push` menerapkan perubahan schema Prisma ke database aktif. Untuk
deployment terkelola, tinjau dan terapkan berkas migration di
`prisma/migrations/` melalui alur migration yang digunakan lingkungan tersebut.
Migration keuangan mengubah total dan pengeluaran lama menjadi Rupiah bulat
(pembulatan ke Rupiah terdekat); cadangkan database sebelum menerapkannya.
Seed hanya membuat atau memperbarui akun Owner dari environment, tidak lagi
membuat akun demo. Rotasi password dan nonaktifkan akun demo lama yang pernah
dibuat oleh versi seed sebelumnya; seed tidak mengubah password akun yang sudah ada.

Tes unit alur bisnis:

```bash
npm test
```

Buka http://localhost:3000

### Bot WhatsApp

Bot berjalan sebagai proses Node.js terpisah dari Next.js. Atur token yang sama di
terminal bot dan terminal aplikasi, lalu jalankan keduanya:

```powershell
# Terminal 1: proses bot (tetap hidup selama notifikasi dibutuhkan)
$env:WA_BOT_TOKEN = "token-rahasia-pilihan-anda"
npm run bot:wa

# Terminal 2: aplikasi Next.js
$env:WA_BOT_TOKEN = "token-rahasia-pilihan-anda"
npm run dev
```

Pindai QR pertama kali lewat **WhatsApp > Perangkat tertaut > Tautkan perangkat**.
Sesi tersimpan di `.baileys-auth/` dan jangan dibagikan atau dimasukkan ke Git.
Secara default aplikasi menghubungi bot di `http://127.0.0.1:3001`; ubah
`WA_BOT_URL` jika bot berada di host lain yang dapat dijangkau aplikasi. Bot
mengikat endpoint hanya ke localhost, jadi untuk host terpisah perlu jaringan
privat/proxy yang aman dan pengaturan bind yang sesuai.

Bot Baileys tidak berjalan sebagai proses persisten di Vercel. Untuk deploy,
jalankan bot pada VPS/host Node.js yang selalu aktif dan simpan `.baileys-auth/`
di disk persisten. Letakkan reverse proxy HTTPS di host bot (misalnya Caddy)
yang meneruskan hanya endpoint `/send` ke `127.0.0.1:3001`, lalu isi
`WA_BOT_URL` dan `WA_BOT_TOKEN` di pengaturan environment Vercel. Jangan
membuka endpoint bot melalui HTTP publik. Vercel tetap memanggil bot dari route
status pesanan; hanya proses Baileys yang berada di luar Vercel.

Saat status diubah menjadi **Siap Diambil**, pelanggan menerima pesan pada nomor WhatsApp
pesanannya beserta ringkasan struk teks. Jika bot tidak aktif atau pengiriman gagal,
status pesanan tetap **Siap Diambil**; kegagalan dicatat dan owner dapat mengirim ulang dari
dashboard. Pengiriman retry bersifat best-effort: kegagalan proses tepat saat provider
telah menerima pesan dapat menyebabkan duplikat pada retry. Gunakan notifikasi hanya
untuk pelanggan yang setuju dihubungi melalui WhatsApp.

Webhook pembayaran mencatat setiap status transaksi; refund penuh dan sebagian
mengubah status pembayaran dan mengurangi pendapatan bersih di laporan. Pengembalian
dana tetap dilakukan di dashboard Midtrans; aplikasi hanya merekonsiliasi notifikasi
refund dari provider.

Pencarian nama nomor melalui Truecaller hanya berjalan dari form pesanan manual setelah
staf mengonfirmasi persetujuan pelanggan. Nomor dikirim ke pihak ketiga dan persetujuan
dicatat. Staf dapat menghapus catatan nama dan persetujuannya dari form; riwayat pesanan
tetap dipertahankan sebagai catatan transaksi.

## Struktur

```
src/
├── app/
│   ├── page.tsx              # Landing: Hero, Layanan, Fitur, Harga, CTA, Footer
│   ├── layout.tsx            # Font, tema, navbar, toaster
│   ├── (auth)/login/         # Masuk
│   ├── (auth)/register/      # Daftar
│   ├── orders/new/           # Buat pesanan
│   ├── orders/               # Riwayat
│   ├── orders/[id]/          # Tracking
│   ├── admin/                # Dashboard
│   ├── admin/reports/        # Laporan pendapatan
│   ├── admin/expenses/       # Pengeluaran & laba rugi
│   └── api/                  # Route handler (orders, expenses, reports, auth)
├── components/               # Komponen situs + 21 primitif shadcn (ui/)
├── lib/                      # auth, prisma, data, types, utils, theme
└── ../prisma/                # schema.prisma, seed.ts
```

## Tema

- Palet: netral **zinc** + satu aksen **teal** (`#0f766e` light / `#2dd4bf` dark).
- Mode gelap/terang lewat toggle di navbar, disimpan di `localStorage` (`rossy-theme`),
  script anti-flash di `src/lib/theme.ts`.
- Kontras: aksen light 5.27:1, aksen dark 10.7:1 (lolos WCAG AA).

## Catatan pengembangan

- **Tahapan status ada 4**: `MENUNGGU`, `DIPROSES`, `SIAP_DIAMBIL`, `SELESAI`, plus
  `DIBATALKAN` sebagai status terminal di luar tahapan (`ORDER_STATUSES` dan
  `STATUS_CANCELLED` di `src/lib/data.ts`).
- **Pencarian nama pemilik nomor (OSINT)** hanya jalan di jalur pesanan datang langsung,
  dan hanya untuk sesi owner. Urutan sumbernya `akun` -> `catatan` -> `osint`:
  1. `User` yang nomornya cocok,
  2. tabel `Contact` (nama yang pernah owner input),
  3. Truecaller lewat `src/lib/osint.ts` (`search5-noneu.truecaller.com/v2/search`).

  Hasil OSINT langsung disimpan ke `Contact`, jadi hitungan berikutnya instan dan kuota
  pencarian tidak terbuang. Tanpa `TRUECALLER_TOKEN`, langkah ketiga diam-diam dibuang dan
  form hanya menampilkan `detail` kenapa tidak ketemu.

  **Kenapa token bukan dari script sendiri:** alur OTP onboarding Truecaller
  (`/v2/sendOnboardingOtp`) sudah mati sejak ~2025 karena di-gate Play Integrity /
  SafetyNet, jadi device-spoof JSON tidak cukup. Semua library rilis 2023
  (`truecallerjs`, `truecallerpy`) gagal dengan `20003 Verification failed`. Riset status
  per April 2026: `AnshumanAtrey/clank/research/03-truecaller-methods.md`. Satu-satunya
  sumber `installationId` yang masih valid adalah onboarding Truecaller asli di HP Android,
  lalu baca SharedPreferences app-nya (butuh root atau ADB `run-as`).
  Endpoints pencarinya sendiri (`/v2/search`, `/v2/bulk` 30 nomor) masih respons normal
  selama token-nya sah.
- **Nomor WhatsApp adalah kunci pelacakan.** `Order.whatsapp` disimpan ternormalisasi
  (`0878 8056-8880` dan `6287880568880` disamakan lewat `normalizePhone`). Kolom punya
  default `""` hanya agar bisa ditambahkan ke tabel berisi data; pencarian menolak nilai
  kosong.
- **Pembuatan pesanan wajib login**: pengguna harus memiliki sesi aktif untuk membuat
  pesanan. Pelacakan tetap tersedia melalui nomor resi atau WhatsApp.
- **Pesanan manual**: hanya tersedia untuk owner.
- **Pencarian terbuka** `GET /api/orders/lookup?q=`: cocok persis setelah dinormalkan,
  maksimal 20 hasil. Data pelanggan (`user`) hanya dikirim saat peminta owner.
- **Pengeluaran (owner)** tersedia pada panel owner. `Expense` dan
  `GET/POST /api/expenses` digunakan untuk mencatat pengeluaran dan menampilkan
  diagram pada laporan keuangan.
- **Pembatalan pesanan**: hanya boleh dilakukan saat status `MENUNGGU`. Setelah status
  menjadi `DIPROSES`, pesanan tidak dapat dibatalkan.
- Ongkos antar jemput: **Rp 0 (gratis)**, diatur lewat `DELIVERY_FEE` di `src/lib/data.ts`.
- **Tarif per potong** ada di tabel `PriceItem` (60 baris), diketik ulang dari struk cetak
  Rossy. Sumber: `prisma/prices.ts`, masuk lewat `npm run db:seed`, dibaca lewat
  `GET /api/prices`. Empat sel tarif memang kosong di struk (Karpet Tebal/Tipis, Kasur
  Lantai Kecil/Besar) sehingga disimpan `null` dan tampil "Hubungi kami" — tidak bisa
  dipesan online.
- **Harga dihitung di server.** `POST /api/orders` mengambil tarif dari tabel `PriceItem`
  berdasarkan nama item dan `washType`, lalu menghitung ulang `subtotal` dan `deliveryFee`.
  Angka `price`/`deliveryFee` dari klien diabaikan — pelanggan dengan halaman basi tetap
  dibebankan harga terbaru, dan harga bisa tidak dikirim sama sekali dari sisi klien.
  Item yang dinonaktifkan atau tarifnya kosong akan ditolak dengan pesan jelas.
- **Tarif kiloan per kg tidak ada di struk.** Nilai `LAUNDRY_INFO.kiloanRate` di
  `src/lib/data.ts` masih angka lama (Rp 7.000/kg) — sesuaikan kalau beda.
- **Alamat penjemputan** ada di kolom `Order.pickupAddress`. Isi lewat tombol "Gunakan
  lokasi saya" (reverse geocode) atau ketik manual, lalu tetap bisa disunting. Geocoder
  default: Photon (`photon.komoot.io`, komoot, open source) — gratis tanpa API key,
  tanpa SLA, akan men-throttle pemakaian berat.
  - Hasil **search** cukup bagus untuk alamat Tangerang.
  - Hasil **reverse geocode** kasar (tingkat kelurahan, sering tanpa nomor rumah) —
    memang harus diedit manual.
  - Untuk hasil yang lebih lengkap: set `GOOGLE_MAPS_API_KEY` lalu ganti provider di
    `src/app/api/geocode/route.ts`. Google: 10.000 geocoding/bulan gratis (skema per-SKU
    sejak Maret 2025), tapi butuh akun billing + kartu.
- Belum ada alur OTP. Ganti password memakai konfirmasi password sekarang (jalur yang
  tidak butuh layanan eksternal). Email login tidak bisa diubah sendiri, lewat owner.
- Foto profil disimpan sebagai data URL di kolom `User.avatar`. Serverless Vercel tidak
  bisa menulis file ke disk; kalau nanti butuh foto besar, pindah ke Vercel Blob.
- Foto di `public/` dari Wikimedia Commons (lihat kredit di footer).
