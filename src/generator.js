import { getRealtimeSEOContext } from './seoRealtime.js';

const MAX_SEGMENT_CHARS = 280;

function trimPost(text) {
  const clean = String(text || '').trim();
  if (clean.length <= MAX_SEGMENT_CHARS) return clean;
  return clean.slice(0, MAX_SEGMENT_CHARS - 3).trim() + '...';
}

function cleanTopicTag(tag, fallback) {
  const clean = String(tag || '').replace(/^#/, '').trim();
  return clean ? clean.slice(0, 40) : fallback;
}

async function callGeminiRaw(apiKey, prompt) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.7,
        responseMimeType: 'application/json',
      },
    }),
  });
  if (!res.ok) {
    throw new Error(`Gemini HTTP ${res.status}`);
  }
  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  return JSON.parse(rawText);
}

async function callGemini(apiKey, prompt, fallbackTopic) {
  const parsed = await callGeminiRaw(apiKey, prompt);
  if (Array.isArray(parsed.posts) && parsed.posts.length === 3) {
    return {
      posts: parsed.posts.map(trimPost),
      topicTag: cleanTopicTag(parsed.topic, fallbackTopic),
    };
  }
  throw new Error('Format JSON Gemini tidak valid (wajib 3 bahagian)');
}

/**
 * TAHAP 1: AI merancang jadwal judul & tema harian sebelum membuat postingan,
 * mempertimbangkan postingan yang sudah ada (anti-ulang) dan data SEO real-time Malaysia.
 */
export async function planDailyThemes({ recentTitles = [], seoContext = {}, count = 2, fallbackTopics = [] }, geminiApiKey = '') {
  const kws = (seoContext.keywords || []).slice(0, 8).join(', ') || 'sistem booking, automasi bisnes, laman web custom';
  const trends = (seoContext.trendsMY || []).slice(0, 5).map((t) => t.title).join(', ') || '-';
  const historyText = recentTitles.length > 0 ? recentTitles.slice(0, 20).map((t, i) => `${i + 1}. ${t}`).join('\n') : 'Belum ada postingan sebelumnya.';

  if (geminiApiKey) {
    try {
      const prompt = `Anda adalah Ketua Strategi Konten untuk "Nota Bisnes" (@notabisnes_mij) di Malaysia.
TUGAS: Rancang tepat ${count} jadual JUDUL & TEMA HARIAN untuk hari ini sebelum penulis menghasilkan utas Threads.

PERTIMBANGAN WAJIB:
1. ELAKKAN PENGULANGAN: Jangan ulang atau buat judul/sudut pandang yang sama dengan senarai postingan yang sudah ada di bawah.
2. DATA MESIN SEO REAL-TIME MALAYSIA:
   - Kata kunci carian Google/Autocomplete Malaysia: [${kws}]
   - Topik trending Malaysia hari ini: [${trends}]
   Gunakan kata kunci SEO di atas secara natural untuk mencipta sudut pandang operasi bisnes Malaysia (klinik, hartanah, kereta sewa, agensi servis, UKM).

SENARAI POSTINGAN YANG SUDAH ADA (JANGAN ULANG):
${historyText}

Pulangkan JSON tepat dalam format:
{"plans": [{"title": "Judul ringkas & tajam", "theme": "Sudut pandang masalah operasi & penyelesaiannya", "seo_keywords": "1-2 kata kunci SEO yang dipilih"}]}`;

      const parsed = await callGeminiRaw(geminiApiKey, prompt);
      if (Array.isArray(parsed.plans) && parsed.plans.length > 0) {
        return parsed.plans.slice(0, count).map((p, idx) => ({
          title: String(p.title || '').trim(),
          theme: String(p.theme || '').trim(),
          seoKeywords: String(p.seo_keywords || '').trim(),
          modCta: idx % 2 === 0 ? 'DISKUSI' : 'RUJUKAN',
        })).filter((p) => p.title && p.theme);
      }
    } catch {
      // Fallback ke topik yang belum dipakai
    }
  }

  return fallbackTopics.slice(0, count).map((t, idx) => ({
    title: t.title,
    theme: t.angle,
    seoKeywords: (seoContext.keywords || []).slice(0, 2).join(', ') || 'automasi bisnes',
    modCta: idx % 2 === 0 ? 'DISKUSI' : 'RUJUKAN',
    topicId: t.id,
  }));
}

/**
 * Akun Utama (@mijdigital.my) — Copywriter & Brand Strategist rasmi MIJ Digital ENT.
 * Dilengkapi SEO Kata Kunci Manusiawi + Scroll-Stopper Hook + Topic Tag Threads.
 */
export async function generateMainProjectDraft(project, geminiApiKey = '') {
  const fallbackTopic = 'Sistem Perniagaan';
  const seo = await getRealtimeSEOContext('business_system', [
    `sistem ${project.client_type}`,
    'laman web custom',
  ]).catch(() => ({ keywords: [] }));
  const realtimeKwText = seo.keywords.length > 0
    ? seo.keywords.slice(0, 5).join(', ')
    : 'laman web custom, sistem perniagaan, website korporat Malaysia';

  if (geminiApiKey) {
    try {
      const prompt = `Anda adalah Copywriter & Brand Strategist rasmi untuk MIJ Digital ENT (mijdigital.my), sebuah agensi pembangunan laman web custom dan sistem perniagaan (Business Systems) di Malaysia.

IDENTITI & PERANAN AKAUN:
- Nama Akaun: @mijdigital.my (Akaun Brand Rasmi).
- Posisi: Agensi teknologi moden yang membina sistem dari sifar (custom code / mixed-mode AI-assisted development) tanpa menggunakan template WordPress yang berat dan lambat.
- Produk Utama:
  1. Personal Branding Website (RM999) - siap 3–7 hari.
  2. Corporate Branding Website (RM4,999) - siap 7–14 hari.
  3. Custom Business System (Harga Custom) - sistem tempahan (booking), CRM, POS, pengurusan klinik, hartanah, atau sewaan.
  *Semua pakej disertakan jaminan penyelenggaraan (maintenance) percuma 1 tahun dan bayaran fleksibel (50% deposit, 50% selepas siap).

GAYA BAHASA & SEO MANUSIAWI:
- Bahasa Melayu perniagaan Malaysia yang profesional, tegas, dan berwibawa (campuran istilah teknikal Bahasa Inggeris yang natural seperti custom code, conversion, speed, security, maintenance).
- Sisipkan 1–2 kata kunci carian organik Malaysia real-time berikut secara natural dan manusiawi (pilih yang paling sesuai, jangan dipaksa): [${realtimeKwText}].
- DILARANG menggunakan bahasa pasar/singkatan chat (seperti yg, dgn, sy, xde, korang). Gunakan "anda", "kami", "perniagaan", "laman web".
- Nada bersifat consultative dan berautoriti—bukan terdesak mencari pelanggan.

FORMULA VIRAL THREADS & STRUKTUR (WAJIB PATUH):
Tulis tepat 3 bahagian pendek (MAKSIMUM 280 AKSARA setiap bahagian):
- Post 1 (Scroll-Stopper Hook, TANPA URL & TANPA CTA): Mulakan baris pertama dengan kontras tajam atau realitas kos/kelajuan industri yang menghentikan scroll berdasarkan masalah projek ini. JANGAN tulis ayat ajakan seperti "Teruskan membaca" atau "Baca seterusnya".
- Post 2 (Bukti Teknikal): Penjelasan ringkas bagaimana pendekatan custom code MIJ Digital menyelesaikan projek ini dengan lebih selamat, laju, dan kalis masa depan berbanding template biasa.
- Post 3 (Arahan ke Pinned Profile): Tutup dengan kenyataan ringkas dan berwibawa yang mengarahkan pembaca menyemak butiran lanjut, nombor WhatsApp rasmi, dan laman web di pinned post profil ini.

BATASAN KETAT:
1. JANGAN sesekali menyebut identiti peribadi pemilik (owner) atau latar belakang akademiknya.
2. JANGAN menjanjikan kalkulator percuma atau alat audit automatik.
3. JANGAN letakkan pautan (URL) atau nombor telefon terus dalam teks. Arahkan hanya ke pinned post profil ini pada Post 3.
4. Tiada hashtag dan maksimum 1-2 emoji profesional jika perlu.
5. Sertakan 1 Topic Tag Threads rasmi (1–3 kata tanpa #) dalam medan "topic" (contoh: "Laman Web Custom" atau "Sistem Perniagaan").

Data Projek:
- Nama Projek: ${project.name}
- Jenis Klien: ${project.client_type}
- Masalah Asal: ${project.problem_solved}
- Solusi Dibina: ${project.solution_summary}
- Impak/Hasil: ${project.result_metric || 'Aliran kerja lebih pantas dan tersusun'}

Pulangkan JSON tepat tanpa kata pengantar: {"topic": "Topic Tag", "posts": ["post 1", "post 2", "post 3"]}`;
      return await callGemini(geminiApiKey, prompt, fallbackTopic);
    } catch {
      // Fallback ke template patuh aturan
    }
  }

  return {
    topicTag: fallbackTopic,
    posts: [
      trimPost(
        `Website ${project.client_type} yang lambat bukan sekadar isu teknikal—ia menolak pelanggan terus ke pesaing. Banyak syarikat masih terperangkap dengan ${project.problem_solved.toLowerCase()}.`
      ),
      trimPost(
        `Untuk ${project.name}, kami membina laman web custom & sistem perniagaan dari sifar: ${project.solution_summary}. Tanpa template berat, lebih selamat, laju, dan jaminan maintenance 1 tahun.`
      ),
      trimPost(
        `Standard digital hari ini menuntut kelajuan dan kebolehpercayaan. Butiran pakej, portofolio, nombor WhatsApp rasmi, dan laman web kami boleh disemak di pinned post profil ini.`
      ),
    ],
  };
}

/**
 * Akun Second (@notabisnis_mij) — Editor Utama "Nota Bisnes".
 * Dilengkapi SEO Kata Kunci Manusiawi + Scroll-Stopper Hook + Reply-Bait Ringan + Topic Tag Threads.
 */
export async function generateSecondTopicDraft(topic, geminiApiKey = '', modCta = 'DISKUSI') {
  const activeMode = modCta === 'RUJUKAN' ? 'RUJUKAN' : 'DISKUSI';
  const fallbackTopic = 'Bisnes Malaysia';
  const seo = await getRealtimeSEOContext(topic.pillar || 'default').catch(() => ({ keywords: [] }));
  const realtimeKwText = seo.keywords.length > 0
    ? seo.keywords.slice(0, 5).join(', ')
    : 'automasi bisnes, sistem booking, sistem klinik, pengurusan pelanggan';

  if (geminiApiKey) {
    try {
      const prompt = `Anda adalah Editor Utama untuk "Nota Bisnes" (@notabisnes.my), sebuah akaun media bebas di Threads yang berkongsi strategi kecekapan operasi, automasi, dan sistem digital untuk pemilik bisnes di Malaysia.

IDENTITI & SASARAN:
- Nama Akaun: Nota Bisnes (@notabisnes.my).
- Pembaca Utama: Pemilik klinik, ejen hartanah, pengusaha kereta sewa, agensi servis, dan pengasas UKM di Malaysia.
- Peranan: Pemerhati & penganalisis operasi bisnes (bukan jurujual). Membantu pemilik bisnes melihat kerugian masa dan wang akibat sistem manual.

GAYA BAHASA & SEO MANUSIAWI:
- Bahasa Melayu bisnes Malaysia yang bersih, padat, dan matang (gaya newsletter bisnes moden).
- Sisipkan 1–2 kata kunci carian Google Malaysia real-time berikut secara natural dan manusiawi (pilih yang paling relevan, jangan kelihatan seperti spam SEO): [${realtimeKwText}].
- Gunakan kata ganti "anda" atau "pemilik bisnes".
- DILARANG menggunakan singkatan chat tidak rasmi (seperti yg, dgn, sy, xde, korang).
- Format 100% teks: perenggan pendek (1–2 ayat per perenggan), tiada hashtag, dan maksimum 1 emoji (👇 atau 🧵) hanya di akhir Post 1 jika perlu.

FORMULA VIRAL & POLA STRUKTUR UTAS (WAJIB PATUH):
Hasilkan tepat 3 bahagian (Post 1, Post 2, Post 3) dengan panjang MAKSIMUM 280 AKSARA setiap bahagian:

[POST 1 — SCROLL-STOPPER HOOK & KESAN (TANPA CTA)]
- Baris 1: Buka dengan kontras tajam atau angka kerugian masa/kos yang menghentikan scroll mengenai satu tabiat operasi manual pemilik bisnes di Malaysia.
- Baris 2: Nyatakan kesan terus kepada kerugian masa, pelanggan lari, atau kos tersembunyi. DILARANG menulis ayat ajakan seperti "Teruskan membaca", "Baca sambungan", atau "Klik sini".

[POST 2 — 3 PUNCA KEBOCORAN]
- Senaraikan tepat 3 poin bernombor (1, 2, 3) yang menjelaskan bagaimana masalah di Post 1 berlaku dalam operasi harian secara ringkas dan tajam.

[POST 3 — PENYELESAIAN & PENUTUP TERKAWAL]
- Berikan 1 prinsip penyelesaian digital yang praktikal (tanpa bahasa menjual).
- Ikuti arahan parameter [MOD_CTA = ${activeMode}]:
  * Jika [MOD_CTA = DISKUSI]: Tutup dengan satu soalan pendek yang sangat mudah dijawab (1–5 perkataan atau pilihan A/B) untuk memancing reply velocity tinggi daripada pemilik bisnes (tanpa sebut mana-mana jenama/link).
  * Jika [MOD_CTA = RUJUKAN]: Tutup dengan arahan ringkas agar menyemak nombor WhatsApp dan laman web rasmi di pinned post profil ini sebagai rujukan (JANGAN tulis URL atau nombor telefon secara langsung dalam teks).

BATASAN KETAT:
1. JANGAN sesekali menyebut identiti peribadi pemilik (owner) atau menjanjikan kalkulator/alat audit percuma.
2. JANGAN guna ayat promosi terdesak seperti "Jom tempah sekarang" atau "Hubungi kami".
3. Sertakan 1 Topic Tag Threads rasmi (1–3 kata tanpa #) dalam medan "topic" (contoh: "Bisnes Malaysia" atau "Automasi Bisnes").
4. Keluarkan output terus dalam format JSON tanpa kata pengantar.

Topik: ${topic.title}
Sudut Pandang: ${topic.angle}
[MOD_CTA]: ${activeMode}

Pulangkan JSON tepat: {"topic": "Topic Tag", "posts": ["post 1", "post 2", "post 3"]}`;
      return await callGemini(geminiApiKey, prompt, fallbackTopic);
    } catch {
      // Fallback ke template patuh aturan
    }
  }

  const closing =
    activeMode === 'RUJUKAN'
      ? 'Untuk rujukan pembinaan sistem custom, nombor WhatsApp dan laman web boleh disemak di pinned post profil ini.'
      : 'Di bisnes anda sekarang, kerja manual mana yang paling kerap makan masa staf: rekod atau susulan WhatsApp?';

  return {
    topicTag: fallbackTopic,
    posts: [
      trimPost(
        `Ramai pemilik bisnes di Malaysia hilang 10–15 jam seminggu hanya kerana ${topic.title.toLowerCase()}.\n\nKos tersembunyinya membuatkan pelanggan beralih kepada pesaing yang lebih pantas.`
      ),
      trimPost(
        `1. Respons lambat menyebabkan prospek terus mencari alternatif lain.\n2. Rekod manual mudah bertindih dan sukar diaudit.\n3. ${topic.angle.slice(0, 110)}`
      ),
      trimPost(
        `Prinsipnya jelas: automasi bisnes dan sistem booking berpusat membebaskan masa staf untuk kerja bernilai tinggi.\n\n${closing}`
      ),
    ],
  };
}
