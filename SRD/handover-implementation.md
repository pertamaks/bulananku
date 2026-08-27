# Handover Dokumen — bulananku Implementation

> Dokumen ini mendampingi [SRD/srd-bulananku.md](file:///e:/Github/bulananku/SRD/srd-bulananku.md).
> Berisi mapping antara requirement SRD dan implementasi aktual, beserta **decision reason** untuk setiap perbedaan.

---

## Ringkasan Status

| SRD Section | Status | Catatan |
|---|---|---|
| 3.1 Historical Data Isolation | ✅ Implemented as-spec | |
| 3.2 Net Income Formula | ✅ Extended | Basis chain A→B→C→Sisa ditambahkan |
| 3.3 Allocation Rules | ✅ Extended | PERCENTAGE base berbeda per grup |
| 3.4 Internal Loan Tracker | ⚠️ Redesigned | Standalone, bukan terikat BudgetAllocation |
| 3.5 Monthly To-Do Checklist | ✅ Extended | Tambah TodoTemplate (master list) |
| Schema (Section 4) | ⚠️ Extended | Beberapa field tambahan, 1 model redesign, 1 model baru |
| API (Section 5) | ✅ Extended | Semua SRD endpoint + banyak tambahan |
| Deployment | ⚠️ Berbeda | Cloudflare Pages + D1, bukan generic Workers |

---

## Section 3.2 — Net Income Formula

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

**Decision Reason:**
SRD hanya mendefinisikan Basis B. Tapi dalam Excel asli (sumber data), ada 3 layer basis yang berbeda. Tanpa `basisC`, persentase alokasi PENGELUARAN akan dihitung dari angka yang salah (net income sebelum tabungan dikeluarkan). Basis chain ini diimplementasikan agar angka IDR dari import Excel historis **persis cocok** dengan data Excel.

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
SRD memakai "Total Net Income" (Basis B) untuk semua grup — tapi ini tidak mencerminkan model Excel asli. Dalam Excel, alokasi pengeluaran dihitung dari sisa **setelah** tabungan diambil. Kalau pakai Basis B, total alokasi bisa melebihi 100% dan angka PENGELUARAN tidak cocok dengan historis.

---

## Section 3.4 — Internal Loan Tracker (Kasbon)

### SRD Schema:
```prisma
model InternalLoan {
  sourceAllocationId  String           // FK ke BudgetAllocation
  sourceAllocation    BudgetAllocation @relation(...)
  ...
}
```
SRD mengaitkan kasbon langsung ke `BudgetAllocation` (yang terikat ke periode bulan tertentu).

### Implementasi Aktual ([`schema.prisma`](file:///e:/Github/bulananku/prisma/schema.prisma)):
```prisma
// Standalone — TIDAK terikat ke BudgetAllocation maupun MonthlyPeriod
model InternalLoan {
  sourceName  String   // label bebas, e.g. "Tabungan Rumah"
  ...
}
```

**Decision Reason:**
Jika kasbon terikat ke `BudgetAllocation`:
1. Kasbon hanya bisa dibuat jika ada periode bulan aktif
2. Jika periode dihapus → kasbon ikut terhapus (Cascade) — kasbon bisa berlangsung bertahun-tahun
3. Data historis Excel menunjukkan kasbon berdiri sendiri dengan referensi nama tabungan (bukan ID alokasi spesifik)

Dengan `sourceName` sebagai label bebas, kasbon standalone dan tidak bergantung pada periode bulanan manapun.

---

## Section 3.5 — Monthly To-Do Checklist

### SRD:
- Checklist toggle per bulan
- Tidak ada disebutkan bagaimana tugas dibuat untuk bulan baru

### Implementasi Aktual — tambahan `TodoTemplate` ([`schema.prisma`](file:///e:/Github/bulananku/prisma/schema.prisma)):
```prisma
model TodoTemplate {
  id        String   @id @default(uuid())
  taskName  String
  isActive  Boolean  @default(true)
  createdAt DateTime @default(now())
}
```

**Decision Reason:**
Tanpa template, user harus input ulang daftar to-do yang sama tiap bulan. `TodoTemplate` adalah master list — saat `POST /api/periods` dipanggil tanpa `todos` di body, sistem otomatis menyalin semua template `isActive: true` ke periode baru. Menonaktifkan template tidak mempengaruhi periode yang sudah ada (prinsip snapshot tetap terjaga).

---

## Section 4 — Schema: Perbedaan vs SRD

### `IncomeItem` — Field Tambahan

| Field | Status | Alasan |
|---|---|---|
| `deductionType AllocationType` | ➕ Tambahan | Potongan bisa FIXED atau PERCENTAGE (misal: BPJS = % dari gaji tertentu) |
| `percentageValue Float?` | ➕ Tambahan | Nilai persentase jika `deductionType = PERCENTAGE` |
| `targetIncomeId String?` | ➕ Tambahan | Target spesifik untuk basis % potongan (misal: BPJS dihitung dari gaji Mas saja, bukan total) |

**Decision Reason:** Data Excel historis punya potongan yang nilainya persentase dari gaji satu pihak saja (bukan total). Tanpa field ini, import historis akan menghasilkan angka berbeda dari Excel.

### `BudgetAllocation` — Field Dihapus dari SRD

| Field SRD | Status | Alasan |
|---|---|---|
| `loans InternalLoan[]` | ➖ Dihapus | `InternalLoan` diredesign jadi standalone (lihat 3.4) |

### `InternalLoan` — Redesigned

| Field SRD | Field Aktual | Alasan |
|---|---|---|
| `sourceAllocationId String` + `@relation` | `sourceName String` | Standalone — lihat keputusan 3.4 |

### `TodoTemplate` — Model Baru (tidak ada di SRD)

Ditambahkan sebagai master list to-do — lihat keputusan 3.5.

---

## Section 5 — API: Perbedaan vs SRD

### Endpoint yang Ada di SRD ✅

| Endpoint SRD | Implementasi |
|---|---|
| `POST /api/periods` | ✅ + auto-seed todo dari template aktif jika body tidak kirim `todos` |
| `GET /api/periods/[monthYear]` | ✅ as-spec |
| `PATCH /api/todos/[id]` | ✅ + bisa rename `taskName` (bukan hanya toggle `isDone`) |
| `POST /api/loans` | ✅ as-spec |

### Endpoint Tambahan (tidak ada di SRD)

| Endpoint | Alasan |
|---|---|
| `GET /api/periods` | Month selector UI butuh daftar semua periode |
| `DELETE /api/periods/[monthYear]` | Koreksi periode yang salah dibuat |
| `PATCH /api/incomes/[id]` | Edit item setelah periode dibuat (salah input) |
| `DELETE /api/incomes/[id]` | Hapus item pemasukan/potongan |
| `PATCH /api/allocations/[id]` | Edit alokasi (recalculate otomatis) |
| `DELETE /api/allocations/[id]` | Hapus alokasi (guard: ditolak jika ada kasbon aktif) |
| `DELETE /api/todos/[id]` | Hapus tugas dari checklist |
| `PATCH /api/loans/[id]` | Bayar cicilan (`action: "pay"`) atau edit detail kasbon |
| `DELETE /api/loans/[id]` | Hapus kasbon |
| `GET /api/todo-template` | Daftar template master |
| `POST /api/todo-template` | Tambah template |
| `PATCH /api/todo-template/[id]` | Rename / toggle aktif |
| `DELETE /api/todo-template/[id]` | Hapus template |

**Decision Reason:** SRD mendefinisikan endpoint minimum (happy path). Operasional nyata butuh kemampuan edit/hapus di semua entitas karena user bisa salah input.

---

## Deployment — Berbeda dari SRD

### SRD:
> "Deployment Target: Cloudflare Pages / Workers"

### Implementasi Aktual: Cloudflare **Pages** + D1

**Stack konkret:**
| Komponen | Pilihan | Alasan |
|---|---|---|
| Build tool | `@cloudflare/next-on-pages` | Paling mature untuk Next.js App Router → Cloudflare Pages |
| Runtime | Cloudflare Edge (bukan Node.js) | Wajib untuk akses D1 binding |
| Database | Cloudflare D1 | Gratis di Free tier, SQLite-compatible, co-located dengan edge |
| CI/CD | GitHub → Cloudflare Pages auto-build | Zero config, push ke `main` langsung deploy |
| Auth | Cloudflare Zero Trust | Network-level, tidak ada kode login di app |

**Konfigurasi kritis di [`wrangler.jsonc`](file:///e:/Github/bulananku/wrangler.jsonc):**
```jsonc
"d1_databases": [{ "binding": "DB", "database_id": "c603bbc0-..." }]
```
Binding name `"DB"` ini yang dibaca oleh `src/lib/prisma.ts` via `globalThis[Symbol.for("__cloudflare-request-context__")].env.DB`.

> **Rule:** Semua API route HARUS punya `export const runtime = "edge"` — tanpa ini D1 binding tidak dapat diakses.

---

## `src/lib/prisma.ts` — Implementasi Non-Trivial

SRD tidak menyebutkan ini, tapi ini adalah komponen paling kritis untuk deployment.

**Masalah yang diselesaikan:**

| Masalah | Root Cause | Solusi |
|---|---|---|
| D1 `undefined` di top-level import | Cloudflare tidak inject binding saat module di-load, hanya saat request masuk | Baca via Proxy (lazy evaluation) |
| Memory overload / 500 error | Buat `new PrismaClient()` baru setiap akses properti (`prisma.xxx`) | WeakMap cache — buat 1x per D1 object |
| `require()` gagal di Edge | Cloudflare Edge Runtime tidak punya Node.js module system | Baca `globalThis[Symbol(...)]` langsung |

**Pola final:**
```typescript
const CLOUDFLARE_CONTEXT = Symbol.for("__cloudflare-request-context__");
const d1ClientCache = new WeakMap<object, PrismaClient>();

function getD1Binding() {
  const ctx = (globalThis as any)[CLOUDFLARE_CONTEXT];
  return ctx?.env?.DB ?? ctx?.env?.bulananku_db;
}

export const prisma = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const d1 = getD1Binding();
    // WeakMap: same D1 object = same PrismaClient
    const client = d1 ? getCachedClient(d1) : getLocalClient();
    return typeof client[prop] === "function"
      ? client[prop].bind(client) : client[prop];
  }
});
```

---

## Data Historis (Di luar SRD)

- **Sumber:** `SRD/money money.xlsx` (Aug 2021 – Sep 2026)
- **Script:** `scripts/import-excel.mjs` → `npm run import-excel`
- **D1 remote:** `dump_data.sql` (~4237 baris)
- **Catatan:** `percentageValue` dihitung balik dari IDR (`amount / net × 100`) karena Excel menyimpan angka IDR, bukan persentase
