# MIJ Digital — Threads Marketing Engine

Mesin pemasaran otomatis & semi-otomatis berbasis **Cloudflare Workers + D1 + Buffer GraphQL API**, dirancang eksklusif untuk **2 akun Threads**:

- **`@mijdigital.my` (Utama — Authority):** Tayang 3x/minggu (Senin, Rabu, Jumat), Teks + Foto/Screenshot Project dari Admin Panel, wajib berwibawa tanpa *hard-selling*.
- **`@notabisnis_mij` (Second — Promosi Aktif & Edukasi):** Tayang 2–3x/hari di jam acak (*random jitter*), 100% Text-Only, aktif mendorong ke *micro-tools* `mijdigital.my`.

## Dokumen
- [`MARKETING_PLAN_THREADS.md`](./MARKETING_PLAN_THREADS.md) — Blueprint strategi bisnis & konten.
- [`RANCANGAN_SISTEM.md`](./RANCANGAN_SISTEM.md) — Arsitektur teknis, guardrails anti-ban, & alur sistem.

## Deployment (Cloudflare Workers)
```bash
npm install
npx wrangler d1 execute marketing-mij-db --remote --file=schema.sql
npx wrangler d1 execute marketing-mij-db --remote --file=seed.sql
npx wrangler secret put BUFFER_API_TOKEN
npx wrangler secret put ADMIN_PASSWORD
npx wrangler deploy
```
