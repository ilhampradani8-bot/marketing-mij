# Rancangan Teknis Sistem Otomasi Marketing — MIJ Digital (2 Akun Threads)

Dokumen ini menjabarkan arsitektur teknis, alur data, aturan penjadwalan (*rate-limit & jitter*), dan integrasi API untuk menjalankan pemasaran semi-otomatis pada **2 akun Threads saja** menggunakan **Buffer GraphQL API**.

---

## 1. Ruang Lingkup & Target Channel

Sistem hanya mengelola **2 channel Threads** di organisasi Buffer `69ec806c98da3108b896ca74`:

| Peran | Handle Threads | Buffer Channel ID | Jadwal & Kuota |
| :--- | :--- | :--- | :--- |
| **Akun Utama (Authority)** | `@mijdigital.my` | `6b114d1d8541f09ecb2e2953` | **3x / minggu** (Senin, Rabu, Jumat), **Wajib Berwibawa**, Teks + Foto Project (dari Admin Panel), **tanpa hard-selling** |
| **Akun Second (Promo & Edukasi)** | `@notabisnis_mij` | `6b11518a8541f09ecb2e6038` | **2–3x / hari** (Senin–Minggu), **Promosi Aktif + Edukasi**, 100% Text-Only dengan jeda acak (*jitter*) |

> **Catatan:** Channel lain yang terdaftar di akun Buffer (seperti `@ilhampradani_` Twitter/X) **diabaikan/diblokir di konfigurasi** agar tidak ikut ter-posting.

---

## 2. Arsitektur Pipeline Sistem

```text
[1a. Bank Topik] ─────────┐
                           ├──(06:00)──▶ [2. AI Generator (Gemini)] ──▶ [3. Antrian Konten (DRAFT)]
[1b. Admin Panel / Project]┘                                                      │
     (Data + Foto Project)                                        (08:00 Kurasi Operator: 10 menit)
                                                                                  ▼
[5. Buffer GraphQL API] ◀──────────────(Worker + Random Jitter)────── [4. Status: APPROVED]
         │
         ├──▶ @mijdigital.my (Senin/Rabu/Jumat — Teks + Foto Project)
         └──▶ @notabisnis_mij (2-3x/hari di jam acak — 100% Teks)
```

### Komponen Sistem
1. **Sumber Konten (2 Jalur Input)**
   - **Bank Topik (`@notabisnis_mij`):** Daftar topik masalah bisnis & edukasi untuk akun second (100% teks).
   - **Admin Panel / Project Database (`@mijdigital.my`):** Saat ada project baru/selesai di Admin, sistem mengambil data project (`nama_project`, `kategori`, `masalah_klien`, `solusi_fitur`, `hasil`, `image_urls[]`) sebagai bahan studi kasus + lampiran foto.
2. **Otak Penulis Konten (AI Generator & Persona)**
   - Menggunakan **Google Gemini API** dengan pemisahan *system prompt* yang tegas untuk masing-masing akun:
     - **`@mijdigital.my` (Berwibawa / Brand Authority):** Sudut pandang `"Kami"`, bahasa korporat modern, fokus studi kasus & bukti project dari Admin + lampiran foto/screenshot. Dilarang nada jualan agresif/murahan.
     - **`@notabisnis_mij` (Promosi Aktif & Edukasi):** Sudut pandang `"Saya" / Praktisi`, bahasa komunikatif & persuasif ala bisnis Malaysia, 100% teks (*Hook → Edukasi/Masalah → CTA Aktif* ke *micro-tools* atau layanan MIJ Digital).
3. **Penyimpanan & Kontrol Antrian (`DRAFT → APPROVED → PUBLISHED`)**
   - Setiap item antrian menyimpan: `id`, `target_account` (`main` | `second`), `channel_id`, `source_type` (`topic` | `project`), `project_id` (opsional), `media_urls[]` (opsional, khusus akun utama — harus URL HTTPS publik seperti Cloudflare R2 / domain Admin), `posts[]` (isi teks), `status` (`DRAFT`, `APPROVED`, `SCHEDULED`, `PUBLISHED`, `FAILED`), `scheduled_at`, `published_at`, dan `buffer_post_id`.
4. **Penjadwal & Anti-Spam Guard (`Scheduler + Jitter Worker`)**
   - Menjalankan generator otomatis setiap pagi (misal `06:00 MYT/WIB`).
   - Mengecek item berstatus `APPROVED` dan memastikannya lolos **aturan keamanan** sebelum dikirim ke Buffer.
5. **Penghubung Sosmed Resmi (`Buffer GraphQL Client`)**
   - Endpoint: `POST https://api.buffer.com`
   - Header: `Authorization: Bearer $BUFFER_API_TOKEN` (tersimpan di `.env`).
   - Mendukung pengiriman teks saja (`@notabisnis_mij`) maupun teks + lampiran foto URL publik (`@mijdigital.my`).

---

## 3. Aturan Sistem & Guardrails (Wajib Ditegakkan di Kode)

Aturan berikut harus di-enforce secara programatik di dalam worker/publisher, bukan sekadar catatan manual:

1. **Mode Eksekusi per Akun:**
   - **`@notabisnis_mij` (100% Otomatis):** Generator pagi langsung memasukkan antrian sebagai `APPROVED` dengan jadwal *random jitter* di dalam jendela aktif, lalu worker otomatis mem-publish ke Buffer.
   - **`@mijdigital.my` (Semi-Otomatis Berbasis List Project):** Hanya mengambil project berstatus **Belum di-Push** (`is_pushed = 0`) menjadi `DRAFT` untuk review/Approve operator. Setelah tayang (`PUBLISHED`), project otomatis ditandai **Sudah di-Push** (`is_pushed = 1`) agar tidak dijadwalkan ulang secara otomatis.
2. **Strict Channel Whitelist:**
   - Hanya menerima `6b114d1d8541f09ecb2e2953` (`@mijdigital.my`) dan `6b11518a8541f09ecb2e6038` (`@notabisnis_mij`). Request ke channel ID lain wajib ditolak (*reject*).
3. **Kuota Harian & Mingguan Keras (Hard Cap):**
   - `@mijdigital.my`: Maksimal **1 post/hari**, dan hanya diizinkan pada hari **Senin, Rabu, Jumat**.
   - `@notabisnis_mij`: Maksimal **3 post/hari** (disarankan 2–3x/hari).
4. **Jeda Minimal & Random Jitter (Anti-Robotic Cadence):**
   - Dilarang keras posting tiap 1 jam atau pada menit yang seragam (misal `09:00`, `12:00`, `15:00`).
   - **Minimum gap** antar postingan pada akun yang sama: **minimal 3 jam (180 menit)**.
   - **Jendela waktu tayang (`Active Window`):** `08:30 – 21:30` waktu Malaysia (MYT / `Asia/Kuala_Lumpur`).
   - **Random Jitter:** Setiap slot waktu ditambah/dikurangi acak `15–75 menit` (contoh hasil jam tayang: `09:14`, `13:37`, `20:19`).
5. **Aturan Isolasi 2 Akun:**
   - Tidak ada modul auto-like, auto-repost, atau saling balas antar `@mijdigital.my` dan `@notabisnis_mij`.
   - Jarak waktu posting antara `@mijdigital.my` dan `@notabisnis_mij` di hari yang sama sebaiknya diberi selisih minimal **45–60 menit** agar tidak terlihat sinkron.
6. **Batas Panjang Teks & Validasi Media Threads:**
   - Maksimal **500 karakter per post** sesuai batas karakter Threads API. Jika utas terdiri dari beberapa post, setiap segmen divalidasi panjangnya sebelum dikirim.
   - Untuk postingan `@mijdigital.my` yang melampirkan foto project (`media_urls[]`), URL wajib berupa **HTTPS publik** (misalnya dari storage Admin / Cloudflare R2) agar dapat diambil langsung oleh Buffer API.

---

## 4. Siklus Kerja Harian (10 Menit Operator)

1. **`06:00` — Auto-Generate Drafts:**
   - Skrip mengambil topik dari bank topik (1 topik untuk `@mijdigital.my` jika hari Senin/Rabu/Jumat, dan 2–3 topik untuk `@notabisnis_mij`).
   - Gemini API menghasilkan draf utas dan menyimpannya dengan status `DRAFT`.
2. **`08:00` — Kurasi Operator (10 Menit):**
   - Operator meninjau draf, mengedit diksi bila perlu, lalu mengubah status menjadi `APPROVED`.
3. **`08:30 – 21:30` — Eksekusi Berjeda Acak:**
   - Worker menghitung jam tayang acak (*jitter*), mengecek kuota & *minimum gap*, lalu mengirim ke Buffer GraphQL API (`PUBLISHED`) atau menjadwalkannya di Buffer (`SCHEDULED`).
4. **Penanganan Komentar Kata Kunci (Tahap Lanjutan):**
   - Pembaca yang membalas kata kunci (misal `KIRA`, `SEMAK`, `SKOR`) diarahkan ke tautan *micro-tool* terkait di `mijdigital.my` (manual ringan atau via webhook/otomasi balasan resmi jika tersedia).

---

## 5. Rencana Struktur Implementasi di `/root/marketing-mij`

Jika sistem siap dibangun, struktur direktori yang disarankan adalah:

```text
/root/marketing-mij/
├── .env                         # Token Buffer, Gemini API Key, Konfigurasi Channel
├── .gitignore
├── MARKETING_PLAN_THREADS.md    # Blueprint strategi bisnis & konten (2 akun Threads)
├── RANCANGAN_SISTEM.md          # Dokumen arsitektur teknis & aturan sistem ini
├── data/
│   ├── topics.json              # Bank topik (Personal, Corporate, Business System)
│   └── queue.json               # Antrian konten (DRAFT -> APPROVED -> PUBLISHED)
└── src/
    ├── bufferClient.js / .py    # Wrapper Buffer GraphQL API + whitelist 2 channel
    ├── generator.js / .py       # Generator draf AI (Gemini) sesuai tone akun
    ├── scheduler.js / .py       # Penegak aturan kuota, active window, & random jitter
    └── cli.js / .py             # Tool ringkas operator (list, review, approve, publish)
```
