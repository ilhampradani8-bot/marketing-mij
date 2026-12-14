import { getRealtimeSEOContext } from '../seoRealtime.js';
import { callGeminiWithRotation } from '../video/geminiClient.js';
import { getRealtimeTikTokTrends } from '../video/tiktokTrends.js';
import { videoDb } from '../video/videoDb.js';

/**
 * Generator Ide Video Panjang YouTube (5-10+ Menit, Deep-Dive).
 * Memakai sumber tren & SEO yang sama dengan mesin Shorts, namun prompt & sudut pandangnya
 * khusus untuk pembahasan mendalam, hook kuat, dan insight baru bagi pebisnis.
 */
const LONG_PILLARS = [
  {
    pillar: 'personal_branding',
    focus: 'Personal Branding & Digital Authority: Kenapa profesional (konsultan, dokter, agen, founder) kehilangan klien bernilai tinggi tanpa website & kredibilitas Google yang kuat',
    seeds: ['personal branding website strategy', 'build online authority', 'consultant portfolio website'],
  },
  {
    pillar: 'marketing_funnel',
    focus: 'Deep-Dive Marketing Funnel & Conversion Psychology: Mengapa iklan & konten ramai tapi closing sepi, dan cara membangun sistem konversi 24/7',
    seeds: ['digital marketing strategy small business', 'sales funnel conversion optimization', 'why ads dont convert'],
  },
  {
    pillar: 'business_automation',
    focus: 'Business Systems & Full Automation: Mengubah kerja manual WhatsApp, Excel, dan invoice menjadi sistem terpusat otomatis',
    seeds: ['business process automation', 'automate customer booking', 'small business crm workflow'],
  },
  {
    pillar: 'website_and_seo',
    focus: 'Website Custom, Kecepatan & SEO Lokal: Kenapa web template lambat membakar biaya iklan dan bagaimana mendominasi pencarian Google lokal',
    seeds: ['high converting business website', 'slow website hurts seo', 'local seo business growth'],
  },
  {
    pillar: 'myth_and_roi',
    focus: 'Bongkar Mitos Bisnis Digital & Simulasi ROI: Cukupkah jualan hanya lewat sosmed tanpa website & sistem sendiri?',
    seeds: ['website vs social media only', 'business automation roi', 'scale small business systems'],
  },
];

export async function generateLongVideoIdea({
  pillar = 'auto',
  language = 'en',
  geminiApiKey = '',
  customTopic = '',
} = {}) {
  const recentRows = videoDb
    .prepare('SELECT title, seo_keyword FROM video_ideas ORDER BY id DESC LIMIT 50')
    .all();
  const recentTitles = recentRows.map((r) => r.title);

  const chosen =
    pillar === 'auto'
      ? LONG_PILLARS[recentRows.length % LONG_PILLARS.length]
      : LONG_PILLARS.find((p) => p.pillar === pillar) || LONG_PILLARS[0];

  const [seo, ttTrends] = await Promise.all([
    getRealtimeSEOContext(chosen.pillar, chosen.seeds),
    getRealtimeTikTokTrends({ seeds: chosen.seeds }),
  ]);

  if (customTopic) {
    return {
      title: customTopic,
      hookAngle: 'Mengapa mayoritas bisnis bekerja keras tapi hasilnya bocor di proses yang sama',
      seoKeyword: seo.suggestions?.[0] || 'business automation',
      pillar: chosen.pillar,
      seoSource: seo.source,
    };
  }

  const langText = language === 'id' ? 'Bahasa Indonesia' : language === 'ms' ? 'Bahasa Melayu Malaysia' : 'English';

  if (geminiApiKey) {
    try {
      const res = await callGeminiWithRotation({
        apiKey: geminiApiKey,
        prompt: `Kamu adalah Strategist YouTube Long-Form (5-10 menit) untuk MIJ Digital.
Buat 1 ide video panjang mendalam (BUKAN Shorts) untuk pemilik bisnis/founder berdasarkan tren SEO berikut:
Fokus Pilar: ${chosen.focus}
Kata Kunci SEO Suggest: ${(seo.suggestions || []).slice(0, 10).join(' | ')}
Topik Trending: ${[...(ttTrends.trendingHooks || []), ...(seo.trends || [])].slice(0, 8).join(' | ')}
Judul yang SUDAH ADA (hindari duplikat): ${recentTitles.slice(0, 12).join(' ; ') || 'Belum ada'}

Aturan:
- Bahasa: ${langText}.
- Judul harus punya HOOK kuat, spesifik, dan menjanjikan insight mendalam yang benar-benar berguna (bukan clickbait kosong).
Return exact JSON:
{
  "title": "Judul YouTube Long-Form yang kuat & mendalam",
  "hookAngle": "Sudut pandang pembuka 30 detik pertama yang langsung menyentuh masalah nyata",
  "seoKeyword": "1 kata kunci SEO utama"
}`,
        json: true,
        temperature: 0.7,
      });
      if (res?.title) {
        return {
          title: String(res.title).trim(),
          hookAngle: String(res.hookAngle || '').trim(),
          seoKeyword: String(res.seoKeyword || seo.suggestions?.[0] || '').trim(),
          pillar: chosen.pillar,
          seoSource: seo.source,
        };
      }
    } catch {}
  }

  return {
    title: 'Why High-Traffic Ads Still Fail to Close: Fixing Your Business Conversion Funnel',
    hookAngle: 'Most companies burn ad budget not because of bad creatives, but because leads leak within 5 minutes after clicking.',
    seoKeyword: seo.suggestions?.[0] || 'marketing funnel automation',
    pillar: chosen.pillar,
    seoSource: seo.source,
  };
}
