import { getRealtimeSEOContext } from '../seoRealtime.js';
import { callGeminiWithRotation } from './geminiClient.js';
import { listStyles } from './styles.js';
import { getRealtimeTikTokTrends } from './tiktokTrends.js';
import { videoDb } from './videoDb.js';

/**
 * Mesin Pembuat Ide Video Organik (SEO Real-Time + Anti-Duplikat + Analogi Orang Awam).
 * Sepenuhnya terpisah dari daily_plans Threads/FB/X agar tidak saling mengganggu.
 */
const VIDEO_PILLAR_TOPICS = [
  { pillar: 'growth_wins', style: 'moneyprinter-pixabay', focus: 'How Smart Local Businesses Double Repeat Orders & Look 10x Bigger Online (Inspiring Growth & Wins)', seeds: ['grow small business online', 'increase repeat customers', 'modern business website tips'] },
  { pillar: 'founder_freedom', style: 'moneyprinter-pixabay', focus: 'Automated Booking & Self-Running Systems That Free Up Founders Time (Freedom & Lifestyle)', seeds: ['online booking system small business', 'automate small business workflow', 'save time business owner'] },
  { pillar: 'trust_tips', style: 'moneyprinter-pixabay', focus: '3 Quiet Website & Brand Upgrades That Win High-Value Clients Instantly (Actionable Pro Tips)', seeds: ['business website trust signals', 'professional business website', 'win more clients online'] },
  { pillar: 'mobile_experience', style: 'moneyprinter-pixabay', focus: 'Seamless Mobile Storefront & Instant Checkout Customers Love Using (Smooth Customer Experience)', seeds: ['mobile friendly business website', 'fast mobile checkout', 'whatsapp order website'] },
  { pillar: 'smart_security', style: 'moneyprinter-pixabay', focus: 'Simple Ways Smart Companies Protect Customer Data & Stay Reliable 24/7 (Reliability & Peace of Mind)', seeds: ['small business website security', 'protect customer data online', 'reliable business website'] },
];

function tokenizeTitle(str) {
  return new Set(
    String(str || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2)
  );
}

function isDuplicateTitle(candidate, existingTitles) {
  const norm = String(candidate || '').toLowerCase().trim();
  if (!norm) return true;
  const candSet = tokenizeTitle(norm);
  for (const prev of existingTitles) {
    const pNorm = String(prev || '').toLowerCase().trim();
    if (!pNorm) continue;
    if (norm === pNorm) return true;
    const prevSet = tokenizeTitle(pNorm);
    if (candSet.size === 0 || prevSet.size === 0) continue;
    let inter = 0;
    for (const w of candSet) if (prevSet.has(w)) inter++;
    const union = candSet.size + prevSet.size - inter;
    if (union > 0 && inter / union >= 0.65) return true;
  }
  return false;
}

export async function generateOrganicVideoIdeas({
  count = 3,
  pillar = 'auto',
  language = 'en',
  geminiApiKey = '',
} = {}) {
  const recentRows = videoDb
    .prepare('SELECT title, seo_keyword FROM video_ideas ORDER BY id DESC LIMIT 50')
    .all();
  const recentTitles = recentRows.map((r) => r.title);
  const recentKeywords = [...new Set(recentRows.map((r) => r.seo_keyword).filter(Boolean))];

  const chosenPillar = pillar === 'auto'
    ? VIDEO_PILLAR_TOPICS[recentRows.length % VIDEO_PILLAR_TOPICS.length]
    : (VIDEO_PILLAR_TOPICS.find((p) => p.pillar === pillar) || VIDEO_PILLAR_TOPICS[0]);

  const [seo, ttTrends] = await Promise.all([
    getRealtimeSEOContext(chosenPillar.pillar, chosenPillar.seeds),
    getRealtimeTikTokTrends({ seeds: chosenPillar.seeds }),
  ]);

  const styles = listStyles();
  const styleChoices = styles
    .filter((s) => !s.name.includes('✦'))
    .slice(0, 35)
    .map((s) => `${s.id} (${s.name})`)
    .join(', ');

  const langText = language === 'ms' ? 'Bahasa Melayu Malaysia' : language === 'en' ? 'English' : 'Bahasa Indonesia';

  const prompt = `Kamu adalah Content Strategist YouTube Shorts & TikTok B2B untuk MIJ Digital (jasa website custom & sistem bisnis).
Buat ${count} ide video **soft-hook edukasi/insight khusus untuk audiens PEBISNIS, FOUNDER, & PEMILIK PERUSAHAAN** (bukan hard-selling, tujuannya memperluas jangkauan/reach, saves, & shares) berbasis data SEO & tren real-time berikut:

Fokus Tema Wajib Hari Ini: ${chosenPillar.focus}
Kata Kunci SEO Suggest: ${(seo.suggestions || []).slice(0, 12).join(' | ')}
Topik Trending & TikTok/YT Hooks: ${[...(ttTrends.trendingHooks || []), ...(seo.trends || [])].slice(0, 10).join(' | ')}
Tren Harian Global/MY: ${(ttTrends.dailyTrends || []).slice(0, 6).join(' | ')}
Ide Terbaru yang SUDAH PERNAH DIBUAT (DILARANG DUPLIKAT ATAU MIRIP): ${recentTitles.slice(0, 15).join(' ; ') || 'Belum ada'}
Keyword yang SUDAH DIPAKAI (DILARANG PAKAI LAGI): ${recentKeywords.slice(0, 10).join(' | ') || 'Belum ada'}

Style Video yang tersedia: ${styleChoices}

Aturan Wajib:
1. Bahasa: ${langText}.
2. Gaya **VARIATIF & POSITIF / SOFT-HOOK B2B** (JANGAN selalu bertema sedih/masalah terus! Variasikan antara: tips praktis yang bikin penasaran, cerita pertumbuhan omzet, kebebasan waktu founder, dan solusi cerdas). Buat pemilik usaha/founder langsung tertarik menyimpan & membagikan videonya.
3. \`laymanAnalogy\` harus menggambarkan situasi positif/nyata di kantor, kafe, toko modern, atau bisnis yang mudah divisualisasikan dengan stok video nyata (founder tersenyum di laptop, rapat tim kolaboratif, pelanggan bayar pakai HP, toko ramai).
4. Gunakan \`styleId\`: \`"moneyprinter-pixabay"\` (mesin utama MoneyPrinterTurbo + Pixabay HD).
4. Kembalikan JSON persis:
{
  "ideas": [
    {
      "title": "Judul ide video yang menarik & ramah orang awam",
      "hookAngle": "Hook 3 detik pertama yang bikin penasaran",
      "laymanAnalogy": "Analogi benda/situasi sehari-hari yang dipakai",
      "seoKeyword": "1 kata kunci SEO utama dari daftar di atas",
      "styleId": "moneyprinter-pixabay"
    }
  ]
}`;

  const parsed = await callGeminiWithRotation({
    apiKey: geminiApiKey,
    prompt,
    json: true,
    temperature: 0.75,
  });

  const ideas = Array.isArray(parsed?.ideas) ? parsed.ideas : [];
  const insert = videoDb.prepare(`
    INSERT INTO video_ideas (title, hook_angle, layman_analogy, seo_keyword, style_id, language, status)
    VALUES (?, ?, ?, ?, ?, ?, 'NEW')
  `);

  const knownTitles = [...recentTitles];
  const saved = [];
  for (const item of ideas) {
    if (saved.length >= count) break;
    const title = String(item.title || '').trim();
    if (!title || isDuplicateTitle(title, knownTitles)) continue;
    knownTitles.push(title);
    const info = insert.run(
      title,
      String(item.hookAngle || '').trim(),
      String(item.laymanAnalogy || '').trim(),
      String(item.seoKeyword || seo.suggestions?.[0] || '').trim(),
      String(item.styleId || 'moneyprinter-pixabay').trim(),
      language
    );
    saved.push({
      id: Number(info.lastInsertRowid),
      title,
      hook_angle: String(item.hookAngle || '').trim(),
      layman_analogy: String(item.laymanAnalogy || '').trim(),
      seo_keyword: String(item.seoKeyword || '').trim(),
      style_id: String(item.styleId || 'moneyprinter-pixabay').trim(),
      status: 'NEW',
    });
  }

  return { ok: true, count: saved.length, seoSource: seo.source, ideas: saved };
}
