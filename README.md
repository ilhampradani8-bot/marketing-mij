# MIJ Digital — Social Automation Portal (UTM 24/7)

Mesin pemasaran otomatis 24/7 berbasis **Node.js v22 + `node:sqlite`** di UTM (`127.0.0.1:3060` via `marketing-mij.service`), diakses melalui Cloudflare Tunnel di `https://marketing-mij.chainasiaconnect.co.id`.

## Channel Aktif
- **Buffer Token 1 (Threads):** `@mijdigital.my` (Main), `@notabisnis_mij` (Business), `@chainasiaconnect.co.id` (Web Design)
- **Buffer Token 2 (FB & X):** `MIJ Digital` (Facebook Page), `@mijdigital_my` (X Main), `@systemmij` (X Business Systems)

## Dokumen
- [`RANCANGAN_SISTEM.md`](./RANCANGAN_SISTEM.md) — Arsitektur teknis aktual, pemisahan token, guardrails, & alur 2-tahap AI.
- [`FACEBOOK_PAGE_PROMPT.md`](./FACEBOOK_PAGE_PROMPT.md) — Prompt resmi Facebook Page.
- [`MARKETING_PLAN_THREADS.md`](./MARKETING_PLAN_THREADS.md) — Blueprint strategi awal Threads.

## Menjalankan Lokal / Service UTM
```bash
sudo systemctl status marketing-mij.service
sudo systemctl restart marketing-mij.service
```
