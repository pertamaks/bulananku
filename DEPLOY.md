# Panduan Deploy (Cloudflare Pages & D1)

Panduan singkat untuk men-deploy **bulananku** ke Cloudflare Pages dengan database Cloudflare D1.

## 1. Persiapan Database D1 (Remote)

Pastikan database D1 sudah dibuat di akun Cloudflare dan terhubung di `wrangler.jsonc` / `wrangler.toml`.

Jalankan migrasi skema ke database remote:

```bash
npm run db:migrate:remote
```

## 2. Konfigurasi Build di Cloudflare Pages

Di dashboard Cloudflare Pages (**Settings → Build & deployments**), gunakan pengaturan berikut:

- **Framework preset**: `Next.js` (atau `None`)
- **Build command**:
  ```bash
  npm run pages:build
  ```
- **Build output directory**:
  ```text
  .vercel/output/static
  ```
- **Deploy command** (jika memakai custom deploy command):
  ```bash
  npx wrangler pages deploy .vercel/output/static
  ```

> **Catatan**: Jangan gunakan `npm run build` + `npx wrangler deploy` untuk project Cloudflare Pages, karena `npm run build` hanya menghasilkan `.next` dan `wrangler deploy` ditujukan untuk Cloudflare Workers.

## 3. Binding & Environment

Di dashboard Cloudflare Pages (**Settings → Functions → D1 database bindings**):
- Tambahkan binding D1 ke database `bulananku-db` sesuai nama binding yang dipakai di project.
- Pastikan `nodejs_compat` compatibility flag aktif di **Settings → Functions → Compatibility flags** jika diperlukan oleh Next.js runtime.
