# MIJ Digital — Social & Video Automation Portal (UTM 24/7)

Mesin pemasaran otomatis 24/7 berbasis **Node.js v22 + `node:sqlite`** + **MoneyPrinterTurbo (Python 3.11)** di UTM, diakses melalui Cloudflare Tunnel di `https://marketing-mij.chainasiaconnect.co.id` dengan pembaruan UI realtime via **SSE (`/api/events`)**.

## Arsitektur Mesin Terpisah (Isolated Services)
1. **Portal & Social Text/Image Engine (`marketing-mij.service`, `127.0.0.1:3060`)**
   - Mengelola database `data/marketing.db`, dashboard web (termasuk analitik terpisah **FB Post vs FB Reels** dan **IG Photo/Carousel vs IG Reels**), serta auto-posting Threads, FB Post, X, dan GBP.
2. **Video B2B TikTok, FB Reels (+1/hari) & YouTube Long (`marketing-mij-video.service`)**
   - **YouTube (`yt_main`):** Fokus **Video Panjang saja (`b9-whiteboard-long`, 1x per 24 jam mulai 20:00 MYT)**, fallback jadwal hingga 14 hari ke depan, `isAiGenerated: true`. YouTube Shorts dinonaktifkan (`YT_SHORTS_MAX_PER_DAY = 0`).
   - **TikTok B2B (`tt_main`):** 5x/hari (`09:00`, `12:00`, `15:00`, `18:00`, `21:00 MYT`).
   - **FB Reels B2B (`fb_main`):** +1x/hari cross-post dari mesin B2B Shorts dengan jeda anti-bentrok 45 menit dari FB Post & FB Reels.
   - **Tema & Skrip (`src/video/ideaEngine.js` & `shortsHyperframes.js`):** Inti utama **Business Systems** & **Website / Personal Branding**, dibumbui 4 pilar cerita psikologis (*Human Behavior*, *Behavioral Economics*, *Stoicism*, *Untold History/Survival*), dibuka dari konflik 3 detik pertama, analogi sederhana, dan ditutup *open loop*.
   - **Rotasi AI Gambar (`src/long_video/cfImageClient.js`):** Mendukung multi-akun `CF_WORKERS_AI_ACCOUNTS` dengan cooldown 15 menit saat `HTTP 429`.
3. **Instagram Reels B2B Terpisah (`marketing-mij-ig-reels-render.service` & `marketing-mij-ig-reels.service`)**
   - **Render (`igReelsRenderWorker.js`):** Merender 3 video estetik B2B/hari (stok `READY` maks 3 di `data/ig_reels.db`, cooldown 15 menit jika Cloudflare AI `429`).
   - **Posting (`igReelsWorker.js`):** Memposting 3x/hari (`09:30`, `14:45`, `20:15 MYT`, `isAiGenerated: true`) ke `@mijdigital2026` dengan jeda min 210 menit & anti-bentrok 60 menit dari IG Photo/Carousel.
4. **FB Reels Kata-Kata + Musik (`marketing-mij-fb-reels-ideas.service` & `marketing-mij-fb-reels.service`)**
   - Format faceless overlay (`src/fb_reels/fbReelsEngine.js`) dengan video stock Pixabay asli + musik (`data/fb_reels.db`), 8x/hari ke `fb_main`.
5. **TikTok Kata-Kata + Musik Terpisah (`marketing-mij-tt-quotes-render.service` & `marketing-mij-tt-quotes-post.service`)**
   - Menggunakan `BUFFER_TIKTOK_TOKEN` dan `data/tt_quotes.db` untuk `@mijsystem` (`09:15`, `14:15`, `19:15 MYT`) dan `@mijdigital.my.web` (`10:15`, `15:15`, `20:15 MYT`) — masing-masing **3x/hari** dengan ide & video berbeda.
6. **Autonomous SEO Article Engine (`marketing-mij-seo-articles.service`)**
   - Script `src/seo/seoArticleWorker.js` + state `data/seo_schedule_state.json` berjalan 24/7 (cek tiap 15 menit, publish **1x/hari** pada jam optimal MYT yang ditentukan AI).
   - Menggabungkan sinyal publik **Google Suggest & Trends MY** + trafik realtime **Zernio API** (`ZERNIO_X_MAIN_API_KEY` dll.) untuk memilih topik SEO bahasa Inggris, mengunduh foto cover Pixabay ke `/root/web-mij/uploads/articles/`, memperbarui `articles.json`, `sitemap.xml`, dan `llms.txt` di `/root/web-mij`.
   - Otomatis menyinkronkan URL artikel ke tabel `media_contents` (`marketing.db`, kategori `seo_article`) untuk dipromosikan oleh akun sosial `marketing-mij`, lalu menjalankan `git commit` & `git push origin main` di `/root/web-mij` agar otomatis ter-deploy ke cPanel via GitHub Actions.

## Channel Aktif
- **Buffer Token 1 (`BUFFER_API_TOKEN` — Threads):** `@mijdigital.my` (Main), `@notabisnis_mij` (Business), `@chainasiaconnect.co.id` (Web Design)
- **Buffer Token 2 (`BUFFER_MAIN_SOCIAL_TOKEN` — FB & X):** `MIJ Digital` (FB Post + FB Reels), `@mijdigital_my` (X Main), `@systemmij` (X Business Systems)
- **Buffer Token 3 (`BUFFER_GBP_TOKEN` — GBP, YouTube Long, TikTok B2B):** `MIJ Digital ENT` (GBP), `MIJ Digital` (YouTube Long), `MIJ Digital` (TikTok `6b17afa15ead0a865d54e01b`)
- **Buffer Token 4 (`BUFFER_IG_TOKEN` — Instagram):** `@mijdigital2026` (Photo/Carousel & IG Reels), `@chainasiaconnect.co.id` (Instagram)
- **Buffer Token 5 (`BUFFER_TIKTOK_TOKEN` — TikTok Quotes):** `@mijsystem` (`6b246af4b77058c040043203`), `@mijdigital.my.web` (`6b23e0f9b77058c040fab26f`)

## Dokumen
- [`RANCANGAN_SISTEM.md`](./RANCANGAN_SISTEM.md) — Arsitektur teknis, pemisahan token, guardrails, & alur 2-tahap AI.
- [`FACEBOOK_PAGE_PROMPT.md`](./FACEBOOK_PAGE_PROMPT.md) — Prompt resmi Facebook Page.
- [`MARKETING_PLAN_THREADS.md`](./MARKETING_PLAN_THREADS.md) — Blueprint strategi awal Threads.
- [`FB_REELS_TEMPEL_TEKS.md`](./FB_REELS_TEMPEL_TEKS.md) — Blueprint konten video kata-kata + musik.

## Menjalankan Lokal / Service UTM
```bash
systemctl is-active marketing-mij.service marketing-mij-video.service \
  marketing-mij-ig-reels.service marketing-mij-ig-reels-render.service \
  marketing-mij-fb-reels.service marketing-mij-fb-reels-ideas.service \
  marketing-mij-tt-quotes-render.service marketing-mij-tt-quotes-post.service \
  marketing-mij-seo-articles.service
```
