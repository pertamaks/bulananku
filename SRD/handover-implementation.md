# Handover Dokumen — bulananku Implementation

> Dokumen ini mendampingi [SRD/srd-bulananku.md](file:///e:/Github/bulananku/SRD/srd-bulananku.md).
> Berisi mapping antara requirement SRD dan implementasi aktual, evolusi arsitektur (migrasi Prisma → Drizzle ORM), beserta **decision reasons** untuk setiap perubahan.

---

## Ringkasan Status

| SRD Section | Status | Catatan |
|---|---|---|
| 3.1 Historical Data Isolation | ✅ Implemented as-spec | Snapshot statis per periode tetap terjaga |
| 3.2 Net Income Formula | ✅ Extended | Basis chain A→B→C→Sisa + Potongan dengan target spesifik + Execution Checkbox (`isDone`) |
| 3.3 Allocation Rules | ✅ Extended | PERCENTAGE base berbeda per grup (Tabungan dari B, Pengeluaran dari C) + Execution Checkbox (`isDone`) |
| 3.4 Internal Loan Tracker | ✅ Enhanced | Standalone + Payment History (`LoanPaymentHistory`) + Loan Highlight Card di Dashboard |
| 3.5 Monthly To-Do Checklist | ✅ Extended | Master Template + RPC route terpadu |
| 3.6 Financial Simulation | 🚀 New Feature | What-If Playground mandiri, Multi-Skenario, Comparison vs Riil, Apply to Next Period |
| 3.7 Navigation & Periode Aktif | 🚀 New Feature | Quick Jump ke periode terakhir dari mana saja di sidebar |
| Schema (Section 4) | 🔄 Migrated & Extended | Drizzle ORM (`IncomeItem`, `BudgetAllocation`, `InternalLoan`, `LoanPaymentHistory`, dll.) |
| API (Section 5) | ✅ Extended & Batch-Optimized | Transaksional menggunakan `db.batch()` untuk D1 variable limit |
| Deployment & Database | 🔄 Migrated | Cloudflare Pages + D1 via **Drizzle ORM** (`drizzle-orm/d1`) |

---

## Evolusi Arsitektur Kritis: Migrasi Prisma → Drizzle ORM

### Latar Belakang & Masalah Prisma
Sebelumnya aplikasi menggunakan Prisma dengan `@prisma/adapter-d1` dan runtime proxy di `src/lib/prisma.ts`. Namun pendekatan ini menimbulkan beberapa masalah di Cloudflare Edge Runtime:
1. **Instansiasi & Memory Leak / 500 Error**: Perlu trik `WeakMap` dan `Proxy` manual untuk membaca D1 binding dari global symbol Cloudflare.
2. **Keterbatasan Batch Query & SQL Variable**: Prisma menghasilkan query dengan banyak parameter yang mudah melampaui batas parameter SQL D1 (`D1_ERROR: too many SQL variables`).
3. **Bundle Size**: Binary engine Prisma menambah overhead di Edge runtime.

### Solusi: Drizzle ORM (`drizzle-orm/d1`)
Seluruh database client diganti ke **Drizzle ORM**:
- Skema didefinisikan di [`src/db/schema.ts`](src/db/schema.ts).
- Helper runtime di [`src/db/index.ts`](src/db/index.ts) menggunakan `getRequestContext().env.DB` bawaan `@cloudflare/next-on-pages`.
- Type database client menggunakan `Parameters<typeof drizzle>[0]` sehingga tidak bergantung pada ambient `@cloudflare/workers-types` saat Next.js build.
- Semua transaksi inisialisasi / seeding menggunakan `db.batch([stmt1, stmt2, ...])` agar tetap atomik tanpa melanggar batas variabel SQL D1.

---

## Section 3.2 — Net Income Formula & Potongan Fleksibel

### SRD:
```
Total Net Income = Sum(INCOME) - Sum(DEDUCTION)
```

### Implementasi Aktual ([`calculation.ts`](src/lib/calculation.ts)):
```
Basis A = Σ pemasukan (INCOME)
Basis B = A − Σ potongan (DEDUCTION)   → disimpan sebagai MonthlyPeriod.totalNetIncome
Basis C = B − Σ tabungan (TABUNGAN)
Sisa    = C − Σ pengeluaran (PENGELUARAN)   → "Uang Bulanan Tidak Teralokasi (Free Cash)"
```

### Aturan Potongan (`IncomeItem`):
- `FIXED`: nominal tetap (Rp).
- `PERCENTAGE`: persentase (%) yang dapat memilih target pemasukan (`targetIncomeId`):
  - Jika `targetIncomeId` dipilih: `amount = targetIncome × (percentageValue / 100)` (misal BPJS dihitung hanya dari Gaji Mas).
  - Jika tanpa target: `amount = Basis A × (percentageValue / 100)`.
- **Execution Tracking (`isDone`)**: Checkbox di mode non-edit untuk menandai potongan yang sudah dibayarkan bulan ini dengan efek *strikethrough*.

---

## Section 3.3 — Allocation Rules & Execution Tracking

### Implementasi Aktual:
```
TABUNGAN    PERCENTAGE: % × Basis B (net income setelah potongan)
PENGELUARAN PERCENTAGE: % × Basis C (net income setelah tabungan)
FIXED (keduanya): nominal langsung
```

### Execution Checkbox (`isDone`):
- Setiap baris Tabungan & Pengeluaran memiliki checkbox mandiri saat mode non-edit.
- Menyimpan status `isDone` langsung ke tabel `BudgetAllocation` via PATCH request tanpa mengotori To-Do Checklist operasional.

---

## Section 3.4 — Internal Loan Tracker, Highlight Card, & Payment History

### Skema & Relasi:
- `InternalLoan`: Data induk kasbon (nama pos sumber, barang, total hutang, tenor, cicilan).
- `LoanPaymentHistory`: Riwayat pembayaran per cicilan (nominal, tanggal pembayaran `paidAt`, nomor angsuran, dan catatan `note`).

### Fitur & Penyempurnaan Kasbon:
1. **Loan Highlight Card**:
   - Widget di Dashboard utama yang merangkum daftar pinjaman aktif beserta total sisa tanggungan keluarga.
2. **Riwayat Pembayaran Cicilan (`LoanPaymentHistory`)**:
   - Setiap pembayaran cicilan tercatat riwayatnya dan dapat dihapus/di-revert.
   - Sisa hutang dihitung dari `Total Amount - SUM(LoanPaymentHistory.amount)`.
3. **Auto-Kalkulasi Tenor vs Cicilan**:
   - Jika isi Tenor → Cicilan per bulan otomatis terhitung (`Total / Tenor`).
   - Jika isi Cicilan → Tenor otomatis terhitung (`Math.ceil(Total / Cicilan)`).
4. **Status Otomatis**:
   - Status `LUNAS` tercapai otomatis saat `totalRemaining <= 0` atau `paidMonths >= termMonths`.

---

## Section 3.5 — Monthly To-Do Checklist & Template

- `MonthlyTodo`: Item checklist tugas operasional bulanan (misal: transfer orang tua, bayar listrik).
- `TodoTemplate`: Master list template tugas awal bulan di menu Pengaturan.
- `api/todos/route.ts`: RPC endpoint terpadu untuk operasi `ADD`, `SEED`, `UPDATE`, dan `DELETE` guna menghemat bundle size Cloudflare Worker.

---

## Section 3.6 — Simulasi Keuangan (What-If Playground) 🚀

Halaman mandiri (`src/components/SimulationView.tsx`) untuk merancang skenario keuangan masa depan:
1. **Multi-Skenario Persisten**: Tersimpan di `localStorage` tanpa mengganggu database riil.
2. **Inisialisasi Fleksibel**: Salin dari snapshot periode aktif atau mulai dari form kosong (*blank*).
3. **Live Calculation Engine**: Real-time reactive updates untuk metrik Pemasukan, Potongan, Tabungan, Pengeluaran, & *Free Cash*.
4. **Side-by-Side Comparison**: Bandingkan langsung dengan data periode aktif riil (+/- delta selisih angka & persentase).
5. **Jadikan Bulan Baru**: 1-klik untuk menerapkan racikan simulasi ke form pembuatan periode baru di Dashboard.

---

## Section 3.7 — Navigasi Sidebar & Periode Aktif (Quick Jump) 🚀

- Area bawah sidebar selalu menampilkan info **Periode Aktif Terakhir** (`periods[0]`).
- Jika user sedang menjelajahi bulan-bulan historis, area tersebut menjadi tombol interaktif (highlight emerald & pulsing dot) untuk langsung kembali ke periode aktif dengan 1 klik.

---

## Section 4 — Schema: Drizzle ORM Mapping

| Tabel Drizzle | Representasi | Keterangan & Field Tambahan |
|---|---|---|
| `monthlyPeriod` | `MonthlyPeriod` | Header periode (`monthYear`, `totalNetIncome`) |
| `incomeItem` | `IncomeItem` | Pemasukan & potongan (`isDone`, `deductionType`, `percentageValue`, `targetIncomeId`) |
| `budgetAllocation` | `BudgetAllocation` | Alokasi dana (`isDone`, `group`, `allocationType`, `percentageValue`, `allocatedAmount`) |
| `internalLoan` | `InternalLoan` | Kasbon tabungan (`sourceName`, `totalAmount`, `termMonths`, `monthlyInstallment`, `status`) |
| `loanPaymentHistory` | `LoanPaymentHistory` | Riwayat pembayaran cicilan (`loanId`, `installmentNumber`, `amount`, `paidAt`, `note`) |
| `monthlyTodo` | `MonthlyTodo` | Checklist to-do bulanan (`taskName`, `isDone`) |
| `todoTemplate` | `TodoTemplate` | Master template to-do (`taskName`, `isActive`) |

---

## Section 5 — API & Workaround D1

| Method | Route | Catatan Implementasi |
|---|---|---|
| `POST` | `/api/periods` | Inisialisasi bulan baru via `db.batch()` |
| `GET` | `/api/periods` | Daftar semua periode |
| `GET` | `/api/periods/[monthYear]` | Snapshot lengkap satu bulan |
| `PUT` | `/api/periods/[monthYear]` | Batch update incomes / allocations |
| `DELETE` | `/api/periods/[monthYear]` | Hapus snapshot periode (cascade delete) |
| `PATCH` | `/api/incomes/[id]` | Update data income / potongan & toggle `isDone` |
| `PATCH` | `/api/allocations/[id]` | Update data alokasi & toggle `isDone` |
| `POST` | `/api/todos` | RPC endpoint to-do operations (`ADD`, `SEED`, `UPDATE`, `DELETE`) |
| `GET/POST` | `/api/loans` | Daftar dan tambah kasbon |
| `PATCH` | `/api/loans/[id]` | Bayar cicilan (`action: "pay"`), delete payment history, atau edit |
| `GET/POST/PATCH/DELETE` | `/api/todo-template` | CRUD master template to-do |

---

## Deployment (Cloudflare Pages + D1)

```
GitHub push → Cloudflare Pages CI
  → npm run build
  → npx @cloudflare/next-on-pages
  → Edge Runtime deployment
  → Direct Drizzle D1 client
```

- **Konfigurasi D1**: `wrangler.jsonc` mendefinisikan binding `DB`.
- **Database Update Script**: `scripts/update-remote-db.sql` untuk update manual tabel/kolom baru di remote D1.
- **Edge Compatibility**: Semua route handler menyertakan `export const runtime = "edge"`.
