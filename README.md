# MIJ Digital — Social & Video Automation Portal (UTM 24/7)

Mesin pemasaran otomatis 24/7 berbasis **Node.js v22 + `node:sqlite`** + **MoneyPrinterTurbo (Python 3.11)** di UTM, diakses melalui Cloudflare Tunnel di `https://marketing-mij.chainasiaconnect.co.id` dengan pembaruan UI realtime via **SSE (`/api/events`)**.

## Arsitektur Mesin Terpisah (Isolated)
1. **Portal & Social Text/Image Engine (`marketing-mij.service`, `127.0.0.1:3060`)**
   - Mengelola database `data/marketing.db`, dashboard web (termasuk tab **YouTube** & **TikTok** yang terpisah), serta auto-posting teks/gambar.
2. **Video Shorts & TikTok Engine (`marketing-mij-video.service`, terisolasi)**
   - Menggunakan **`/root/MoneyPrinterTurbo`** (Groq `openai/gpt-oss-120b` + Pixabay HD 9:16 + `edge-tts` `en-US-EmmaMultilingualNeural` + subtitle `word_by_word` `pop_spring` + `ffmpeg +faststart`).
   - Database terpisah di `data/video_engine.db` (`video_ideas`, `video_jobs` dengan kolom status & post ID terpisah untuk YouTube dan TikTok).
   - **Ide Selalu Segar**: `src/video/ideaEngine.js` menggabungkan tren harian dari `src/video/tiktokTrends.js` (Google Trends RSS US/MY, YouTube/Google Suggest, serta `TikTokApi` jika `TIKTOK_MS_TOKEN` tersedia) + `getRealtimeSEOContext()`, rotasi 5 pilar B2B *soft-hook*, dan filter anti-duplikat 50 riwayat terakhir.
   - **Jadwal Video (YT + TikTok)**: **3 video/hari pukul `10:00`, `15:00`, dan `20:00 MYT`** (jeda minimal 4 jam). Jika kuota harian Buffer penuh, otomatis dijadwalkan ke hari berikutnya.

## Channel Aktif
- **Buffer Token 1 (Threads):** `@mijdigital.my` (Main), `@notabisnis_mij` (Business), `@chainasiaconnect.co.id` (Web Design)
- **Buffer Token 2 (FB & X):** `MIJ Digital` (Facebook Page), `@mijdigital_my` (X Main), `@systemmij` (X Business Systems)
- **Buffer Token 3 (GBP, YouTube, TikTok):** `MIJ Digital ENT` (Google Business), `MIJ Digital` (YouTube Shorts), `MIJ Digital` (TikTok `6b17afa15ead0a865d54e01b`)

## Dokumen
- [`RANCANGAN_SISTEM.md`](./RANCANGAN_SISTEM.md) — Arsitektur teknis, pemisahan token, guardrails, & alur 2-tahap AI.
- [`FACEBOOK_PAGE_PROMPT.md`](./FACEBOOK_PAGE_PROMPT.md) — Prompt resmi Facebook Page.
- [`MARKETING_PLAN_THREADS.md`](./MARKETING_PLAN_THREADS.md) — Blueprint strategi awal Threads.

## Menjalankan Lokal / Service UTM
```bash
systemctl status marketing-mij.service marketing-mij-video.service
systemctl restart marketing-mij.service marketing-mij-video.service
```
