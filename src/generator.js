import { RULES } from './config.js';

function trimPost(text) {
  const clean = String(text || '').trim();
  if (clean.length <= RULES.MAX_CHARS_PER_POST) return clean;
  return clean.slice(0, RULES.MAX_CHARS_PER_POST - 3).trim() + '...';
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
  if (Array.isArray(parsed.posts) && parsed.posts.length > 0) {
    return parsed.posts.map(trimPost);
  }
  throw new Error('Format JSON Gemini tidak valid');
}

/**
 * Membuat draf studi kasus berwibawa untuk @mijdigital.my dari data project Admin Panel.
 */
export async function generateMainProjectDraft(project, geminiApiKey = '') {
  if (geminiApiKey) {
    try {
      const prompt = `Anda ialah penulis rasmi agensi teknologi MIJ Digital ENT (mijdigital.my) di Malaysia.
Tulis 1 hantaran Threads (atau utas pendek 2 post) yang SANGAT BERWIBAWA, korporat, dan profesional dalam Bahasa Melayu Malaysia (boleh campur istilah teknikal Inggeris yang natural).
Aturan keras:
- Sudut pandang: "Kami"
- DILARANG hard-selling murahan, dilarang emoji berlebihan, dilarang nada terdesak.
- Fokus kepada bukti kerja nyata (proof-of-work) dan impak sistem kepada klien.
- Setiap post WAJIB <= 460 aksara.

Data Projek:
- Nama Projek: ${project.name}
- Jenis Klien: ${project.client_type}
- Masalah Asal: ${project.problem_solved}
- Solusi Dibina: ${project.solution_summary}
- Impak/Hasil: ${project.result_metric || 'Proses lebih pantas & tersusun'}
- URL: ${project.live_url || 'https://mijdigital.my'}

Pulangkan JSON tepat dalam format: {"posts": ["post 1", "post 2 (jika perlu)"]}`;
      return await callGemini(geminiApiKey, prompt);
    } catch {
      // Fallback ke template jika Gemini gagal/limit
    }
  }

  const metricLine = project.result_metric ? ` Impak: ${project.result_metric}.` : '';
  return [
    trimPost(
      `[Rekod Projek — ${project.client_type}]\n\nKami baru menyiapkan sistem untuk ${project.name}. Sebelum ini, isu utama mereka ialah ${project.problem_solved.toLowerCase()}.\n\nKini dibina khas dengan ${project.solution_summary}.${metricLine}`
    ),
    trimPost(
      `Di MIJ Digital, setiap sistem dibina custom dari sifar mengikut aliran kerja sebenar syarikat—tanpa template berat.\n\nLihat prototaip & penanda aras kami di ${project.live_url || 'mijdigital.my'}.`
    ),
  ];
}

/**
 * Membuat draf promosi aktif & edukasi 100% teks untuk @notabisnis_mij dari Bank Topik.
 */
export async function generateSecondTopicDraft(topic, geminiApiKey = '') {
  if (geminiApiKey) {
    try {
      const prompt = `Anda ialah pengendali akaun edukasi & promosi aktif @notabisnis_mij untuk pemilik bisnes di Malaysia.
Tulis 1 utas Threads (3 post pendek) dalam Bahasa Melayu Malaysia yang santai, tajam, dan persuasif.
Aturan keras:
- Sudut pandang: "Saya" / praktisi bisnes.
- 100% teks tanpa menyebut gambar.
- Post 1: Hook masalah bisnes yang buat pemilik bisnes terasa.
- Post 2: Poin edukasi ringkas kenapa cara manual merugikan.
- Post 3: Promosi aktif & CTA jelas ke ${topic.cta_path} atau komen '${topic.cta_keyword}'.
- Setiap post WAJIB <= 460 aksara.

Topik: ${topic.title}
Sudut Pandang: ${topic.angle}

Pulangkan JSON tepat dalam format: {"posts": ["post 1", "post 2", "post 3"]}`;
      return await callGemini(geminiApiKey, prompt);
    } catch {
      // Fallback ke template jika Gemini gagal/limit
    }
  }

  return [
    trimPost(
      `Ramai pemilik bisnes di Malaysia masih buat silap ni: ${topic.title}.\n\nNampak macam jimat kos di permukaan, tapi sebenarnya sedang membocorkan masa dan untung syarikat setiap bulan.`
    ),
    trimPost(
      `Realitinya: ${topic.angle}\n\nBila sistem masih manual, staf penat buat kerja berulang dan prospek yang lambat dilayan terus lari ke pesaing.`
    ),
    trimPost(
      `Kalau nak semak sendiri berapa kos kebocoran bisnes anda & lihat jalan keluarnya, guna alat audit percuma di ${topic.cta_path} atau komen '${topic.cta_keyword}' di bawah.`
    ),
  ];
}
