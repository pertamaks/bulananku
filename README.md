# bulananku

Aplikasi web manajemen keuangan rumah tangga (single-user). Migrasi model keuangan Excel multi-sheet (`SRD/money money.xlsx`) menjadi dashboard web modern. Spesifikasi lengkap: [SRD/srd-bulananku.md](SRD/srd-bulananku.md).

## Tech Stack

| Layer | Teknologi |
|---|---|
| Framework | Next.js 16 (App Router, TypeScript) |
| Styling | Tailwind CSS v4, shadcn/ui |
| Database ORM | **Drizzle ORM** (`drizzle-orm/d1`) |
| Database Runtime | SQLite lokal (dev) / **Cloudflare D1** (produksi) |
| Deployment | Cloudflare Pages (`@cloudflare/next-on-pages`) |
| Auth | Cloudflare Zero Trust (network-level, tanpa kode di aplikasi) |

> **Catatan:** ORM telah dimigrasi dari **Prisma** ke **Drizzle ORM** agar kompatibel penuh dengan Cloudflare Edge Runtime tanpa adapter tambahan. Skema database lama (`prisma/schema.prisma`) sudah tidak digunakan.

---

## Fitur

### Pemasukan & Potongan
Dari mana uang masuk — dan apa yang langsung dipotong.

- Item `INCOME` (pemasukan) dan `DEDUCTION` (potongan).
- Potongan mendukung **dua mode**: `FIXED` (nominal tetap) dan `PERCENTAGE` (% dari suatu pemasukan).
- Potongan persentase dapat ditarget ke **satu sumber pemasukan spesifik** (`targetIncomeId`) atau ke total pemasukan kotor (default).

### Alokasi Dana (Basis Chain)
Sistem alokasi bertingkat sesuai prioritas:

```
Basis A = Σ Pemasukan
Basis B = A − Σ Potongan         ← "Pemasukan Bersih"
Basis C = B − Σ Tabungan         ← Persentase tabungan dihitung dari B
Sisa    = C − Σ Pengeluaran      ← Persentase pengeluaran dihitung dari C
```

- Grup `TABUNGAN`: alokasi dari Basis B.
- Grup `PENGELUARAN`: alokasi dari Basis C (setelah tabungan diamankan).
- Tipe `PERCENTAGE` atau `FIXED` per item.

### Snapshot Bulanan (Isolasi Historis)
Saat periode baru dibuat, seluruh hasil perhitungan (nominal IDR, persen yang berlaku) disimpan statis ke database. Mengubah setting bulan berikutnya **tidak akan** mengubah catatan historis.

### Kasbon Tabungan
Fitur standalone untuk melacak pinjaman internal dari pos tabungan sendiri.

- `sourceName`: nama wadah tabungan (dropdown dari pos alokasi tabungan aktif, atau tambah baru secara manual).
- `itemName`: nama barang/keperluan (contoh: iPhone, Skuter).
- `totalAmount`, `termMonths`, `monthlyInstallment`: detail cicilan.
- Status `LUNAS` dihitung otomatis: `remaining ≤ 0` atau `paidMonths ≥ termMonths`.
- Cicilan auto-kalkulasi 2 arah: isi tenor → cicilan terhitung, atau isi cicilan → tenor terhitung.
- Monitoring: kartu kasbon multi-bulan menampilkan `Dibayar/Total` + progress bar + `cicilan/bln`; kartu 1 bulan tidak menampilkan progress.

### To-Do Awal Bulan
Checklist toggle per periode (SRD 3.5). Tugas dari **Template To-Do** aktif otomatis disalin ke setiap periode baru; menonaktifkan template tidak memengaruhi periode lama.

---

## Setup Lokal

```bash
npm install
npm run dev      # http://localhost:3000
```

> Tidak ada migrasi database lokal yang diperlukan. Next.js dev server berjalan terhadap Cloudflare D1 remote (via binding di `.env` / `wrangler.jsonc`).

`.env` minimal:
```env
# D1 binding hanya tersedia di Cloudflare runtime.
# Untuk dev lokal pakai: npx wrangler dev (dengan binding di wrangler.jsonc)
```

### Cek Database (Drizzle Studio)

```bash
npm run db:studio   # Drizzle Studio → buka http://localhost:4983
```

Drizzle Studio adalah GUI untuk browse + edit semua tabel langsung di browser. Terhubung ke database sesuai konfigurasi di `drizzle.config.ts`.

---

## Database Schema (Drizzle ORM)

Skema berada di [`src/db/schema.ts`](src/db/schema.ts). Tabel-tabel:

| Tabel | Keterangan |
|---|---|
| `MonthlyPeriod` | Header periode bulanan (`YYYY-MM`) |
| `IncomeItem` | Item pemasukan & potongan per periode |
| `BudgetAllocation` | Alokasi tabungan/pengeluaran per periode |
| `InternalLoan` | Kasbon tabungan (standalone, tidak terikat periode) |
| `MonthlyTodo` | Checklist to-do per periode |
| `TodoTemplate` | Master template tugas awal bulan |

### Kolom Penting

**`IncomeItem`**
- `type`: `"INCOME"` | `"DEDUCTION"`
- `deductionType`: `"PERCENTAGE"` | `"FIXED"` (hanya relevan jika `type = "DEDUCTION"`)
- `percentageValue`: nilai persentase jika `deductionType = "PERCENTAGE"`
- `targetIncomeId`: ID IncomeItem sumber (opsional); jika diisi, potongan % dihitung dari income tersebut saja

**`InternalLoan`**
- `sourceName`: label bebas wadah tabungan (contoh: `"Tabungan Rumah"`)
- `termMonths`: tenor (≥ 1); tidak boleh 0
- `monthlyInstallment`: cicilan per bulan; dihitung otomatis jika tidak diisi

---

## Logika Bisnis (`src/lib/calculation.ts`)

| Fungsi | Keterangan |
|---|---|
| `computeMonthlySnapshot()` | Menghitung Basis A/B/C, sisa, dan semua alokasi |
| `calculateLoanRemaining()` | `Remaining = Total - (PaidMonths × Installment)` |
| `deriveLoanStatus()` | Mengembalikan `"LUNAS"` atau `"BELUM_LUNAS"` |
| `formatIDR()` | Format Rupiah (`Rp 12.345.678`) |
| `formatThousands()` | Format angka dengan titik ribuan (`5000000 → "5.000.000"`) |
| `parseThousands()` | Strip non-digit dari string berformat ribuan |
| `formatMonthYear()` | `"2026-08"` → `"Agustus 2026"` |

---

## API

| Method | Route | Keterangan |
|---|---|---|
| `POST` | `/api/periods` | Inisialisasi bulan baru. Input: `monthYear`, `incomes[]`, `allocationSettings[]`. Baris di-batch insert via `db.batch()` untuk menghindari SQL variable limit pada D1. |
| `GET` | `/api/periods` | Daftar semua periode |
| `GET` | `/api/periods/[monthYear]` | Snapshot lengkap satu bulan |
| `DELETE` | `/api/periods/[monthYear]` | Hapus seluruh snapshot bulan (cascade delete) |
| `POST` | `/api/incomes` | Tambah item pemasukan/potongan ke periode aktif |
| `PATCH` | `/api/incomes/[id]` | Edit item; net income dihitung ulang |
| `DELETE` | `/api/incomes/[id]` | Hapus item |
| `POST` | `/api/allocations` | Tambah alokasi ke periode aktif |
| `PATCH` | `/api/allocations/[id]` | Edit alokasi |
| `DELETE` | `/api/allocations/[id]` | Hapus alokasi |
| `PATCH` | `/api/todos/[id]` | Toggle `isDone`, atau rename (`{ taskName }`) |
| `DELETE` | `/api/todos/[id]` | Hapus tugas |
| `GET` | `/api/loans` | Daftar semua kasbon |
| `POST` | `/api/loans` | Tambah kasbon; tenor & cicilan saling auto-hitung |
| `PATCH` | `/api/loans/[id]` | Bayar 1x cicilan (`{ action: "pay" }`) atau edit detail |
| `DELETE` | `/api/loans/[id]` | Hapus kasbon |
| `GET` | `/api/todo-template` | Daftar template to-do |
| `POST` | `/api/todo-template` | Tambah template |
| `PATCH` | `/api/todo-template/[id]` | Rename / aktif-nonaktifkan |
| `DELETE` | `/api/todo-template/[id]` | Hapus template |

> Semua endpoint edit/hapus hanya memengaruhi periode yang bersangkutan (prinsip snapshot).

---

## Deployment (Cloudflare Pages + D1)

### Arsitektur Produksi

```
GitHub push → Cloudflare Pages CI
  → npm run build         (Next.js build)
  → npx @cloudflare/next-on-pages  (konversi ke Cloudflare Workers format)
  → deploy ke Edge Runtime
  → semua API route memakai Drizzle ORM + D1 binding
```

### File Konfigurasi

**`wrangler.jsonc`** — D1 binding dan Pages output:
```jsonc
{
  "name": "bulananku",
  "compatibility_date": "2026-08-20",
  "compatibility_flags": ["nodejs_compat"],
  "pages_build_output_dir": ".vercel/output/static",
  "d1_databases": [
    {
      "binding": "DB",
      "database_name": "bulananku-db",
      "database_id": "c603bbc0-fa96-41ad-aeec-345f30c22f57"
    }
  ]
}
```

**`drizzle.config.ts`** — konfigurasi Drizzle Kit untuk generate migrasi:
```ts
export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle/migrations",
  dialect: "sqlite",
});
```

**`.npmrc`** — untuk CI Cloudflare:
```
legacy-peer-deps=true
```

### Cara Kerja Drizzle + D1 (`src/db/index.ts`)

```ts
export function getDb() {
  const { env } = getRequestContext();  // @cloudflare/next-on-pages
  return drizzle(env.DB, { schema });
}
```

- `getRequestContext()` menyediakan D1 binding per-request di Edge Runtime.
- Type `D1Database` tidak perlu ambient global; `Parameters<typeof drizzle>[0]` digunakan agar build TypeScript lulus tanpa `@cloudflare/workers-types`.
- Semua API route harus punya `export const runtime = "edge"`.

### Catatan D1 SQL Variable Limit

D1 membatasi jumlah `?` parameter dalam satu statement. Untuk batch insert banyak baris (contoh: inisialisasi periode dengan banyak item), gunakan `db.batch([stmt1, stmt2, ...])` alih-alih `.values([row1, row2, ...])`:

```ts
// ✅ Aman: 1 statement per baris, di-batch atomik
await db.batch(rows.map((r) => db.insert(table).values(r)));

// ❌ Bahaya: 1 statement dengan N×K parameter (melewati limit D1)
await db.insert(table).values(rows);
```

### Migrasi Data ke D1

```bash
# Generate migrasi Drizzle
npm run db:generate

# Jalankan migrasi ke D1 remote
npx wrangler d1 migrations apply bulananku-db --remote

# Import data historis (jika perlu)
npx wrangler d1 execute bulananku-db --remote --file=dump_data.sql
```

---

## Struktur Direktori

```text
├── SRD/                        # Dokumen spesifikasi + file Excel sumber
│   ├── srd-bulananku.md        # Software Requirement Document
│   └── money money.xlsx        # Sumber data historis
├── drizzle/
│   └── migrations/             # File SQL migrasi Drizzle
├── drizzle.config.ts           # Konfigurasi Drizzle Kit
├── wrangler.jsonc              # Konfigurasi Cloudflare Pages + D1 binding
├── dump_data.sql               # Data historis siap import ke D1
├── schema.sql                  # DDL schema (referensi)
├── .npmrc                      # legacy-peer-deps=true (dibutuhkan CI)
└── src/
    ├── app/
    │   ├── api/
    │   │   ├── periods/[monthYear]/route.ts
    │   │   ├── periods/route.ts
    │   │   ├── incomes/[id]/route.ts
    │   │   ├── allocations/[id]/route.ts
    │   │   ├── todos/[id]/route.ts
    │   │   ├── todo-template/[id]/route.ts
    │   │   ├── todo-template/route.ts
    │   │   └── loans/[id]/route.ts
    │   └── page.tsx
    ├── components/
    │   ├── Dashboard.tsx        # Komponen utama + state management
    │   ├── AppSidebar.tsx       # Navigasi sidebar + month selector
    │   ├── IncomeSection.tsx    # Tabel pemasukan & potongan
    │   ├── AllocationTable.tsx  # Tabel alokasi tabungan & pengeluaran
    │   ├── LoanTracker.tsx      # Kasbon tabungan card & modal
    │   ├── TodoChecklist.tsx    # Checklist to-do awal bulan
    │   └── NewPeriodDialog.tsx  # Modal tambah periode baru
    ├── db/
    │   ├── schema.ts            # Drizzle schema (semua tabel & relasi)
    │   ├── index.ts             # createDb() + getDb() helpers
    │   └── cloudflare-env.d.ts  # Ambient type CloudflareEnv
    └── lib/
        ├── calculation.ts       # Logika SRD 3.2–3.4, format helpers
        ├── recompute.ts         # Recompute snapshot setelah edit
        └── types.ts             # Shared TypeScript types
```
