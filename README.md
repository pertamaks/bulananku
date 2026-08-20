# bulananku

Aplikasi web manajemen keuangan rumah tangga (single-user). Migrasi model keuangan Excel multi-sheet (`SRD/money money.xlsx`) menjadi dashboard web. Spesifikasi lengkap: [SRD/srd-bulananku.md](SRD/srd-bulananku.md).

## Tech Stack

- **Framework:** Next.js (App Router, TypeScript)
- **Styling:** Tailwind CSS, shadcn/ui
- **Database:** SQLite (lokal) / Cloudflare D1 (produksi) via **Prisma ORM**
- **Deployment:** Cloudflare Pages / Workers
- **Auth:** Cloudflare Zero Trust (network-level, lihat [Deployment](#deployment))

## Fitur

- **Snapshot bulanan (isolasi data historis)** — saat periode dibuat, seluruh hasil perhitungan (persentase & nominal IDR) disimpan statis. Mengubah setting bulan depan TIDAK mengubah catatan historis.
- **Pemasukan bersih** = Σ(Pemasukan) − Σ(Potongan) (SRD 3.2)
- **Alokasi dana** per grup Tabungan/Pengeluaran, tipe `PERCENTAGE` (`net × p/100`) atau `FIXED` (SRD 3.3)
- **Kasbon Tabungan** — fitur standalone (tidak terikat periode bulanan) dengan data cicilannya sendiri: total, tenor, bulan terbayar, cicilan/bulan. Sisa = total − (bulan terbayar × cicilan), status otomatis `LUNAS` saat `paidMonths == termMonths` atau sisa = 0 (SRD 3.4). Sumber tabungan berupa label bebas (mis. "Tabungan Rumah")
- **To-Do Awal Bulan** — checklist toggle per bulan (SRD 3.5)
- **Template To-Do** — daftar master tugas awal bulan (menu "To-Do Awal Bulan" di header). Tugas yang aktif otomatis disalin ke setiap periode baru; menonaktifkan/menghapus template tidak memengaruhi periode yang sudah ada.

## Setup Lokal

```bash
npm install
npx prisma migrate dev      # buat prisma/dev.db (butuh .env dengan DATABASE_URL)
npm run import-excel        # migrasi riwayat Excel (Aug 2021 – Sep 2026) ke database
npm run dev                 # http://localhost:3000
```

## Cek Database

```bash
npm run db:studio           # Prisma Studio → buka http://localhost:5555
```

Prisma Studio adalah GUI untuk browse + edit semua tabel (MonthlyPeriod, IncomeItem, BudgetAllocation, InternalLoan, MonthlyTodo, TodoTemplate) langsung di browser. File databasenya satu file SQLite: `prisma/dev.db` (bisa juga dibuka dengan DB Browser for SQLite / sqlite3).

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
| GET    | `/api/loans`               | Daftar semua kasbon (standalone, belum lunas dulu) |
| POST   | `/api/loans`               | Tambah kasbon standalone (`sourceName`, item, total, tenor, cicilan) |
| PATCH  | `/api/loans/[id]`          | Bayar 1x (`{ action: "pay" }`) atau edit detail kasbon — status otomatis LUNAS |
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

Nilai persentase dihitung ulang dari nominal snapshot (`amount / net × 100`) agar angka IDR historis persis sama dengan Excel. Sheet `Total Kekayaan`, `Baby Moon 2024`, dan `Control` berada di luar scope SRD dan belum dimigrasi. Script bersifat idempotent (menghapus data lama sebelum import).

## Deployment (Cloudflare Pages + D1)

1. Buat database D1 dan isi `DATABASE_URL` sesuai kredensial D1.
2. Gunakan [Prisma driver adapter untuk D1](https://www.prisma.io/docs/orm/overview/databases/cloudflare-d1) — pindahkan generator ke `prisma-client` dengan `output`, dan pakai `@prisma/adapter-d1` di `src/lib/prisma.ts` (untuk dev lokal tetap SQLite).
3. Autentikasi: aktifkan **Cloudflare Zero Trust Access** untuk domain aplikasi sehingga hanya akun kamu yang bisa mengakses (auth level jaringan, tanpa kode di aplikasi).

## Struktur

```text
├── SRD/                       # dokumen spesifikasi + file Excel sumber
├── prisma/schema.prisma       # schema per SRD section 4
├── scripts/import-excel.mjs   # migrasi Excel -> database
└── src/
    ├── app/api/               # route handlers (periods, todos, loans)
    ├── components/            # MonthSelector, IncomeSection, AllocationTable,
    │                          # LoanTracker, TodoChecklist, NewPeriodDialog, Dashboard
    └── lib/                   # prisma.ts, calculation.ts (logika SRD 3.2-3.4)
```
