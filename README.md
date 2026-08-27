# bulananku

Aplikasi web manajemen keuangan rumah tangga (single-user). Migrasi model keuangan Excel multi-sheet (`SRD/money money.xlsx`) menjadi dashboard web. Spesifikasi lengkap: [SRD/srd-bulananku.md](SRD/srd-bulananku.md).

## Tech Stack

- **Framework:** Next.js 16 (App Router, TypeScript)
- **Styling:** Tailwind CSS v4, shadcn/ui
- **Database:** SQLite (lokal) / Cloudflare D1 (produksi) via **Prisma ORM + `@prisma/adapter-d1`**
- **Deployment:** Cloudflare Pages (`@cloudflare/next-on-pages`)
- **Auth:** Cloudflare Zero Trust (network-level, tanpa kode di aplikasi)

## Fitur

- **Snapshot bulanan (isolasi data historis)** — saat periode dibuat, seluruh hasil perhitungan (persentase & nominal IDR) disimpan statis. Mengubah setting bulan depan TIDAK mengubah catatan historis.
- **Pemasukan bersih** = Σ(Pemasukan) − Σ(Potongan) (SRD 3.2)
- **Alokasi dana** per grup Tabungan/Pengeluaran, tipe `PERCENTAGE` (`net × p/100`) atau `FIXED` (SRD 3.3)
- **Kasbon Tabungan** — fitur standalone (tidak terikat periode bulanan) dengan data cicilannya sendiri: total, tenor, bulan terbayar, cicilan/bulan. Sisa = total − (bulan terbayar × cicilan), status otomatis `LUNAS` saat `paidMonths == termMonths` atau sisa = 0 (SRD 3.4). Sumber tabungan berupa label bebas (mis. "Tabungan Rumah")
- **To-Do Awal Bulan** — checklist toggle per bulan (SRD 3.5)
- **Template To-Do** — daftar master tugas awal bulan. Tugas yang aktif otomatis disalin ke setiap periode baru; menonaktifkan/menghapus template tidak memengaruhi periode yang sudah ada.

## Setup Lokal

```bash
npm install
npx prisma migrate dev      # buat prisma/dev.db (butuh .env dengan DATABASE_URL)
npm run import-excel        # migrasi riwayat Excel (Aug 2021 – Sep 2026) ke database
npm run dev                 # http://localhost:3000
```

`.env` minimal:
```env
DATABASE_URL="file:./dev.db"
```

## Cek Database

```bash
npm run db:studio           # Prisma Studio → buka http://localhost:5555
```

Prisma Studio adalah GUI untuk browse + edit semua tabel (MonthlyPeriod, IncomeItem, BudgetAllocation, InternalLoan, MonthlyTodo, TodoTemplate) langsung di browser. File databasenya satu file SQLite: `prisma/dev.db`.

## API

| Method | Route                      | Keterangan                                    |
| ------ | -------------------------- | --------------------------------------------- |
| POST   | `/api/periods`             | Inisialisasi bulan baru (SRD 5.1, transaksional). Tanpa `todos` di body, todo dibuat otomatis dari template aktif |
| GET    | `/api/periods`             | Daftar semua periode                          |
| GET    | `/api/periods/[monthYear]` | Snapshot lengkap satu bulan (SRD 5.2)         |
| DELETE | `/api/periods/[monthYear]` | Hapus seluruh snapshot bulan (termasuk kasbon di dalamnya) |
| PATCH  | `/api/incomes/[id]`        | Edit item pemasukan/potongan; net income dihitung ulang |
| DELETE | `/api/incomes/[id]`        | Hapus item pemasukan/potongan                 |
| PATCH  | `/api/allocations/[id]`    | Edit alokasi (persen dihitung ulang per SRD 3.3) |
| DELETE | `/api/allocations/[id]`    | Hapus alokasi (ditolak jika masih punya kasbon) |
| PATCH  | `/api/todos/[id]`          | Toggle `isDone` (SRD 5.3), set `{ isDone }`, atau rename `{ taskName }` |
| DELETE | `/api/todos/[id]`          | Hapus tugas                                   |
| GET    | `/api/loans`               | Daftar semua kasbon (standalone)              |
| POST   | `/api/loans`               | Tambah kasbon standalone (`sourceName`, item, total, tenor, cicilan) |
| PATCH  | `/api/loans/[id]`          | Bayar 1x (`{ action: "pay" }`) atau edit detail — status otomatis LUNAS |
| DELETE | `/api/loans/[id]`          | Hapus kasbon                                  |
| GET    | `/api/todo-template`       | Daftar template to-do awal bulan              |
| POST   | `/api/todo-template`       | Tambah template tugas                         |
| PATCH  | `/api/todo-template/[id]`  | Rename / aktif-nonaktifkan template           |
| DELETE | `/api/todo-template/[id]`  | Hapus template (periode lama tidak terpengaruh) |

Semua endpoint edit/hapus hanya mengubah **periode yang bersangkutan** (prinsip snapshot — data historis tidak ikut berubah).

## Import Excel

`npm run import-excel` membaca sheet berikut dari `SRD/money money.xlsx`:

| Sheet                | Menjadi                                   |
| -------------------- | ----------------------------------------- |
| Pemasukan Bulanan    | `IncomeItem` (INCOME/DEDUCTION)           |
| Tabungan             | `BudgetAllocation` grup TABUNGAN          |
| Rencana Pengeluaran  | `BudgetAllocation` grup PENGELUARAN       |
| To Do Awal Bulan     | `MonthlyTodo`                             |
| Kasbon tabungan      | `InternalLoan` (standalone, `sourceName` dari kolom "Tabungan") |

Nilai persentase dihitung ulang dari nominal snapshot (`amount / net × 100`) agar angka IDR historis persis sama dengan Excel. Script bersifat idempotent (menghapus data lama sebelum import).

## Deployment (Cloudflare Pages + D1)

### Arsitektur Produksi

```
GitHub push → Cloudflare Pages CI
  → npx @cloudflare/next-on-pages   (build Next.js → Cloudflare Workers format)
  → deploy ke Edge Runtime
  → semua API route pakai D1 sebagai database (via Prisma adapter)
```

### File Konfigurasi

**`wrangler.jsonc`** — mendefinisikan D1 binding yang dipakai saat build & deploy:
```jsonc
{
  "name": "bulananku",
  "compatibility_date": "2026-08-20",
  "compatibility_flags": ["nodejs_compat"],
  "pages_build_output_dir": ".vercel/output/static",
  "d1_databases": [
    {
      "binding": "DB",                            // nama env binding di runtime
      "database_name": "bulananku-db",
      "database_id": "c603bbc0-fa96-41ad-aeec-345f30c22f57"
    }
  ]
}
```

**`.npmrc`** — diperlukan karena ada peer dependency conflict saat CI Cloudflare install:
```
legacy-peer-deps=true
```

### Cara Kerja Prisma di Edge Runtime (`src/lib/prisma.ts`)

Di Cloudflare Edge Runtime, D1 binding tersedia via:
```
globalThis[Symbol.for("__cloudflare-request-context__")].env.DB
```

`prisma.ts` menggunakan pola **Proxy + WeakMap cache**:
1. D1 binding dibaca per-request dari `globalThis` symbol
2. `PrismaClient` dengan D1 adapter hanya dibuat **1x per D1 object** (cache pakai WeakMap)
3. Fallback ke SQLite `PrismaClient` biasa jika tidak ada D1 (lokal dev)

> **Penting:** Semua API route harus punya `export const runtime = "edge"` agar D1 binding dapat diakses.

### Migrasi Data ke D1

Data historis (Aug 2021 – Sep 2026, ~4237 baris) dimigrasi dari SQLite lokal ke D1:
```bash
# Generate dump dari SQLite lokal
sqlite3 prisma/dev.db .dump > dump_raw.sql

# Bersihkan statement SQLite-specific (BEGIN TRANSACTION, COMMIT, dll), lalu execute
npx wrangler d1 execute bulananku-db --remote --file=dump_data.sql
```

File `dump_data.sql` di repo adalah hasil export yang sudah dibersihkan dan siap di-execute ke D1.

### Perintah Build

```bash
# Build untuk Cloudflare Pages (dijalankan otomatis oleh CI)
npm run pages:build   # = npx @cloudflare/next-on-pages

# Deploy manual via Wrangler (opsional)
npx wrangler pages deploy .vercel/output/static --project-name=bulananku
```

### Auth (Cloudflare Zero Trust)

Aktifkan **Cloudflare Zero Trust Access** untuk domain `bulananku.pages.dev` agar hanya akun yang diizinkan yang bisa mengakses. Auth bekerja di level jaringan — tidak ada kode login di aplikasi.

## Struktur

```text
├── SRD/                       # dokumen spesifikasi + file Excel sumber
├── prisma/schema.prisma       # schema per SRD section 4
├── scripts/import-excel.mjs   # migrasi Excel -> database
├── schema.sql                 # DDL schema untuk inisialisasi D1
├── dump_data.sql              # data historis siap import ke D1 (~4237 baris)
├── wrangler.jsonc             # konfigurasi Cloudflare Pages + D1 binding
├── .npmrc                     # legacy-peer-deps=true (dibutuhkan CI Cloudflare)
└── src/
    ├── app/api/               # route handlers (periods, incomes, allocations,
    │                          # todos, todo-template, loans)
    ├── components/            # MonthSelector, IncomeSection, AllocationTable,
    │                          # LoanTracker, TodoChecklist, NewPeriodDialog,
    │                          # Dashboard, AppSidebar
    └── lib/                   # prisma.ts (D1 adapter + WeakMap cache),
                               # calculation.ts (logika SRD 3.2-3.4)
```
