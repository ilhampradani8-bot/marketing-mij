# Strategic Marketing & Automation Blueprint — MIJ Digital (Threads-Only)

> **Target Aset:** `mijdigital.my`  
> **Operasional:** 1 Solo Operator (10–15 menit/hari)  
> **Platform Aktif:** **Eksklusif 2 Akun Threads** (`@mijdigital.my` & `@notabisnis_mij`)  
> **Format Konten:** Akun Utama = Text + Foto/Screenshot Project (dari Admin) | Akun Second = 100% Text-Only  
> **Konektor Publikasi:** Buffer GraphQL API (`https://api.buffer.com`)

---

## 01. Maksud & Filosofi Utama

Dokumen ini adalah panduan operasional pemasaran modern untuk **MIJ Digital ENT (`mijdigital.my`)** — penyedia jasa pembuatan website custom dan sistem bisnis di pasar Malaysia. Strategi ini menggantikan metode lama berbasis *spam posting* (seperti tembak posting tiap 1 jam yang berisiko *shadowban* / *banned*) menjadi mesin *inbound marketing* yang aman, elegan, dan bisa dijalankan oleh 1 orang.

### Inti Perubahan Strategi: Dari *Spamming* ke *Value-First Funnel*
1. **Membuktikan Kualitas Sebelum Menjual:** Calon pembeli jasa website (dokter, agen properti, pemilik klinik/UKM) tidak membeli janji lewat brosur. Mereka percaya saat mencoba langsung alat bantu gratis (*micro-tools*) di `mijdigital.my` yang cepat, rapi, dan fungsional.
2. **Pemisahan Peran (Trust Anchor vs. Mesin Trafik):** Profil pemilik (*owner*) dijaga di website utama sebagai jangkar kredibilitas akhir, sedangkan distribusi konten harian dijalankan oleh brand utama (`@mijdigital.my`) dan akun kurator edukasi pendamping (`@notabisnis_mij`).
3. **100% Tulisan (Text-Only) & Otomasi Manusiawi:** Mengandalkan utas/tulisan edukatif di Threads tanpa biaya desain grafis/foto berbayar, dipadukan dengan otomasi berjeda acak (*random jitter*) dan persetujuan manusia (*Human-in-the-Loop*) sekitar 10 menit per hari.

---

## 02. Aturan Main & Batasan Sistem (Blueprint Rules)

Seluruh eksekusi teknis dan pembuatan konten wajib mematuhi enam aturan dasar berikut:

| Parameter | Aturan & Batasan Wajib | Tujuan Strategis |
| :--- | :--- | :--- |
| **Identitas Owner** | Owner tidak tampil berjualan di media sosial. Profil owner hanya hadir di website `mijdigital.my`. | Menjaga wibawa dan keamanan reputasi pribadi owner sebagai *trust anchor*. |
| **Identitas Brand** | `mijdigital.my` tampil sebagai agensi teknologi profesional dengan bahasa korporat modern. | Membangun kepercayaan klien B2B dan profesional di Malaysia. |
| **Kapasitas SDM** | Dikelola 1 orang operator dengan batas kerja manual **10–15 menit/hari**. | Mencegah *burnout* dan menjaga konsistensi harian. |
| **Aset Konten** | **Akun Utama (`@mijdigital.my`):** Teks + foto/screenshot project nyata (diambil dari data Admin Panel saat ada project).<br>**Akun Second (`@notabisnis_mij`):** 100% tulisan (*text-only*) + *micro-tools* `mijdigital.my`. | Menjaga bukti visual (*proof-of-work*) di akun utama tanpa membebani mesin trafik harian. |
| **Keamanan Akun** | **Dilarang posting per 1 jam.** Wajib lewat API resmi (Buffer), maksimal **2–3x/hari** di jam acak (*jitter*). | Menghindari deteksi pola robot (*robotic cadence*) dan *banned* berantai. |
| **Kontrol Kualitas** | **Akun Second (`@notabisnis_mij`):** **100% Otomatis** (auto-generate, auto-jadwal *jitter*, & auto-publish harian).<br>**Akun Utama (`@mijdigital.my`):** **Semi-Otomatis** khusus dari List Project (project *Belum di-Push* dijadwalkan sebagai `DRAFT` untuk direview; project *Sudah di-Push* ditandai selesai). | Menjaga efisiensi penuh di mesin trafik harian sekaligus menjaga wibawa akun utama. |

---

## 03. Keselarasan Produk `mijdigital.my` dengan Funnel Konversi

Setiap tulisan tidak langsung memaksa pembaca membeli paket, melainkan mengarahkan mereka ke *micro-tool* gratis yang relevan:

| Paket Produk MIJ Digital | Target Audiens Utama | Sudut Pandang Konten Teks | Micro-Tool Umpan |
| :--- | :--- | :--- | :--- |
| **Personal Branding** (`RM999`) | Konsultan, Dokter, Agen Properti, Dosen, Profesional | Pentingnya kredibilitas digital saat nama profesional dicari klien di Google. | Kuis & Skor Kesiapan Profil Digital (`mijdigital.my/skor`) |
| **Corporate Branding** (`RM4,999`) | UKM mapan, Klinik, Agensi, Perusahaan lokal Malaysia | Kerugian kehilangan tender/klien besar akibat web lambat dan template lama. | Website & SEO Speed Checker Sederhana (`mijdigital.my/semak`) |
| **Business System** (`Custom`) | Klinik, Rental Mobil, Agensi Properti, Bisnis Operasional | Kebocoran biaya & waktu akibat *booking* dan rekod pelanggan manual via WhatsApp. | Kalkulator Kos & ROI Sistem Bisnis (`mijdigital.my/kira`) |

---

## 04. Arsitektur 2 Akun Threads (Hub & Spoke)

Sistem ini **hanya menggunakan 2 akun Threads** yang sudah terhubung di Buffer (channel non-Threads seperti Twitter/X tidak digunakan):

### 4.1 Pembagian Peran 2 Akun (Tegas & Terpisah)
1. **Lapisan 1 — Akun Utama Resmi (`@mijdigital.my`) — Otoritas & Berwibawa**
   - **Buffer Channel ID:** `6b114d1d8541f09ecb2e2953`
   - **Peran:** Kantor pusat digital & simbol wibawa agensi (*Brand Authority*).
   - **Frekuensi:** **3x seminggu** (Senin, Rabu, Jumat).
   - **Aturan Tegas:** **Wajib berwibawa, eksklusif, dan berkelas korporat.** Dilarang melakukan promosi murahan, spam, atau *hard-selling* harian.
   - **Format & Sumber Konten:** **Teks + Foto/Screenshot Project.** Saat ada project baru/selesai di **Admin Panel**, sistem mengambil data & foto project tersebut untuk disusun menjadi studi kasus berwibawa, *proof-of-work*, pencapaian teknis, atau rilis *micro-tool* resmi.
   - **Gaya Bahasa:** Sudut pandang **"Kami"**, tegas, ringkas, profesional (Bahasa Melayu/Inggris korporat Malaysia).

2. **Lapisan 2 — Akun Second (`@notabisnis_mij`) — Mesin Promosi Aktif & Edukasi**
   - **Buffer Channel ID:** `6b11518a8541f09ecb2e6038`
   - **Peran:** Ujung tombak trafik, edukasi pasar, dan **promosi aktif harian** (*Growth & Funnel Engine*).
   - **Frekuensi:** **2–3x sehari** di jam acak (*random jitter*).
   - **Format & Sumber Konten:** **100% Text-Only** dari Bank Topik. Aktif membongkar kerugian bisnis manual di Malaysia dan mendorong audiens masuk ke *micro-tools* (`mijdigital.my/kira`, `/semak`, `/skor`) maupun solusi jasa MIJ Digital.
   - **Gaya Bahasa:** Sudut pandang **"Saya" / Praktisi**, komunikatif, tajam, persuasif, dan aktif mengajak audiens bertindak (*CTA* jelas).

### 4.2 Aturan Isolasi Keamanan (Anti-Ban)
- Akun kurator (`@notabisnis_mij`) menggunakan identitas terpisah dari akun utama.
- **Dilarang** melakukan interaksi berulang secara otomatis (*auto-like*, *auto-repost*, *auto-reply* saling balas) antara `@notabisnis_mij` dan `@mijdigital.my` agar tidak terbaca sebagai jaringan bot (*coordinated inauthentic behavior*).
- **Dilarang** menaruh link eksternal di setiap postingan secara berturut-turut pada masa awal (*warm-up*); gunakan variasi *soft-CTA* (misalnya arahkan ke bio atau komentar kata kunci).

---

## 05. Standar Profil, Bio & Format Utas Teks

### Profil Akun Utama (`@mijdigital.my`)
- **Display Name:** `MIJ Digital | Web & Business Systems`
- **Bio:** `Custom Web & Business Systems for Malaysian Brands. No bloated templates. Built for speed, security & scale. Kira kos & ROI sistem anda 👇`
- **Link Bio:** `https://mijdigital.my`
- **Pinned Post:** `Kami membina laman web & sistem perniagaan custom dari sifar—tanpa template berat. Siap dalam 3–14 hari dengan jaminan penyelenggaraan 1 tahun. Semak pakej & prototaip kami di mijdigital.my.`

### Profil Akun Second / Kurator (`@notabisnis_mij`)
- **Display Name:** `Nota Bisnes Digital MY`
- **Bio:** `Bedah sistem, automasi & strategi digital untuk pemilik bisnes Malaysia. Kurangkan kerja manual, tingkatkan untung. Alat audit & kalkulator percuma 👇`
- **Link Bio:** `https://mijdigital.my/kira`
- **Pinned Post:** `Ramai pemilik bisnes di Malaysia rugi ribuan ringgit setiap bulan bukan sebab tiada pelanggan, tapi sebab sistem pengurusan masih manual. Ikuti akaun ini untuk tip automasi harian & alat audit percuma.`

### Contoh Struktur Utas Teks (3 Post Pendek, Tanpa Gambar)
- **Post 1 (Hook Masalah):**  
  `Ramai pemilik klinik dan bisnes servis di Malaysia masih urus booking pelanggan guna WhatsApp manual satu per satu. Nampak macam jimat kos, tapi sebenarnya ada 3 kebocoran besar yang ramai tak perasan setiap bulan.`
- **Post 2 (Poin Edukasi):**  
  `1. Lambat balas = pelanggan lari ke pesaing. 2. Rekod slot masa bertindih kerana mesej tenggelam. 3. Data pelanggan tersimpan di telefon peribadi staf, bukan aset syarikat.`
- **Post 3 (Soft-CTA ke Micro-Tool):**  
  `Kalau nak tahu anggaran berapa RM kerugian bisnes anda sebab proses manual ni, saya ada jumpa kalkulator percuma dari tim MIJ Digital untuk kira kos & ROI sistem. Komen 'KIRA' di bawah atau klik pautan di bio.`

---

## 06. Roadmap Implementasi 14 Hari Pertama

| Hari | Fokus Pengerjaan | Target Output Selesai |
| :--- | :--- | :--- |
| **Hari 1–2** | Pembangunan Micro-Tool Utama | Halaman `mijdigital.my/kira` (Kalkulator Kos & ROI) online & terhubung ke WhatsApp. |
| **Hari 3–4** | Penyiapan 2 Akun Threads | Profil `@mijdigital.my` & `@notabisnis_mij` dirapikan (Bio, Link, Pinned Post). |
| **Hari 5–7** | Warm-Up Manual Akun | Posting manual 1–2 teks singkat/hari & interaksi natural tanpa link eksternal. |
| **Hari 8–10** | Perakitan Mesin Otomasi | Generator AI + Antrian Draft/Approve + Publisher Buffer GraphQL API + Random Jitter aktif. |
| **Hari 11–14** | Operasional Penuh & Evaluasi | Rutinitas 10 menit/hari berjalan; pantau klik ke *micro-tool* & chat WhatsApp masuk. |
