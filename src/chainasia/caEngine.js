import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { publishToBuffer } from '../bufferClient.js';
import { CHANNELS } from '../config.js';
import { planInstagramContent } from '../instagram/igContentPlanner.js';
import {
  enrichArticleWithImage,
  fetchTopGoogleAlertFromGmail,
} from '../instagram/igNewsFetcher.js';
import { renderInstagramSlides } from '../instagram/igRenderer.js';
import { getRealtimeSEOContext } from '../seoRealtime.js';
import { callGeminiWithRotation } from '../video/geminiClient.js';
import { caDb, initChainAsiaDB } from './caDb.js';

initChainAsiaDB();

const MEDIA_DIR = '/root/marketing-mij/data/media';
fs.mkdirSync(MEDIA_DIR, { recursive: true });

function escHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function findChromiumExecutable() {
  const cacheDir = '/root/.cache/ms-playwright';
  if (fs.existsSync(cacheDir)) {
    for (const entry of fs.readdirSync(cacheDir)) {
      if (entry.startsWith('chromium_headless_shell-')) {
        const p = path.join(cacheDir, entry, 'chrome-headless-shell-linux64', 'chrome-headless-shell');
        if (fs.existsSync(p)) return p;
      }
    }
  }
  throw new Error('Chromium headless binary tidak ditemukan.');
}

function getRecentCaThemes(limit = 30) {
  const ideas = caDb.prepare('SELECT theme FROM ca_ideas ORDER BY id DESC LIMIT ?').all(limit).map((r) => r.theme);
  const jobs = caDb.prepare('SELECT title FROM ca_jobs ORDER BY id DESC LIMIT ?').all(limit).map((r) => r.title);
  return [...new Set([...ideas, ...jobs].filter(Boolean))];
}

/**
 * Generator ide khusus ChainAsia Connect (@chainasiaconnect.co.id):
 * Fokus pada International Research, Web Engineering, AI Architecture, & Global Digital Standards.
 */
export async function generateChainAsiaIdeas({ count = 4, apiKey = '' } = {}) {
  const recent = getRecentCaThemes(30);
  const seo = await getRealtimeSEOContext('web_design', ['web architecture', 'international research tech', 'enterprise ui ux']).catch(() => ({ keywords: [], trendsMY: [] }));
  const kws = (seo.keywords || []).slice(0, 10).join(', ') || 'web engineering, ui ux architecture, global tech research, enterprise systems';

  const prompt = `You are the Editorial Strategist for ChainAsia Connect (@chainasiaconnect.co.id), an international web engineering, digital research, and UI/UX architecture studio.
Generate ${count} fresh Instagram post ideas (alternating "carousel" and "photo") distinct from local SME operations.

FOCUS PILLARS:
1. International Research & Global Tech Benchmarks
2. High-Converting Web Architecture & Core Web Vitals
3. UI/UX Design Systems & Product Craft
4. Cross-Border Digital Infrastructure & AI Engineering

SEO KEYWORDS: ${kws}
DO NOT REPEAT: ${recent.join(' | ') || 'none'}

Return STRICT JSON array:
[
  {
    "post_type": "carousel" | "photo",
    "pillar": "...",
    "theme": "concise English title (max 80 chars)",
    "hook": "sharp editorial hook (max 75 chars)",
    "angle": "1-sentence research/engineering takeaway"
  }
]`;

  let parsed = [];
  try {
    const res = await callGeminiWithRotation({ apiKey, prompt, json: true, temperature: 0.8 });
    if (Array.isArray(res)) parsed = res;
    else if (Array.isArray(res?.ideas)) parsed = res.ideas;
  } catch {}

  if (!Array.isArray(parsed) || parsed.length === 0) {
    parsed = [
      {
        post_type: 'carousel',
        pillar: 'Web Architecture',
        theme: 'Why Sub-Second Page Speed Wins Global B2B Trust',
        hook: 'Latency is the silent killer of enterprise conversion.',
        angle: 'Global Core Web Vitals benchmarks and practical frontend architecture shifts.',
      },
      {
        post_type: 'photo',
        pillar: 'International Research',
        theme: 'Design Systems Beat One-Off Visual Campaigns',
        hook: 'Consistency is engineering, not guesswork.',
        angle: 'How tokenized UI architecture scales across multi-country web products.',
      },
    ];
  }

  const ins = caDb.prepare('INSERT INTO ca_ideas (post_type, theme, pillar, hook, angle, status) VALUES (?, ?, ?, ?, ?, ?)');
  const out = [];
  for (const [idx, item] of parsed.slice(0, count).entries()) {
    const postType = item.post_type === 'photo' ? 'photo' : (idx % 2 === 1 ? 'photo' : 'carousel');
    const theme = String(item.theme || '').trim().slice(0, 120);
    if (!theme) continue;
    const info = ins.run(postType, theme, String(item.pillar || 'International Research').slice(0, 100), String(item.hook || theme).slice(0, 120), String(item.angle || '').slice(0, 300), 'PENDING');
    out.push({ id: Number(info.lastInsertRowid), post_type: postType, theme });
  }
  return out;
}

/**
 * Membuat postingan Instagram ChainAsia Connect (@chainasiaconnect.co.id)
 * dengan tema default emerald-ink (berbeda dari MIJ Digital).
 */
export async function generateChainAsiaPost({
  ideaId = null,
  engine = 'carousel-factory',
  postType = 'carousel',
  topic = '',
  hook = '',
  angle = '',
  pillar = 'International Research',
  themeStyle = 'emerald-ink',
  apiKey = process.env.GEMINI_API_KEY || '',
  publicBaseUrl = 'https://marketing-mij.chainasiaconnect.co.id',
  publishNow = false,
  dueAt = null,
} = {}) {
  const jobUid = `ca_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const plan = await planInstagramContent({
    engine,
    postType,
    topic,
    hook,
    angle,
    pillar,
    themeStyle: engine === 'carousel-factory' ? (themeStyle || 'emerald-ink') : 'editorial-basic',
    apiKey,
  });

  // Ganti branding MIJ -> ChainAsia Connect pada slide & caption
  const rebrand = (s) => String(s || '')
    .replace(/@mijdigital2026/gi, '@chainasiaconnect.co.id')
    .replace(/mijdigital\.my/gi, 'chainasiaconnect.co.id')
    .replace(/MIJ Digital/gi, 'ChainAsia Connect');

  const brandedSlides = plan.slides.map((sl) => {
    const copy = {};
    for (const [k, v] of Object.entries(sl)) {
      copy[k] = typeof v === 'string' ? rebrand(v) : v;
    }
    return copy;
  });

  const caption = `${rebrand(plan.caption)}\n\n${rebrand(plan.firstComment).replace(/#MIJDigital/gi, '#ChainAsiaConnect')}`.trim().slice(0, 2100);

  const { mediaUrls } = await renderInstagramSlides({
    engine: plan.engine,
    jobUid,
    slides: brandedSlides,
    themeStyle: plan.themeStyle,
    publicBaseUrl,
  });

  const info = caDb.prepare(`
    INSERT INTO ca_jobs (job_uid, idea_id, post_type, theme_style, title, caption, slides_json, media_urls_json, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'READY')
  `).run(jobUid, ideaId, plan.postType, `${plan.engine}:${plan.themeStyle}`, plan.title, caption, JSON.stringify(brandedSlides), JSON.stringify(mediaUrls));
  const jobId = Number(info.lastInsertRowid);

  if (publishNow) {
    await publishChainAsiaJob({ jobId, dueAt });
  }

  return { jobId, jobUid, postType: plan.postType, title: plan.title, slideCount: mediaUrls.length, mediaUrls };
}

/**
 * Mengambil artikel PALING ATAS dari Google Alert "research international" di algojodua2@gmail.com
 * (100% mengabaikan CPNS & ilham pradani), merender carousel 5 slide DENGAN gambar berita.
 */
const ALERT_TOPICS = [
  'research international',
  'reasearch',
  'riset',
  'enterprise digital transformation',
  'AI software engineering',
];

export async function generateChainAsiaResearchNews({
  gmailUser = process.env.GMAIL_CHAINASIA_USER || '',
  gmailPass = process.env.GMAIL_CHAINASIA_APP_PASS || '',
  apiKey = process.env.GEMINI_API_KEY || '',
  publicBaseUrl = 'https://marketing-mij.chainasiaconnect.co.id',
  skipDuplicateCheck = false,
} = {}) {
  let rawArticle = null;
  let matchedTopic = '';
  for (const topic of ALERT_TOPICS) {
    const candidate = await fetchTopGoogleAlertFromGmail({
      user: gmailUser,
      pass: gmailPass,
      subjectFilter: topic,
      excludeKeywords: ['cpns', 'ilham pradani'],
    }).catch(() => null);
    if (!candidate) continue;
    if (!skipDuplicateCheck) {
      const exists = caDb.prepare('SELECT id FROM ca_news_articles WHERE url = ? OR title = ?').get(candidate.url, candidate.title);
      if (exists) continue;
    }
    rawArticle = candidate;
    matchedTopic = topic;
    break;
  }

  if (!rawArticle) {
    return { skipped: true, reason: 'Semua topik alert terbaru sudah pernah diproses' };
  }

  console.log(`[caEngine] Terpilih artikel baru dari topik "${matchedTopic}": ${rawArticle.title}`);
  const article = await enrichArticleWithImage(rawArticle);

  const prompt = `Anda adalah Editor Riset Internasional untuk ChainAsia Connect (@chainasiaconnect.co.id).
Ubah berita riset internasional berikut menjadi Instagram Carousel 5 slide dalam **BAHASA INDONESIA** yang profesional, tajam, dan mudah dipahami.

JUDUL BERITA: ${article.title}
SUMBER: ${article.sourceName}
RINGKASAN: ${article.snippet || article.title}

ATURAN:
- Semua teks slide dan caption WAJIB berbahasa Indonesia yang natural & rapi.
- Kembalikan STRICT JSON:
{
  "coverHeadline": "judul cover tajam maksimal 13 kata",
  "coverSubline": "subjudul singkat maksimal 15 kata",
  "slides": [
    { "tag": "01 / TEMUAN UTAMA", "heading": "maksimal 8 kata", "body": "26-38 kata menjelaskan inti temuan riset" },
    { "tag": "02 / KONTEKS GLOBAL", "heading": "maksimal 8 kata", "body": "26-38 kata mengapa riset ini penting secara global" },
    { "tag": "03 / IMPLIKASI NYATA", "heading": "maksimal 8 kata", "body": "26-38 kata dampak praktisnya ke industri/teknologi" }
  ],
  "closeHeadline": "maksimal 10 kata penutup",
  "closeBody": "18-26 kata ringkasan penutup + ajakan Follow @chainasiaconnect.co.id untuk info teknologi terbaru sesuai topik ini",
  "caption": "130-190 kata dalam Bahasa Indonesia + ajakan Follow @chainasiaconnect.co.id untuk update teknologi & riset terbaru sesuai topik berita ini + Sumber: ${article.sourceName} + #RisetInternasional #ChainAsiaConnect #BeritaRiset #TeknologiGlobal"
}`;

  let plan = null;
  try {
    const res = await callGeminiWithRotation({ apiKey, prompt, json: true, temperature: 0.65 });
    if (res?.coverHeadline && Array.isArray(res.slides) && res.slides.length >= 3 && res.caption) plan = res;
  } catch {}

  if (!plan) {
    plan = {
      coverHeadline: article.title.slice(0, 90),
      coverSubline: `Sorotan riset internasional terbaru dari ${article.sourceName}.`,
      slides: [
        { tag: '01 / TEMUAN UTAMA', heading: 'Inti Temuan Riset Terbaru', body: (article.snippet || article.title).slice(0, 200) },
        { tag: '02 / KONTEKS GLOBAL', heading: 'Mengapa Riset Ini Penting', body: 'Perkembangan riset internasional ini memengaruhi arah standar teknologi, efisiensi sistem, dan adopsi inovasi lintas negara.' },
        { tag: '03 / IMPLIKASI NYATA', heading: 'Pelajaran yang Bisa Diambil', body: 'Memahami tren riset lebih awal membantu tim teknik dan pengambil keputusan beradaptasi sebelum menjadi standar umum.' },
      ],
      closeHeadline: 'Riset Mengubah Data Jadi Arah',
      closeBody: `Ikuti @chainasiaconnect.co.id untuk ringkasan berita riset internasional. Sumber: ${article.sourceName}.`,
      caption: `${article.title}\n\n${article.snippet || ''}\n\nSumber: ${article.sourceName}\n\n#RisetInternasional #ChainAsiaConnect #BeritaRiset #TeknologiGlobal`,
    };
  }

  const hasImg = Boolean(article.imageDataUri);
  const bgImgCss = hasImg
    ? `background-image: linear-gradient(180deg, rgba(11,15,14,0.45) 0%, rgba(11,15,14,0.84) 52%, rgba(11,15,14,0.98) 100%), url('${article.imageDataUri}'); background-size: cover; background-position: center;`
    : `background: radial-gradient(circle at 80% 20%, rgba(16,185,129,0.28), transparent 50%), #0B0F0E;`;
  const thumbHtml = hasImg
    ? `<div class="thumb" style="background-image:url('${article.imageDataUri}')"></div>`
    : `<div class="thumb thumb-fallback">BERITA RISET</div>`;

  const pages = [
    `<div class="slide cover" style="${bgImgCss}">
      <div class="top-row"><span class="badge">RISET INTERNASIONAL</span><span class="pg">01 / 05</span></div>
      <div class="cover-bottom">
        <div class="src">SUMBER: ${escHtml(article.sourceName)}</div>
        <h1>${escHtml(plan.coverHeadline)}</h1>
        <p class="sub">${escHtml(plan.coverSubline)}</p>
        <div class="foot-row"><span>@chainasiaconnect.co.id</span><span class="swipe">GESER →</span></div>
      </div>
    </div>`,
    ...plan.slides.slice(0, 3).map((s, idx) => `
      <div class="slide">
        <div class="top-row"><span class="tag">${escHtml(s.tag)}</span><span class="pg">0${idx + 2} / 05</span></div>
        ${thumbHtml}
        <h2>${escHtml(s.heading)}</h2>
        <div class="rule"></div>
        <p class="body-copy">${escHtml(s.body)}</p>
        <div class="foot-row"><span>@chainasiaconnect.co.id • ${escHtml(article.sourceName)}</span><span class="swipe">GESER →</span></div>
      </div>`),
    `<div class="slide">
      <div class="top-row"><span class="badge">CHAINASIA CONNECT</span><span class="pg">05 / 05</span></div>
      <div class="close-center">
        <h1>${escHtml(plan.closeHeadline)}</h1>
        <div class="rule"></div>
        <p class="body-copy">${escHtml(plan.closeBody)}</p>
        <div class="cta-pill">chainasiaconnect.co.id • @chainasiaconnect.co.id</div>
      </div>
      <div class="foot-row"><span>Sumber: ${escHtml(article.sourceName)}</span><span class="swipe">SIMPAN &amp; BAGIKAN</span></div>
    </div>`,
  ];

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8" />
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,700;12..96,800&display=swap" rel="stylesheet">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #18181b; display: flex; flex-direction: column; gap: 24px; padding: 32px; font-family: 'Bricolage Grotesque', -apple-system, BlinkMacSystemFont, 'Inter', sans-serif; }
  .slide { width: 1080px; height: 1350px; background: #0B0F0E; color: #ECFDF5; padding: 72px 76px; display: flex; flex-direction: column; justify-content: space-between; overflow: hidden; }
  .top-row { display: flex; justify-content: space-between; align-items: center; }
  .badge { background: #10B981; color: #052E16; font-size: 22px; font-weight: 800; letter-spacing: 0.1em; padding: 12px 24px; border-radius: 8px; text-transform: uppercase; }
  .tag { color: #34D399; font-size: 24px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; }
  .pg { font-size: 22px; font-weight: 700; color: #D1FAE5; background: rgba(255,255,255,0.1); padding: 10px 22px; border-radius: 999px; }
  .cover-bottom { display: flex; flex-direction: column; gap: 24px; }
  .src { font-size: 22px; font-weight: 700; letter-spacing: 0.1em; color: #34D399; text-transform: uppercase; }
  h1 { font-size: 64px; line-height: 1.1; font-weight: 800; letter-spacing: -0.02em; }
  .sub { font-size: 32px; line-height: 1.45; color: #CBD5E1; }
  .thumb { width: 100%; height: 320px; border-radius: 20px; background-size: cover; background-position: center; border: 1px solid rgba(16,185,129,0.28); }
  .thumb-fallback { display: flex; align-items: center; justify-content: center; background: #111827; color: #10B981; font-size: 40px; font-weight: 800; letter-spacing: 0.16em; }
  h2 { font-size: 52px; line-height: 1.14; font-weight: 800; margin-top: 8px; }
  .rule { width: 90px; height: 5px; background: #10B981; }
  .body-copy { font-size: 34px; line-height: 1.5; color: #CBD5E1; }
  .close-center { display: flex; flex-direction: column; gap: 28px; }
  .cta-pill { align-self: flex-start; margin-top: 10px; border: 2px solid #10B981; color: #ECFDF5; padding: 18px 34px; border-radius: 14px; font-size: 26px; font-weight: 800; }
  .foot-row { display: flex; justify-content: space-between; align-items: center; border-top: 1px solid rgba(255,255,255,0.14); padding-top: 26px; font-size: 22px; color: #94A3B8; font-weight: 600; }
  .swipe { color: #34D399; font-weight: 800; letter-spacing: 0.08em; }
</style></head><body>${pages.join('\n')}</body></html>`;

  const jobUid = `canews_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const browser = await chromium.launch({
    executablePath: findChromiumExecutable(),
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });

  const mediaUrls = [];
  try {
    const context = await browser.newContext({ viewport: { width: 1200, height: 7500 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    await page.setContent(html, { waitUntil: 'networkidle' }).catch(async () => {
      await page.setContent(html, { waitUntil: 'load' });
    });
    await page.waitForTimeout(1000);
    const boxes = await page.evaluate(() => [...document.querySelectorAll('.slide')].map((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    }));
    for (let i = 0; i < boxes.length; i++) {
      const filename = `${jobUid}_s${i + 1}.png`;
      await page.screenshot({ path: path.join(MEDIA_DIR, filename), clip: boxes[i] });
      mediaUrls.push(`${publicBaseUrl.replace(/\/$/, '')}/media/${filename}`);
    }
  } finally {
    await browser.close().catch(() => {});
  }

  const jobInfo = caDb.prepare(`
    INSERT INTO ca_jobs (job_uid, idea_id, post_type, theme_style, title, caption, slides_json, media_urls_json, status)
    VALUES (?, NULL, 'carousel', 'research-news', ?, ?, ?, ?, 'READY')
  `).run(jobUid, article.title.slice(0, 120), plan.caption.slice(0, 2100), JSON.stringify(plan.slides), JSON.stringify(mediaUrls));
  const jobId = Number(jobInfo.lastInsertRowid);

  caDb.prepare(`
    INSERT OR IGNORE INTO ca_news_articles (source_type, title, url, source_name, image_url, snippet, job_id)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(article.sourceType, article.title, article.url, article.sourceName || '', article.imageUrl || '', article.snippet || '', jobId);

  return { skipped: false, jobId, jobUid, title: article.title, sourceName: article.sourceName, hasImage: hasImg, slideCount: mediaUrls.length, mediaUrls };
}

export async function publishChainAsiaJob({ jobId, dueAt = null, bufferToken = '' } = {}) {
  const job = caDb.prepare('SELECT * FROM ca_jobs WHERE id = ?').get(jobId);
  if (!job) throw new Error(`ChainAsia IG Job #${jobId} tidak ditemukan.`);
  const mediaUrls = JSON.parse(job.media_urls_json || '[]');
  const token = bufferToken || process.env.BUFFER_IG_TOKEN || '';
  const cfg = CHANNELS.ig_chainasia;
  const res = await publishToBuffer({
    token,
    channelId: cfg.channelId,
    service: 'instagram',
    posts: [job.caption],
    mediaUrls,
    dueAt,
  });
  const nextStatus = dueAt ? 'SCHEDULED' : 'PUBLISHED';
  caDb.prepare("UPDATE ca_jobs SET status = ?, buffer_post_id = ?, scheduled_for = ?, error_message = '', updated_at = datetime('now') WHERE id = ?")
    .run(nextStatus, String(res.id || ''), dueAt || '', jobId);
  return { ok: true, jobId, bufferPostId: res.id, status: nextStatus, slideCount: mediaUrls.length };
}
