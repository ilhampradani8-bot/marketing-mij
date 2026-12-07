# Rancangan Teknis Sistem Otomasi Marketing — MIJ Digital (UTM 24/7)

Dokumen ini menjabarkan arsitektur **aktual yang sedang berjalan 24/7 di UTM** (`DESKTOP-7NHAC8R`), alur data, aturan *anti-ban*, dan pemisahan API Token Buffer.

---

## 1. Arsitektur Infrastruktur (100% UTM Standalone + Cloudflare Tunnel)

- **Host Eksekusi:** Server Node.js v22 berjalan 24/7 sebagai systemd service **`marketing-mij.service`** di `127.0.0.1:3060` pada UTM. *(Tidak lagi berjalan di Cloudflare Workers agar bebas limit CPU/subrequest serta bebas blokir Google Suggest).*
- **Database & Media Lokal:**
  - SQLite native (`node:sqlite`) di `/root/marketing-mij/data/marketing.db` (`projects`, `topics`, `daily_plans`, `queue`, `audit_logs`, `kv_state`).
  - Media foto project di `/root/marketing-mij/data/media/` disajikan lewat `/media/:key` HTTPS publik.
- **Akses Web Portal Admin:** `https://marketing-mij.chainasiaconnect.co.id` diarahkan lewat **Cloudflare Tunnel `vps-utm`** (`8d58aedd-18a1-40cb-afce-9ffd17337b60`) menuju `http://localhost:3060`.

---

## 2. Pemisahan Token Buffer API & Daftar Channel Aktif

| Token Env | Akun Buffer | Role Internal | Handle / Channel | Platform | Jadwal & Kuota |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `BUFFER_API_TOKEN` | `algojodua2@gmail.com` | `main` | `@mijdigital.my` (`6b114d1d8541f09ecb2e2953`) | Threads | **Sen, Rab, Jum** (`1x/hari`, Project+Foto / Authority) |
| `BUFFER_API_TOKEN` | `algojodua2@gmail.com` | `second` | `@notabisnis_mij` (`6b11518a8541f09ecb2e6038`) | Threads | **Setiap hari** (`2x/hari`, Bisnis & Operasi, English) |
| `BUFFER_API_TOKEN` | `algojodua2@gmail.com` | `design` | `@chainasiaconnect.co.id` (`6b1198338541f09ecb3249c4`) | Threads | **Setiap hari** (`2x/hari`, Website Design & UI/UX, English) |
| `BUFFER_MAIN_SOCIAL_TOKEN` | `mijdigital2026@gmail.com` | `fb_main` | `MIJ Digital` (`69efa7565c4c051afae62337`) | Facebook Page | **Sen, Rab, Jum** (`2x/hari`, Melayu Korporat + Foto) |
| `BUFFER_MAIN_SOCIAL_TOKEN` | `mijdigital2026@gmail.com` | `x_main` | `@mijdigital_my` (`6b1635615ead0a865d3e6fba`) | X / Twitter | **Sel & Jum** (`1x/hari`, Warm-Up, tanpa link/hashtag) |
| `BUFFER_MAIN_SOCIAL_TOKEN` | `mijdigital2026@gmail.com` | `x_system` | `@systemmij` (`6b1654875ead0a865d406deb`) | X / Twitter | **Sen & Kam** (`1x/hari`, Business Systems Brief 3-tweet) |

> **Catatan:** Instagram (`ig_main`) sudah dihapus dari sistem & Buffer. Semua token disimpan aman di `/root/marketing-mij/.env` (tidak di-commit ke Git).

---

## 3. Pipeline 2-Tahap AI + SEO Real-Time

1. **SEO Real-Time Malaysia (`src/seoRealtime.js`):**
   - Menarik kata kunci pencarian langsung dari **Google Suggest Malaysia** (`gl=my`) dengan fallback **DuckDuckGo Autocomplete**, serta **Google Trends RSS (`geo=MY`)**.
2. **Tahap 1 — Daily Planner (`planDailyThemes`):**
   - Sebelum menulis konten, AI (`gemini-3.5-flash-lite`) menyusun jadwal judul & tema harian ke tabel `daily_plans` dengan mempertimbangkan **20 rencana & 10 post terakhir** (anti-duplikat) + **SEO real-time Malaysia**.
3. **Tahap 2 — Generator Konten & Penjadwalan Acak (`src/generator.js` & `src/server.js`):**
   - Daemon mengecek setiap **60 detik**:
     - Jam `06:00 MYT`: auto-generate jadwal harian ke `queue` (`APPROVED` + jam acak di dalam `08:30–21:30 MYT`).
     - Worker tick: cek kelayakan di `src/guardrails.js` (jam aktif `08:30–21:30 MYT`, kuota harian, jeda minimal `180` menit akun sama, jeda `45` menit antar akun Threads) → kirim ke Buffer GraphQL API (`src/bufferClient.js`).
     - Sync status Buffer (`syncBufferStatuses`): memantau balik hingga status menjadi `SENT` (`PUBLISHED`) atau `ERROR` (`FAILED`).
   - Khusus project dari UI Admin (`@mijdigital.my`): setelah `PUBLISHED`, `projects.is_pushed` otomatis menjadi `1` (anti-dobel).

---

## 4. Struktur Direktori Aktual

```text
/root/marketing-mij/
├── .env                         # Token Buffer, Gemini API Key, Admin Password (gitignored)
├── data/                        # SQLite DB & uploaded project images (gitignored)
├── FACEBOOK_PAGE_PROMPT.md      # Prompt resmi Corporate Copywriter FB Page
├── MARKETING_PLAN_THREADS.md    # Blueprint strategi awal Threads
├── RANCANGAN_SISTEM.md          # Dokumen arsitektur aktual ini
└── src/
    ├── config.js                # Konfigurasi channel whitelist, kuota, & rules MYT
    ├── db.js                    # SQLite schema & migrasi otomatis
    ├── seoRealtime.js           # Google Suggest MY, DuckDuckGo AC, & Google Trends RSS
    ├── generator.js             # Planner harian & generator per platform
    ├── guardrails.js            # Penegak aturan kuota, jam aktif, karakter, & isolasi
    ├── bufferClient.js          # Buffer GraphQL client (Threads/FB/X + status sync)
    ├── server.js                # HTTP server port 3060 + daemon loop 60 detik
    └── ui.js                    # English Web Portal (Projects, Schedule, Analytics, Logs)
```
