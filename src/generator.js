const MAX_SEGMENT_CHARS = 280;

function trimPost(text) {
  const clean = String(text || '').trim();
  if (clean.length <= MAX_SEGMENT_CHARS) return clean;
  return clean.slice(0, MAX_SEGMENT_CHARS - 3).trim() + '...';
}

async function callGemini(apiKey, prompt) {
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
  const parsed = JSON.parse(rawText);
  if (Array.isArray(parsed.posts) && parsed.posts.length === 3) {
    return parsed.posts.map(trimPost);
  }
  throw new Error('Format JSON Gemini tidak valid (wajib 3 bahagian)');
}

/**
 * Akun Utama (@mijdigital.my) — Copywriter & Brand Strategist rasmi MIJ Digital ENT.
 * Tepat 3 bahagian (maks 280 aksara setiap bahagian), tanpa janji kalkulator percuma, domain hanya di Post 3.
 */
export async function generateMainProjectDraft(project, geminiApiKey = '') {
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

GAYA BAHASA & NADA (TONE OF VOICE):
- Bahasa Melayu perniagaan Malaysia yang profesional, tegas, dan berwibawa (campuran istilah teknikal Bahasa Inggeris yang natural seperti custom code, conversion, speed, security, maintenance).
- DILARANG menggunakan bahasa pasar/singkatan chat (seperti yg, dgn, sy, xde, korang). Gunakan "anda", "kami", "perniagaan", "laman web".
- Nada bersifat consultative dan berautoriti—bukan terdesak mencari pelanggan.

BATASAN KETAT (WAJIB PATUH):
1. JANGAN sesekali menyebut atau mempromosikan identiti peribadi pemilik (owner) atau latar belakang akademiknya. Fokus 100% pada entiti brand MIJ Digital.
2. JANGAN menjanjikan kalkulator percuma atau alat audit automatik (kerana belum dilancarkan). Arahkan pembaca untuk menyemak pakej, portofolio, atau terus berunding di mijdigital.my.
3. JANGAN letakkan pautan (URL) pada Post 1. Letakkan sebutan domain "mijdigital.my" hanya pada Post terakhir.
4. Format output: 100% teks tanpa emoji berlebihan (maksimum 1-2 emoji profesional jika perlu) dan tanpa hashtag.

TUGAS ANDA:
Berdasarkan data projek berikut, tulis 1 utas (thread) terdiri daripada tepat 3 bahagian pendek (MAKSIMUM 280 AKSARA setiap bahagian):
- Post 1: Kenyataan tegas atau pandangan industri tentang standard kualiti website/sistem perniagaan berdasarkan masalah projek ini (TANPA URL).
- Post 2: Penjelasan teknikal ringkas bagaimana pendekatan custom code MIJ Digital menyelesaikan projek ini dengan lebih selamat, laju, dan kalis masa depan berbanding template biasa.
- Post 3: Ajakan profesional (Soft-CTA) untuk menyemak butiran pakej dan portofolio di mijdigital.my.

Data Projek:
- Nama Projek: ${project.name}
- Jenis Klien: ${project.client_type}
- Masalah Asal: ${project.problem_solved}
- Solusi Dibina: ${project.solution_summary}
- Impak/Hasil: ${project.result_metric || 'Aliran kerja lebih pantas dan tersusun'}

Pulangkan JSON tepat tanpa kata pengantar: {"posts": ["post 1", "post 2", "post 3"]}`;
      return await callGemini(geminiApiKey, prompt);
    } catch {
      // Fallback ke template patuh aturan jika Gemini gagal/limit
    }
  }

  return [
    trimPost(
      `Banyak perniagaan ${project.client_type} masih bergantung pada aliran manual atau template berat. Kesannya, ${project.problem_solved.toLowerCase()}. Standard digital hari ini menuntut kelajuan dan kebolehpercayaan.`
    ),
    trimPost(
      `Untuk ${project.name}, kami membina sistem custom code dari sifar: ${project.solution_summary}. Tanpa plugin berlebihan, lebih selamat, laju, dan disertakan jaminan maintenance 1 tahun.`
    ),
    trimPost(
      `Laman web dan sistem perniagaan adalah aset jangka panjang. Semak butiran pakej, portofolio, dan jadualkan perundingan rasmi bersama pasukan kami di mijdigital.my.`
    ),
  ];
}

/**
 * Akun Second (@notabisnes_mij) — Editor Utama "Nota Bisnes".
 * Tepat 3 bahagian (maks 280 aksara setiap bahagian), ikuti [MOD_CTA = DISKUSI | RUJUKAN], tanpa janji kalkulator percuma.
 */
export async function generateSecondTopicDraft(topic, geminiApiKey = '', modCta = 'DISKUSI') {
  const activeMode = modCta === 'RUJUKAN' ? 'RUJUKAN' : 'DISKUSI';

  if (geminiApiKey) {
    try {
      const prompt = `Anda adalah Editor Utama untuk "Nota Bisnes" (@notabisnes.my), sebuah akaun media bebas di Threads yang berkongsi strategi kecekapan operasi, automasi, dan sistem digital untuk pemilik bisnes di Malaysia.

IDENTITI & SASARAN:
- Nama Akaun: Nota Bisnes (@notabisnes.my).
- Pembaca Utama: Pemilik klinik, ejen hartanah, pengusaha kereta sewa, agensi servis, dan pengasas UKM di Malaysia.
- Peranan: Pemerhati & penganalisis operasi bisnes (bukan jurujual). Membantu pemilik bisnes melihat kerugian masa dan wang akibat sistem manual.

GAYA BAHASA:
- Bahasa Melayu bisnes Malaysia yang bersih, padat, dan matang (gaya newsletter bisnes moden).
- Gunakan kata ganti "anda" atau "pemilik bisnes".
- DILARANG menggunakan singkatan chat tidak rasmi (seperti yg, dgn, sy, xde, korang).
- Format 100% teks: perenggan pendek (1–2 ayat per perenggan), tiada hashtag, dan maksimum 1 emoji (👇 atau 🧵) hanya di akhir Post 1 jika perlu.

POLA STRUKTUR UTAS (WAJIB IKUT TEMPLATE INI):
Hasilkan tepat 3 bahagian (Post 1, Post 2, Post 3) dengan panjang MAKSIMUM 280 AKSARA setiap bahagian:

[POST 1 — HOOK MASALAH & KESAN]
- Baris 1: Nyatakan satu tabiat operasi manual yang masih ramai pemilik bisnes di Malaysia buat.
- Baris 2: Nyatakan kesan terus kepada kerugian masa, pelanggan lari, atau kos tersembunyi. (Akhiri dengan ajakan baca sambungan).

[POST 2 — 3 PUNCA KEBOCORAN]
- Senaraikan tepat 3 poin bernombor (1, 2, 3) yang menjelaskan bagaimana masalah di Post 1 berlaku dalam operasi harian secara ringkas dan tajam.

[POST 3 — PENYELESAIAN & PENUTUP TERKAWAL]
- Berikan 1 prinsip penyelesaian digital yang praktikal (tanpa bahasa menjual).
- Ikuti arahan parameter [MOD_CTA = ${activeMode}]:
  * Jika [MOD_CTA = DISKUSI]: Tutup dengan satu soalan pendek untuk memancing pendapat pemilik bisnes (tanpa sebut mana-mana jenama/link).
  * Jika [MOD_CTA = RUJUKAN]: Tutup dengan cadangan objektif untuk menyemak pembinaan sistem custom di mijdigital.my sebagai rujukan.

BATASAN KETAT:
1. JANGAN sesekali menyebut identiti peribadi pemilik (owner) atau menjanjikan kalkulator/alat audit percuma.
2. JANGAN guna ayat promosi terdesak seperti "Jom tempah sekarang" atau "Hubungi kami".
3. Keluarkan output terus dalam format yang bersih tanpa kata pengantar.

Topik: ${topic.title}
Sudut Pandang: ${topic.angle}
[MOD_CTA]: ${activeMode}

Pulangkan JSON tepat: {"posts": ["post 1", "post 2", "post 3"]}`;
      return await callGemini(geminiApiKey, prompt);
    } catch {
      // Fallback ke template patuh aturan jika Gemini gagal/limit
    }
  }

  const closing =
    activeMode === 'RUJUKAN'
      ? 'Sebagai rujukan pembinaan sistem custom yang tersusun, anda boleh meneliti struktur penyelesaian di mijdigital.my.'
      : 'Di syarikat anda sekarang, bahagian operasi mana yang paling banyak memakan masa staf setiap hari?';

  return [
    trimPost(
      `Ramai pemilik bisnes di Malaysia masih mengekalkan ${topic.title.toLowerCase()} dalam operasi harian.\n\nTabiat ini menyebabkan kebocoran masa staf dan risiko kehilangan pelanggan tanpa disedari. 👇`
    ),
    trimPost(
      `1. Kerja berulang melambatkan respons kepada prospek.\n2. Rekod manual mudah bertindih dan sukar diaudit.\n3. ${topic.angle.slice(0, 110)}`
    ),
    trimPost(
      `Prinsipnya mudah: automasikan aliran rekod dan tempahan ke dalam satu sistem berpusat supaya staf fokus pada jualan.\n\n${closing}`
    ),
  ];
}
