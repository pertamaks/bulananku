# Handover Dokumen — bulananku Implementation

> Dokumen ini mendampingi [SRD/srd-bulananku.md](file:///e:/Github/bulananku/SRD/srd-bulananku.md).
> Berisi mapping antara requirement SRD dan implementasi aktual, evolusi arsitektur (migrasi Prisma → Drizzle ORM), beserta **decision reasons** untuk setiap perubahan.

---

## Ringkasan Status

| SRD Section | Status | Catatan |
|---|---|---|
| 3.1 Historical Data Isolation | ✅ Implemented as-spec | Snapshot statis per periode tetap terjaga |
| 3.2 Net Income Formula | ✅ Extended | Basis chain A→B→C→Sisa + Potongan dengan target spesifik |
| 3.3 Allocation Rules | ✅ Extended | PERCENTAGE base berbeda per grup (Tabungan dari B, Pengeluaran dari C) |
| 3.4 Internal Loan Tracker | ⚠️ Redesigned | Standalone, auto-kalkulasi tenor/cicilan, sumber tabungan dinamis |
| 3.5 Monthly To-Do Checklist | ✅ Extended | Tambah TodoTemplate (master list) |
| Schema (Section 4) | 🔄 Migrated & Extended | Migrasi total dari Prisma ke **Drizzle ORM** |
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
- Skema didefinisikan di [`src/db/schema.ts`](file:///e:/Github/bulananku/src/db/schema.ts).
- Helper runtime di [`src/db/index.ts`](file:///e:/Github/bulananku/src/db/index.ts) menggunakan `getRequestContext().env.DB` bawaan `@cloudflare/next-on-pages`.
- Type database client menggunakan `Parameters<typeof drizzle>[0]` sehingga tidak bergantung pada ambient `@cloudflare/workers-types` saat Next.js build.
- Semua transaksi inisialisasi / seeding menggunakan `db.batch([stmt1, stmt2, ...])` agar tetap atomik tanpa melanggar batas variabel SQL D1.

---

## Section 3.2 — Net Income Formula & Potongan Fleksibel

### SRD:
```
Total Net Income = Sum(INCOME) - Sum(DEDUCTION)
```

### Implementasi Aktual ([`calculation.ts`](file:///e:/Github/bulananku/src/lib/calculation.ts)):
```
Basis A = Σ pemasukan (INCOME)
Basis B = A − Σ potongan (DEDUCTION)   → disimpan sebagai MonthlyPeriod.totalNetIncome
Basis C = B − Σ tabungan (TABUNGAN)
Sisa    = C − Σ pengeluaran (PENGELUARAN)   → "Uang Bulanan Tidak Teralokasi"
```

### Aturan Potongan (`IncomeItem`):
- `FIXED`: nominal tetap (Rp).
- `PERCENTAGE`: persentase (%) yang dapat memilih target pemasukan (`targetIncomeId`):
  - Jika `targetIncomeId` dipilih: `amount = targetIncome × (percentageValue / 100)` (misal BPJS dihitung hanya dari Gaji Mas).
  - Jika tanpa target: `amount = Basis A × (percentageValue / 100)`.

**Decision Reason:**
Dalam Excel historis, potongan tertentu (seperti BPJS atau pajak) dihitung dari pemasukan tertentu, bukan total kotor seluruh keluarga. Selain itu, alokasi pengeluaran dihitung setelah tabungan diamankan (Basis C).

---

## Section 3.3 — Allocation Rules

### SRD:
```
PERCENTAGE: Allocated Amount = Total Net Income × (Percentage / 100)
FIXED:      Allocated Amount = Fixed Value
```

### Implementasi Aktual:
```
TABUNGAN    PERCENTAGE: % × Basis B (net income setelah potongan)
PENGELUARAN PERCENTAGE: % × Basis C (net income setelah tabungan)
FIXED (keduanya): nominal langsung
```

**Decision Reason:**
Dalam perencanaan keuangan nyata dan data historis Excel, alokasi pengeluaran tidak boleh mengambil porsi yang sama dengan tabungan terhadap Net Income awal. Tabungan disisihkan terlebih dahulu, baru sisanya dialokasikan ke pengeluaran.

---

## Section 3.4 — Internal Loan Tracker (Kasbon Tabungan)

### SRD Schema:
```prisma
model InternalLoan {
  sourceAllocationId  String           // FK ke BudgetAllocation
  sourceAllocation    BudgetAllocation @relation(...)
}
```

### Implementasi Aktual ([`src/db/schema.ts`](file:///e:/Github/bulananku/src/db/schema.ts)):
```ts
export const internalLoan = sqliteTable("InternalLoan", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  sourceName: text("sourceName").notNull(), // e.g. "Tabungan Rumah"
  itemName: text("itemName").notNull(),
  totalAmount: real("totalAmount").notNull(),
  termMonths: integer("termMonths").notNull(),
  paidMonths: integer("paidMonths").notNull().default(0),
  monthlyInstallment: real("monthlyInstallment").notNull(),
  status: text("status", { enum: ["LUNAS", "BELUM_LUNAS"] }).notNull().default("BELUM_LUNAS"),
  createdAt: text("createdAt").notNull().default(sql`...`),
});
```

### Penyempurnaan & Logika Baru Kasbon:
1. **Dropdown Sumber Tabungan Dinamis**:
   - Diambil langsung dari item `TABUNGAN` pada periode aktif (`snapshot.allocations.filter(a => a.group === "TABUNGAN")`).
   - Opsi `+ Sumber Baru...` memunculkan input kustom jika ingin memakai wadah di luar alokasi periode aktif.
2. **Auto-Kalkulasi Tenor vs Cicilan**:
   - Jika isi Tenor → Cicilan per bulan otomatis terhitung (`Total / Tenor`).
   - Jika isi Cicilan → Tenor otomatis terhitung (`Math.ceil(Total / Cicilan)`).
   - Validasi backend & UI memastikan tenor minimal 1 bulan dan cicilan selalu valid.
3. **Perbaikan Status `deriveLoanStatus`**:
   - `LUNAS` hanya aktif jika `totalAmount > 0 && remaining <= 0` atau `termMonths > 0 && paidMonths >= termMonths`.
   - Mencegah bug kasbon baru langsung dianggap lunas saat tenor belum diisi.
4. **UI Monitoring**:
   - Tenor $\ge 2$ bulan: Menampilkan `Rp {Terbayar}/{Total}` di header, progress bar, dan label `X/Y bulan • Rp {Cicilan}/bln` di footer.
   - Tenor 1 bulan: Progress bar dihilangkan, hanya menampilkan total pinjaman dan tombol "Bayar Lunas".

---

## Section 3.5 — Monthly To-Do Checklist & Template

### Implementasi:
- `MonthlyTodo`: Item checklist per periode (dengan cascade delete saat periode dihapus).
- `TodoTemplate`: Master list template tugas awal bulan.
- Saat membuat periode baru (`POST /api/periods`), sistem otomatis menyalin seluruh template aktif ke `MonthlyTodo` periode tersebut via batch insert.

---

## Section 4 — Schema: Drizzle ORM Mapping

| Tabel Drizzle | Representasi | Keterangan & Field Tambahan |
|---|---|---|
| `monthlyPeriod` | `MonthlyPeriod` | Header periode (`monthYear`, `totalNetIncome`) |
| `incomeItem` | `IncomeItem` | Tambahan: `deductionType`, `percentageValue`, `targetIncomeId` |
| `budgetAllocation` | `BudgetAllocation` | Alokasi per grup (`TABUNGAN`/`PENGELUARAN`) & tipe (`PERCENTAGE`/`FIXED`) |
| `internalLoan` | `InternalLoan` | Standalone (`sourceName`, `totalAmount`, `termMonths`, `monthlyInstallment`, `paidMonths`, `status`) |
| `monthlyTodo` | `MonthlyTodo` | Checklist tugas bulan aktif (`taskName`, `isDone`) |
| `todoTemplate` | `TodoTemplate` | Master template tugas (`taskName`, `isActive`) |

---

## Section 5 — API: Endpoint & Workaround D1

| Method | Route | Catatan Implementasi |
|---|---|---|
| `POST` | `/api/periods` | Inisialisasi bulan baru. Perhitungan snapshot via `computeMonthlySnapshot()`, insert atomik via `db.batch()` untuk mengatasi SQL variable limit D1 |
| `GET` | `/api/periods` | Daftar semua periode |
| `GET` | `/api/periods/[monthYear]` | Snapshot lengkap satu bulan |
| `DELETE` | `/api/periods/[monthYear]` | Hapus snapshot periode (cascade delete) |
| `POST` | `/api/incomes` | Tambah item pemasukan/potongan |
| `PATCH` | `/api/incomes/[id]` | Edit item & recompute net income periode |
| `DELETE` | `/api/incomes/[id]` | Hapus item pemasukan/potongan |
| `POST` | `/api/allocations` | Tambah alokasi dana |
| `PATCH` | `/api/allocations/[id]` | Edit alokasi dana |
| `DELETE` | `/api/allocations/[id]` | Hapus alokasi dana |
| `PATCH` | `/api/todos/[id]` | Toggle `isDone` atau rename `taskName` |
| `DELETE` | `/api/todos/[id]` | Hapus todo |
| `GET` | `/api/loans` | Daftar semua kasbon |
| `POST` | `/api/loans` | Tambah kasbon dengan auto-kalkulasi tenor/cicilan |
| `PATCH` | `/api/loans/[id]` | Bayar cicilan (`action: "pay"`) atau edit kasbon |
| `DELETE` | `/api/loans/[id]` | Hapus kasbon |
| `GET` | `/api/todo-template` | Daftar template to-do |
| `POST` | `/api/todo-template` | Tambah template to-do |
| `PATCH` | `/api/todo-template/[id]` | Toggle aktif / rename template |
| `DELETE` | `/api/todo-template/[id]` | Hapus template |

---

## Section 6 — UI / UX Enhancements

1. **Format Titik Ribuan (`id-ID`)**:
   - Seluruh input nominal di semua modal (`NewPeriodDialog`, `IncomeSection`, `AllocationTable`, `LoanTracker`) menggunakan formatting `formatThousands()` dan `parseThousands()`.
2. **Icon & Target Potongan**:
   - Menggunakan icon `BanknoteArrowDown` dari `lucide-react` sebagai toggle tanpa border wrap untuk memilih sumber potongan spesifik.
3. **Summary Grid 2-Baris**:
   - Baris 1: Total Pemasukan Kotor, Total Potongan, Pemasukan Bersih.
   - Baris 2: Total Tabungan, Total Pengeluaran, Sisa Uang.
4. **Header Subtitles**:
   - Deskripsi kontekstual pada setiap grup alokasi (*"Dari mana uang masuk..."*, *"Disisihkan sebelum dihabiskan"*, *"Kebutuhan bulan ini..."*).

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
- **Edge Compatibility**: Semua route handler menyertakan `export const runtime = "edge"`.
