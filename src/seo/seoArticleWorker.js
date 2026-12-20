#!/usr/bin/env node
/**
 * Autonomous AI SEO Article Engine for MIJ Digital ENT (mijdigital.my)
 * - Fetches public SEO signals (Google Suggest MY + Google Trends MY)
 * - Fetches Zernio realtime traffic across connected accounts to inform topic & best upload hour (MYT)
 * - Enforces 1x/day MYT publishing schedule (unless --force is passed)
 * - Writes full English SEO/GEO/AEO articles + local Pixabay cover image
 * - Updates articles.json, sitemap.xml, llms.txt
 * - Syncs article link + cover image into marketing-mij Content bank (media_contents) for social promotion
 * - Optional: --push to auto-commit & git push origin main (triggers cPanel FTP deploy)
 */

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';

const WEB_MIJ_DIR = '/root/web-mij';
const MARKETING_DIR = '/root/marketing-mij';
const ARTICLES_FILE = path.join(WEB_MIJ_DIR, 'articles.json');
const SITEMAP_FILE = path.join(WEB_MIJ_DIR, 'sitemap.xml');
const LLMS_FILE = path.join(WEB_MIJ_DIR, 'llms.txt');
const STATE_FILE = path.join(MARKETING_DIR, 'data', 'seo_schedule_state.json');
const MARKETING_DB = path.join(MARKETING_DIR, 'data', 'marketing.db');

const args = process.argv.slice(2);
const SHOULD_PUSH = args.includes('--push');
const DRY_RUN = args.includes('--dry-run');
const FORCE_RUN = args.includes('--force');
const IS_DAEMON = args.includes('--daemon');
const CHECK_SCHEDULE = args.includes('--schedule-check') || IS_DAEMON;

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const out = {};
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

const env = {
  ...loadEnvFile(path.join(WEB_MIJ_DIR, '.env')),
  ...loadEnvFile(path.join(MARKETING_DIR, '.env')),
  ...process.env,
};

function getMytNow() {
  const now = new Date();
  const mytStr = now.toLocaleString('sv-SE', { timeZone: 'Asia/Kuala_Lumpur' }); // YYYY-MM-DD HH:MM:SS
  const [datePart, timePart] = mytStr.split(' ');
  const [hour, minute] = timePart.split(':').map(Number);
  return { datePart, timePart, hour, minute };
}

function readScheduleState() {
  if (!fs.existsSync(STATE_FILE)) return {};
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function writeScheduleState(state) {
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2) + '\n', 'utf8');
}

function getGeminiKeys() {
  const keys = [];
  if (env.GEMINI_API_KEY) keys.push(env.GEMINI_API_KEY);
  if (env.GEMINI_API_KEYS) {
    for (const k of env.GEMINI_API_KEYS.split(',')) {
      const t = k.trim();
      if (t && !keys.includes(t)) keys.push(t);
    }
  }
  return keys;
}

function getGroqKeys() {
  const keys = [];
  if (env.GROQ_API_KEY) keys.push(env.GROQ_API_KEY);
  if (env.GROQ_API_KEY_2) keys.push(env.GROQ_API_KEY_2);
  return keys;
}

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80);
}

function extractJson(raw) {
  const cleaned = raw.trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1) {
    throw new Error('AI response did not contain valid JSON object');
  }
  return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
}

async function fetchPublicSEOSignals() {
  const seeds = [
    'custom website malaysia',
    'web development malaysia',
    'seo agency malaysia',
    'business automation system malaysia',
    'personal branding website',
  ];
  const suggestions = new Set();
  await Promise.allSettled(
    seeds.map(async (seed) => {
      try {
        const res = await fetch(
          `https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=my&q=${encodeURIComponent(seed)}`,
          { signal: AbortSignal.timeout(4000) }
        );
        if (!res.ok) return;
        const data = JSON.parse(await res.text());
        if (Array.isArray(data?.[1])) {
          for (const s of data[1]) {
            if (typeof s === 'string' && s.length >= 4) suggestions.add(s.trim());
          }
        }
      } catch {}
    })
  );

  const trends = [];
  try {
    const res = await fetch('https://trends.google.com/trending/rss?geo=MY', {
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) {
      const xml = await res.text();
      const regex = /<item>[\s\S]*?<title>([^<]+)<\/title>[\s\S]*?<\/item>/g;
      let m;
      while ((m = regex.exec(xml)) !== null && trends.length < 8) {
        trends.push(m[1].trim());
      }
    }
  } catch {}

  return {
    googleSuggestMY: Array.from(suggestions).slice(0, 15),
    googleTrendsMY: trends,
  };
}

async function fetchZernioTrafficInsights() {
  const targets = [
    { label: 'X @ilhampradani_', key: env.ZERNIO_X_MAIN_API_KEY, id: env.ZERNIO_X_MAIN_ACCOUNT_ID },
    { label: 'X @systemmij', key: env.ZERNIO_SOCIAL_API_KEY, id: env.ZERNIO_X_SYSTEM_ACCOUNT_ID },
    { label: 'Threads @mijdigital.my', key: env.ZERNIO_SOCIAL_API_KEY, id: env.ZERNIO_THREADS_MAIN_ACCOUNT_ID },
    { label: 'FB MIJ Digital', key: env.ZERNIO_FB_API_KEY, id: env.ZERNIO_FB_ACCOUNT_ID },
    { label: 'IG @mijdigital2026', key: env.ZERNIO_API_KEY, id: (env.ZERNIO_IG_ACCOUNT_IDS || '').split(',')[0] },
  ].filter((t) => t.key && t.id);

  const summaries = [];
  const topPosts = [];

  await Promise.allSettled(
    targets.map(async (t) => {
      try {
        const res = await fetch(
          `https://zernio.com/api/v1/analytics?accountId=${encodeURIComponent(t.id.trim())}&limit=10`,
          {
            headers: { Authorization: `Bearer ${t.key.trim()}` },
            signal: AbortSignal.timeout(5000),
          }
        );
        if (!res.ok) return;
        const data = await res.json();
        const posts = Array.isArray(data?.posts) ? data.posts : (Array.isArray(data?.data) ? data.data : []);
        let totalViews = 0;
        let totalReach = 0;
        for (const p of posts) {
          const views = Number(p?.analytics?.views || p?.analytics?.impressions || 0);
          const reach = Number(p?.analytics?.reach || 0);
          totalViews += views;
          totalReach += reach;
          const caption = String(p?.content || p?.caption || '').replace(/\s+/g, ' ').slice(0, 110);
          if (caption && (views > 0 || reach > 0)) {
            topPosts.push({ account: t.label, views, reach, caption });
          }
        }
        summaries.push(`${t.label}: ${posts.length} posts, reach=${totalReach}, views=${totalViews}`);
      } catch {}
    })
  );

  topPosts.sort((a, b) => (b.views + b.reach) - (a.views + a.reach));
  return {
    summaries,
    topPerformingPosts: topPosts.slice(0, 6),
  };
}

async function fetchPixabayImage(query, category, slug) {
  const apiKey = env.PIXABAY_API_KEY;
  if (!apiKey) return null;

  const queriesToTry = [
    query,
    `${category || 'web development'} technology`,
    'modern laptop workspace office',
  ].filter(Boolean);

  const uploadDir = path.join(WEB_MIJ_DIR, 'uploads', 'articles');
  fs.mkdirSync(uploadDir, { recursive: true });

  for (const q of queriesToTry) {
    try {
      const url = `https://pixabay.com/api/?key=${encodeURIComponent(apiKey)}&q=${encodeURIComponent(q)}&image_type=photo&orientation=horizontal&safesearch=true&min_width=1000&per_page=10`;
      const res = await fetch(url);
      if (!res.ok) continue;
      const data = await res.json();
      const hits = Array.isArray(data?.hits) ? data.hits : [];
      if (hits.length > 0) {
        const pick = hits[Math.floor(Math.random() * Math.min(hits.length, 5))];
        const remoteUrl = pick.largeImageURL || pick.webformatURL;
        if (!remoteUrl) continue;

        const imgRes = await fetch(remoteUrl);
        if (!imgRes.ok) continue;
        const buf = Buffer.from(await imgRes.arrayBuffer());
        const fileName = `${slug}.jpg`;
        fs.writeFileSync(path.join(uploadDir, fileName), buf);
        return `/uploads/articles/${fileName}`;
      }
    } catch (err) {
      console.warn(`[Pixabay] Error for "${q}": ${err.message}`);
    }
  }
  return null;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let cachedGeminiModels = null;
let cachedGroqModels = null;

async function discoverGeminiModels(keys) {
  if (cachedGeminiModels && cachedGeminiModels.length > 0) return cachedGeminiModels;
  const fallback = [
    'gemini-flash-latest',
    'gemini-3-flash-preview',
    'gemini-flash-lite-latest',
    'gemini-2.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-2.5-pro',
  ];
  for (const key of keys) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`, {
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) continue;
      const data = await res.json();
      const raw = (data?.models || [])
        .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
        .map((m) => String(m.name || '').replace(/^models\//, ''))
        .filter((name) =>
          name.startsWith('gemini-') &&
          !/tts|image|embedding|aqa|customtools|robotics|computer-use/i.test(name)
        );
      if (raw.length > 0) {
        const priority = [
          'gemini-flash-latest',
          'gemini-3-flash-preview',
          'gemini-2.5-pro',
          'gemini-3.1-pro-preview',
          'gemini-flash-lite-latest',
          'gemini-2.5-flash-lite',
          'gemini-3.1-flash-lite',
        ];
        const sorted = [
          ...priority.filter((p) => raw.includes(p)),
          ...raw.filter((r) => !priority.includes(r)),
        ];
        cachedGeminiModels = sorted;
        console.log(`[Gemini] Discovered ${sorted.length} models: ${sorted.slice(0, 6).join(', ')}...`);
        return sorted;
      }
    } catch {}
  }
  cachedGeminiModels = fallback;
  return fallback;
}

async function discoverGroqModels(keys) {
  if (cachedGroqModels && cachedGroqModels.length > 0) return cachedGroqModels;
  const fallback = ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b'];
  for (const key of keys) {
    try {
      const res = await fetch('https://api.groq.com/openai/v1/models', {
        headers: { Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) continue;
      const data = await res.json();
      const raw = (data?.data || [])
        .filter((m) => Number(m.context_window || 0) >= 32768)
        .map((m) => m.id)
        .filter((id) => !/guard|whisper|orpheus|safeguard/i.test(id));
      if (raw.length > 0) {
        const priority = ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b'];
        const sorted = [
          ...priority.filter((p) => raw.includes(p)),
          ...raw.filter((r) => !priority.includes(r)),
        ];
        cachedGroqModels = sorted;
        console.log(`[Groq] Discovered 128K-ctx models: ${sorted.join(', ')}`);
        return sorted;
      }
    } catch {}
  }
  cachedGroqModels = fallback;
  return fallback;
}

async function callGemini(prompt, { temperature = 0.8, maxOutputTokens = 8192 } = {}) {
  const keys = getGeminiKeys();
  if (keys.length === 0) throw new Error('No GEMINI_API_KEY configured in .env');
  const models = await discoverGeminiModels(keys);
  const brokenModels = new Set();
  const waitScheduleMs = [15000, 30000, 45000, 60000];

  for (let round = 0; round <= waitScheduleMs.length; round++) {
    let sawRateOrCapacity = false;
    for (const model of models) {
      if (brokenModels.has(model)) continue;
      for (let kIdx = 0; kIdx < keys.length; kIdx++) {
        const key = keys[kIdx];
        try {
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: AbortSignal.timeout(90000),
              body: JSON.stringify({
                contents: [{ role: 'user', parts: [{ text: prompt }] }],
                generationConfig: {
                  temperature,
                  maxOutputTokens,
                  responseMimeType: 'application/json',
                },
              }),
            }
          );
          if (res.ok) {
            const data = await res.json();
            const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
            if (text) {
              console.log(`[Gemini] Success (${model}, key#${kIdx + 1})`);
              return text;
            }
          } else {
            const errText = await res.text();
            console.warn(`[Gemini:${model} key#${kIdx + 1}] HTTP ${res.status}: ${errText.slice(0, 140)}`);
            if (res.status === 404 || res.status === 400) {
              brokenModels.add(model);
              break; // rotate to next model immediately
            }
            if (res.status === 429 || res.status === 503 || res.status >= 500) {
              sawRateOrCapacity = true;
            }
          }
        } catch (err) {
          console.warn(`[Gemini:${model} key#${kIdx + 1}] Error: ${err.message}`);
          sawRateOrCapacity = true;
        }
      }
    }

    if (round < waitScheduleMs.length && sawRateOrCapacity) {
      const waitMs = waitScheduleMs[round];
      console.log(`[Gemini] Keys/models busy or rate-limited. Waiting ${waitMs / 1000}s before retrying...`);
      await sleep(waitMs);
    } else {
      break;
    }
  }
  throw new Error('Gemini failed across all discovered models & keys after wait retries');
}

async function callGroqAuditor(prompt) {
  const keys = getGroqKeys();
  if (keys.length === 0) return null;
  const models = await discoverGroqModels(keys);
  const brokenModels = new Set();
  const waitScheduleMs = [10000, 20000];

  for (let round = 0; round <= waitScheduleMs.length; round++) {
    let sawRateOrCapacity = false;
    for (const model of models) {
      if (brokenModels.has(model)) continue;
      for (let kIdx = 0; kIdx < keys.length; kIdx++) {
        const key = keys[kIdx];
        try {
          const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${key}`,
            },
            signal: AbortSignal.timeout(60000),
            body: JSON.stringify({
              model,
              temperature: 0.4,
              max_tokens: 2500,
              response_format: { type: 'json_object' },
              messages: [
                {
                  role: 'system',
                  content: 'You are a strict Senior SEO, GEO & AEO Content Auditor. Always respond with valid JSON only.',
                },
                { role: 'user', content: prompt },
              ],
            }),
          });
          if (res.ok) {
            const data = await res.json();
            const text = data?.choices?.[0]?.message?.content;
            if (text) {
              console.log(`[Groq Auditor] Success (${model}, key#${kIdx + 1})`);
              return text;
            }
          } else {
            const errText = await res.text();
            console.warn(`[Groq:${model} key#${kIdx + 1}] HTTP ${res.status}: ${errText.slice(0, 140)}`);
            if (res.status === 404 || res.status === 400) {
              brokenModels.add(model);
              break;
            }
            if (res.status === 429 || res.status === 503 || res.status >= 500) {
              sawRateOrCapacity = true;
            }
          }
        } catch (err) {
          console.warn(`[Groq:${model} key#${kIdx + 1}] Error: ${err.message}`);
          sawRateOrCapacity = true;
        }
      }
    }

    if (round < waitScheduleMs.length && sawRateOrCapacity) {
      const waitMs = waitScheduleMs[round];
      console.log(`[Groq Auditor] Rate-limited, waiting ${waitMs / 1000}s...`);
      await sleep(waitMs);
    } else {
      break;
    }
  }
  return null;
}

function readExistingArticles() {
  if (!fs.existsSync(ARTICLES_FILE)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(ARTICLES_FILE, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function updateSitemap(articles) {
  if (!fs.existsSync(SITEMAP_FILE)) return;
  let xml = fs.readFileSync(SITEMAP_FILE, 'utf8');
  xml = xml.replace(/\s*<!-- AUTO-ARTICLES-START -->[\s\S]*?<!-- AUTO-ARTICLES-END -->/g, '');

  const visible = articles.filter((a) => !a.hidden && a.slug);
  const today = new Date().toISOString().slice(0, 10);

  const entries = [
    `   <!-- AUTO-ARTICLES-START -->`,
    `   <url>`,
    `      <loc>https://mijdigital.my/articles</loc>`,
    `      <lastmod>${today}</lastmod>`,
    `      <changefreq>daily</changefreq>`,
    `      <priority>0.90</priority>`,
    `   </url>`,
    ...visible.map((a) => {
      const lastmod = (a.published_at || today).slice(0, 10);
      return [
        `   <url>`,
        `      <loc>https://mijdigital.my/articles/${a.slug}</loc>`,
        `      <lastmod>${lastmod}</lastmod>`,
        `      <changefreq>monthly</changefreq>`,
        `      <priority>0.85</priority>`,
        `   </url>`,
      ].join('\n');
    }),
    `   <!-- AUTO-ARTICLES-END -->`,
  ].join('\n');

  xml = xml.replace('</urlset>', `${entries}\n</urlset>`);
  fs.writeFileSync(SITEMAP_FILE, xml, 'utf8');
}

function updateLlmsTxt(articles) {
  if (!fs.existsSync(LLMS_FILE)) return;
  let txt = fs.readFileSync(LLMS_FILE, 'utf8');
  txt = txt.replace(/\n*## Latest SEO Articles[\s\S]*$/m, '');

  const latest = articles.filter((a) => !a.hidden && a.slug).slice(0, 10);
  if (latest.length > 0) {
    const lines = [
      '',
      '## Latest SEO Articles',
      ...latest.map((a) => `- [${a.title}](https://mijdigital.my/articles/${a.slug}): ${a.meta_description || ''}`),
    ];
    txt = txt.trimEnd() + '\n' + lines.join('\n') + '\n';
  }
  fs.writeFileSync(LLMS_FILE, txt, 'utf8');
}

function syncToMarketingMij(article) {
  if (!fs.existsSync(MARKETING_DB)) {
    console.warn('[Sync] marketing.db not found, skipping marketing-mij sync.');
    return;
  }
  try {
    const mdb = new DatabaseSync(MARKETING_DB);
    const fullUrl = `https://mijdigital.my/articles/${article.slug}`;
    const fullImg = article.cover_image?.startsWith('http')
      ? article.cover_image
      : `https://mijdigital.my${article.cover_image || '/hero.webp'}`;

    const existing = mdb
      .prepare('SELECT id FROM media_contents WHERE links_json LIKE ? LIMIT 1')
      .get(`%${fullUrl}%`);
    if (existing) {
      console.log(`[Sync] Already in marketing-mij media_contents (id=${existing.id})`);
      mdb.close();
      return;
    }

    const mediaUrls = [{ url: fullImg, type: 'image', name: `${article.slug}.jpg` }];
    const links = [{ label: 'Read Full Article', url: fullUrl }];
    const desc = `${article.meta_description}\n\nKey focus: ${article.primary_keyword || article.category}. Read the full guide & run a free SEO/GEO check at ${fullUrl}`;

    const ins = mdb
      .prepare('INSERT INTO media_contents (title, description, category, image_url, media_urls_json, links_json) VALUES (?, ?, ?, ?, ?, ?)')
      .run(article.title, desc, 'seo_article', fullImg, JSON.stringify(mediaUrls), JSON.stringify(links));

    console.log(`📣 Synced to marketing-mij Content bank (media_contents id=${ins.lastInsertRowid}) -> ${fullUrl}`);
    mdb.close();
  } catch (err) {
    console.warn(`[Sync] Failed to sync to marketing-mij: ${err.message}`);
  }
}

async function main() {
  const myt = getMytNow();
  const state = readScheduleState();

  if (CHECK_SCHEDULE && !FORCE_RUN) {
    if (state.last_published_date === myt.datePart) {
      console.log(`[Schedule] Already published 1x today (${myt.datePart} MYT). Skipping.`);
      return;
    }
    const targetHour = Number.isInteger(state.next_optimal_hour_myt) ? state.next_optimal_hour_myt : 10;
    if (myt.hour < targetHour) {
      console.log(`[Schedule] Current MYT hour (${myt.hour}:00) is before today's optimal slot (${targetHour}:00 MYT). Waiting.`);
      return;
    }
  }

  console.log('[Signals] Fetching public Google Suggest/Trends MY & Zernio realtime traffic...');
  const [seoSignals, zernioInsights] = await Promise.all([
    fetchPublicSEOSignals(),
    fetchZernioTrafficInsights(),
  ]);

  const llmsContext = fs.existsSync(LLMS_FILE) ? fs.readFileSync(LLMS_FILE, 'utf8') : '';
  const existing = readExistingArticles();
  const existingTitles = existing.map((a) => `- ${a.title} (slug: ${a.slug})`).join('\n') || 'None yet';

  const writerPrompt = `
You are the autonomous SEO & Content Growth Strategist for MIJ Digital ENT (https://mijdigital.my).

WEBSITE CONTEXT (from llms.txt):
${llmsContext}

REALTIME PUBLIC SEO SIGNALS (Malaysia Google Suggest & Trends):
- Google Suggest Keywords: ${JSON.stringify(seoSignals.googleSuggestMY)}
- Google Trends MY: ${JSON.stringify(seoSignals.googleTrendsMY)}

REALTIME ZERNIO SOCIAL TRAFFIC INSIGHTS:
- Channel Summaries: ${JSON.stringify(zernioInsights.summaries)}
- Top Performing Posts: ${JSON.stringify(zernioInsights.topPerformingPosts)}

EXISTING ARTICLES (DO NOT repeat or overlap these topics):
${existingTitles}

YOUR TASK:
1. Using the public SEO signals + Zernio traffic insights above, autonomously choose ONE fresh, high-intent, non-overlapping SEO topic & primary keyword in **English** aligned with MIJ Digital ENT services (Personal Branding Websites, Corporate Web, Custom Business Systems POS/CRM/Booking, SEO/GEO/AEO, Web Performance).
2. Also recommend the optimal MYT publish hour (integer 8 to 21) for tomorrow's 1x/day article based on audience behavior for B2B/SME Malaysia.
3. Write an **in-depth, authoritative, long-form English pillar article (target 2,000 - 3,000 words)** designed to rank #1 on Google, get cited by ChatGPT/Perplexity (GEO), win Featured Snippets (AEO), and convert readers into leads (/audit, /pricing, WhatsApp).
4. Output ONLY a single valid JSON object with this exact schema:
{
  "title": "Compelling SEO H1 title (50-68 chars)",
  "slug": "clean-lowercase-hyphen-slug",
  "category": "One of: Personal Branding | Corporate Web | Business Systems | SEO & GEO | Web Performance",
  "primary_keyword": "main target search keyword",
  "meta_title": "SEO title tag under 60 chars",
  "meta_description": "Compelling meta description 140-158 chars with target keyword",
  "meta_keywords": "comma, separated, 5-7, keywords",
  "read_time": "10 min read",
  "image_query": "2-4 word English stock photo search query for Pixabay (e.g. software developer laptop workspace)",
  "recommended_next_hour_myt": 10,
  "intro": "3 rich, engaging opening paragraphs separated by double newlines (\\n\\n) that hook the reader, cite real Malaysian/SEA business pain points, and frame the solution.",
  "sections": [
    {
      "heading": "Clear H2 section heading with semantic keywords",
      "paragraphs": ["Detailed Paragraph 1 (80-120 words)...", "Detailed Paragraph 2 (80-120 words)...", "Detailed Paragraph 3 (80-120 words)..."],
      "bullets": ["Actionable bullet 1", "Actionable bullet 2", "Actionable bullet 3", "Actionable bullet 4"],
      "callout": "Practical strategic pro-tip or ROI insight"
    }
  ],
  "faqs": [
    {
      "q": "Specific search-intent question?",
      "a": "Direct, authoritative 3-4 sentence answer optimized for Google Featured Snippets & AI search."
    }
  ],
  "cta_headline": "Conversion-focused CTA headline tied to this article topic",
  "cta_body": "2-sentence CTA inviting the reader to test their site on MIJ Digital's Free SEO/GEO Audit (/audit) or explore custom packages (/pricing)."
}

REQUIREMENTS:
- Provide **6 to 8 deep sections** in "sections", each with **3 to 4 substantial paragraphs** and **4 to 5 bullets**.
- Provide **4 to 5 practical FAQs** in "faqs".
- Never mention WordPress as something MIJ Digital uses — MIJ Digital builds fast custom PHP/modern websites without bloated templates.
- Write strictly in crisp, natural, authoritative English.
`;

  console.log('[Stage 1/3] Gemini Writer generating long-form SEO draft...');
  const draftRaw = await callGemini(writerPrompt, { temperature: 0.8, maxOutputTokens: 8192 });
  let generated = extractJson(draftRaw);

  // Stage 2: Groq Auditor (128K context reads the entire long-form draft)
  const auditPrompt = `
Audit this long-form SEO/GEO/AEO article draft for MIJ Digital ENT (https://mijdigital.my) and return concrete revision instructions in JSON.

DRAFT ARTICLE JSON:
${JSON.stringify(generated)}

Evaluate strictly on:
1. Depth & length (must feel comprehensive, ~2,000+ words, no fluff or generic filler).
2. SEO & semantic keyword richness (title, meta_description, H2 headings, intro).
3. GEO & AEO readiness (clear entity facts, direct FAQ answers for ChatGPT/Perplexity/Google snippets).
4. Conversion & brand alignment (fast custom PHP/modern web engineering, no WordPress templates, strong CTA to /audit & /pricing).

Output ONLY valid JSON:
{
  "overall_score": 85,
  "needs_revision": true,
  "critical_fixes": ["specific fix 1", "specific fix 2"],
  "sections_to_expand": ["heading or angle to deepen with concrete examples/numbers"],
  "seo_aeo_improvements": ["meta/FAQ/keyword refinement"]
}
`;

  console.log('[Stage 2/3] Groq Auditor reviewing full draft...');
  const auditRaw = await callGroqAuditor(auditPrompt);
  if (auditRaw) {
    try {
      const auditReport = extractJson(auditRaw);
      console.log(`[Stage 2/3] Groq Audit Score: ${auditReport.overall_score || 'N/A'}/100 | Fixes: ${(auditReport.critical_fixes || []).length}`);

      const reviserPrompt = `
You are the Senior Editor for MIJ Digital ENT. Revise and expand the article draft below by applying EVERY improvement from the Groq SEO/GEO/AEO Audit Report.

ORIGINAL DRAFT JSON:
${JSON.stringify(generated)}

GROQ AUDIT REPORT:
${JSON.stringify(auditReport)}

REQUIREMENTS:
- Keep the exact same JSON schema.
- Apply all "critical_fixes", "sections_to_expand", and "seo_aeo_improvements".
- Ensure at least 6 to 8 deep sections with rich, specific, non-repetitive paragraphs, concrete Malaysian/SEA business examples, and 4 to 5 sharp FAQs.
- Output ONLY the final revised valid JSON object.
`;
      console.log('[Stage 3/3] Gemini Reviser polishing final long-form article...');
      const revisedRaw = await callGemini(reviserPrompt, { temperature: 0.65, maxOutputTokens: 8192 });
      const revised = extractJson(revisedRaw);
      if (revised?.title && Array.isArray(revised?.sections) && revised.sections.length >= 4) {
        generated = revised;
        generated.audited_by_groq = true;
        generated.audit_score = auditReport.overall_score || null;
      }
    } catch (err) {
      console.warn(`[Stage 2/3] Audit/Revision parse skipped, using Stage 1 draft: ${err.message}`);
    }
  } else {
    console.warn('[Stage 2/3] Groq Auditor unavailable, proceeding with Stage 1 Gemini draft.');
  }

  if (!generated.title || !Array.isArray(generated.sections) || generated.sections.length < 3) {
    throw new Error('Generated article missing required fields or sections');
  }

  let baseSlug = slugify(generated.slug || generated.title);
  if (!baseSlug) baseSlug = `seo-article-${Date.now()}`;
  const usedSlugs = new Set(existing.map((a) => a.slug));
  let finalSlug = baseSlug;
  let counter = 2;
  while (usedSlugs.has(finalSlug)) {
    finalSlug = `${baseSlug}-${counter++}`;
  }

  if (DRY_RUN) {
    console.log('[DRY RUN] Generated article:', JSON.stringify(generated, null, 2));
    return;
  }

  const coverImage = await fetchPixabayImage(generated.image_query || generated.primary_keyword, generated.category, finalSlug);
  if (coverImage) {
    console.log(`[Pixabay] Saved local cover image: ${coverImage}`);
  }

  const newArticle = {
    ...generated,
    slug: finalSlug,
    cover_image: coverImage || '/hero.webp',
    published_at: new Date().toISOString(),
    hidden: false,
    auto_generated: true,
  };

  const updatedArticles = [newArticle, ...existing];
  const tmpFile = ARTICLES_FILE + '.tmp';
  fs.writeFileSync(tmpFile, JSON.stringify(updatedArticles, null, 2) + '\n', 'utf8');
  fs.renameSync(tmpFile, ARTICLES_FILE);

  updateSitemap(updatedArticles);
  updateLlmsTxt(updatedArticles);
  syncToMarketingMij(newArticle);

  const nextHour = Math.min(21, Math.max(8, Number(generated.recommended_next_hour_myt) || 10));
  writeScheduleState({
    last_published_date: myt.datePart,
    last_published_at_myt: `${myt.datePart} ${myt.timePart}`,
    last_slug: finalSlug,
    next_optimal_hour_myt: nextHour,
  });

  console.log(`✅ Published article: "${newArticle.title}" -> /articles/${newArticle.slug} (Next optimal MYT hour: ${nextHour}:00)`);

  if (SHOULD_PUSH) {
    console.log('[Git] Committing & pushing web-mij to origin main...');
    execSync('git add articles.json sitemap.xml llms.txt uploads/articles', { cwd: WEB_MIJ_DIR, stdio: 'inherit' });
    execSync(`git commit -m "seo: auto-publish article ${newArticle.slug}"`, { cwd: WEB_MIJ_DIR, stdio: 'inherit' });
    execSync('git push origin main', { cwd: WEB_MIJ_DIR, stdio: 'inherit' });
    console.log('🚀 Pushed to GitHub! FTP deploy to cPanel will run automatically.');
  }
}

async function runDaemon() {
  console.log('🟢 MIJ Digital 24/7 SEO Article Worker started (1x/day MYT optimal schedule)');
  const tick = async () => {
    try {
      await main();
    } catch (err) {
      console.error('❌ [Daemon Tick Error]:', err.message);
    }
  };
  await tick();
  setInterval(tick, 15 * 60 * 1000);
}

if (IS_DAEMON) {
  runDaemon();
} else {
  main().catch((err) => {
    console.error('❌ Auto SEO Article failed:', err);
    process.exit(1);
  });
}
