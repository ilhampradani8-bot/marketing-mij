import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { callGeminiWithRotation } from '../video/geminiClient.js';
import { igDb, initInstagramDB } from './igDb.js';
import {
  enrichArticleWithImage,
  fetchTopGoogleAlertFromGmail,
  fetchTopMalaysiaTechNewsRss,
} from './igNewsFetcher.js';

initInstagramDB();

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
  const candidates = [
    '/root/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell',
    '/root/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell',
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  const cacheDir = '/root/.cache/ms-playwright';
  if (fs.existsSync(cacheDir)) {
    for (const entry of fs.readdirSync(cacheDir)) {
      if (entry.startsWith('chromium_headless_shell-')) {
        const p = path.join(cacheDir, entry, 'chrome-headless-shell-linux64', 'chrome-headless-shell');
        if (fs.existsSync(p)) return p;
      }
    }
  }
  throw new Error('Chromium headless binary tidak ditemukan di /root/.cache/ms-playwright.');
}

async function summarizeNewsForCarousel(article, apiKey = '') {
  const prompt = `You are the Tech News Editor for MIJ Digital (@mijdigital2026, Malaysia).
Turn this Malaysia Tech News article into a crisp 5-slide Instagram News Carousel.

ARTICLE TITLE: ${article.title}
SOURCE: ${article.sourceName}
SNIPPET: ${article.snippet || article.title}
URL: ${article.url}

RULES:
- Keep every slide concise, sharp, and readable on mobile (no walls of text).
- Language: Crisp Malaysian Business English (clear for SME founders & tech leaders).
- Slide 1 (cover): headline (max 14 words), subline (max 16 words).
- Slide 2 (what_happened): heading (max 8 words), body (28-40 words summarizing the core news facts).
- Slide 3 (why_it_matters): heading (max 8 words), body (28-40 words explaining why Malaysian SMEs/businesses should care).
- Slide 4 (action_step): heading (max 8 words), body (28-40 words on how companies can adapt or stay ahead).
- Slide 5 (close): headline (max 10 words), body (18-28 words takeaway).
- caption: 130-190 words summarizing the news + source credit ("Source: ${article.sourceName}") + hashtags.

Return STRICT JSON:
{
  "coverHeadline": "...",
  "coverSubline": "...",
  "slides": [
    { "tag": "01 / THE NEWS", "heading": "...", "body": "..." },
    { "tag": "02 / IMPACT ON SMEs", "heading": "...", "body": "..." },
    { "tag": "03 / NEXT MOVE", "heading": "...", "body": "..." }
  ],
  "closeHeadline": "...",
  "closeBody": "...",
  "caption": "..."
}`;

  try {
    const res = await callGeminiWithRotation({ apiKey, prompt, json: true, temperature: 0.65 });
    if (res && res.coverHeadline && Array.isArray(res.slides) && res.slides.length >= 3 && res.caption) {
      return res;
    }
  } catch (err) {
    console.warn('[igNewsCarousel] Gemini fallback:', err.message);
  }

  return {
    coverHeadline: article.title.slice(0, 90),
    coverSubline: `Key Malaysia tech update from ${article.sourceName} — and what it means for SMEs.`,
    slides: [
      {
        tag: '01 / THE NEWS',
        heading: 'What Just Happened in Malaysia Tech',
        body: (article.snippet || article.title).slice(0, 200),
      },
      {
        tag: '02 / IMPACT ON SMEs',
        heading: 'Why Malaysian Businesses Should Pay Attention',
        body: 'Shifts in Malaysia’s digital ecosystem directly affect how SMEs adopt cloud systems, automation, and customer-facing platforms.',
      },
      {
        tag: '03 / NEXT MOVE',
        heading: 'How Founders Can Stay Ahead',
        body: 'Audit your current workflows early, modernize manual bottlenecks, and ensure your digital infrastructure scales cleanly.',
      },
    ],
    closeHeadline: 'Stay Ahead of Malaysia’s Tech Shift',
    closeBody: `Follow @mijdigital2026 for daily tech & business system briefs. Source: ${article.sourceName}.`,
    caption: `${article.title}\n\n${article.snippet || ''}\n\nWhat this means for Malaysian SMEs: digital infrastructure and workflow agility are becoming non-negotiable.\n\nSource: ${article.sourceName}\n\n#MalaysiaTech #MIJDigital #DigitalMalaysia #BisnesMalaysia #TechNewsMY`,
  };
}

function buildNewsSlideHtml(plan, article) {
  const hasImg = Boolean(article.imageDataUri);
  const bgImgCss = hasImg
    ? `background-image: linear-gradient(180deg, rgba(11,13,18,0.45) 0%, rgba(11,13,18,0.82) 52%, rgba(11,13,18,0.98) 100%), url('${article.imageDataUri}'); background-size: cover; background-position: center;`
    : `background: radial-gradient(circle at 80% 20%, rgba(226,96,44,0.28), transparent 50%), #0D0C0B;`;

  const thumbHtml = hasImg
    ? `<div class="thumb" style="background-image:url('${article.imageDataUri}')"></div>`
    : `<div class="thumb thumb-fallback">MY TECH</div>`;

  const pages = [];

  // Slide 1: Hero Cover with News Image
  pages.push(`
    <div class="slide cover" style="${bgImgCss}">
      <div class="top-row">
        <span class="badge">TECH NEWS • MALAYSIA</span>
        <span class="pg">01 / 05</span>
      </div>
      <div class="cover-bottom">
        <div class="src">SOURCE: ${escHtml(article.sourceName)}</div>
        <h1>${escHtml(plan.coverHeadline)}</h1>
        <p class="sub">${escHtml(plan.coverSubline)}</p>
        <div class="foot-row">
          <span>@mijdigital2026</span>
          <span class="swipe">SWIPE →</span>
        </div>
      </div>
    </div>
  `);

  // Slides 2-4: Body slides with news image thumbnail strip
  plan.slides.slice(0, 3).forEach((s, idx) => {
    const pgNum = `0${idx + 2} / 05`;
    pages.push(`
      <div class="slide body-slide">
        <div class="top-row">
          <span class="tag">${escHtml(s.tag)}</span>
          <span class="pg">${pgNum}</span>
        </div>
        ${thumbHtml}
        <h2>${escHtml(s.heading)}</h2>
        <div class="rule"></div>
        <p class="body-copy">${escHtml(s.body)}</p>
        <div class="foot-row">
          <span>@mijdigital2026 • ${escHtml(article.sourceName)}</span>
          <span class="swipe">SWIPE →</span>
        </div>
      </div>
    `);
  });

  // Slide 5: Close
  pages.push(`
    <div class="slide close-slide">
      <div class="top-row">
        <span class="badge">MIJ DIGITAL BRIEF</span>
        <span class="pg">05 / 05</span>
      </div>
      <div class="close-center">
        <h1>${escHtml(plan.closeHeadline)}</h1>
        <div class="rule"></div>
        <p class="body-copy">${escHtml(plan.closeBody)}</p>
        <div class="cta-pill">mijdigital.my • @mijdigital2026</div>
      </div>
      <div class="foot-row">
        <span>Source: ${escHtml(article.sourceName)}</span>
        <span class="swipe">SAVE & SHARE</span>
      </div>
    </div>
  `);

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,700;12..96,800&display=swap" rel="stylesheet">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #18181b; display: flex; flex-direction: column; gap: 24px; padding: 32px; font-family: 'Bricolage Grotesque', -apple-system, BlinkMacSystemFont, 'Inter', sans-serif; }
  .slide { width: 1080px; height: 1350px; background: #0D0C0B; color: #F2EDE4; padding: 72px 76px; display: flex; flex-direction: column; justify-content: space-between; position: relative; overflow: hidden; }
  .top-row { display: flex; justify-content: space-between; align-items: center; }
  .badge { background: #E2602C; color: #fff; font-size: 22px; font-weight: 800; letter-spacing: 0.1em; padding: 12px 24px; border-radius: 8px; text-transform: uppercase; }
  .tag { color: #E2602C; font-size: 24px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; }
  .pg { font-size: 22px; font-weight: 700; color: #D4CFC7; background: rgba(255,255,255,0.1); padding: 10px 22px; border-radius: 999px; }
  .cover-bottom { display: flex; flex-direction: column; gap: 24px; }
  .src { font-size: 22px; font-weight: 700; letter-spacing: 0.1em; color: #F59E0B; text-transform: uppercase; }
  h1 { font-size: 66px; line-height: 1.1; font-weight: 800; letter-spacing: -0.02em; }
  .sub { font-size: 32px; line-height: 1.45; color: #D4CFC7; }
  .thumb { width: 100%; height: 320px; border-radius: 20px; background-size: cover; background-position: center; border: 1px solid rgba(255,255,255,0.14); }
  .thumb-fallback { display: flex; align-items: center; justify-content: center; background: #1B1917; color: #E2602C; font-size: 42px; font-weight: 800; letter-spacing: 0.16em; }
  h2 { font-size: 52px; line-height: 1.14; font-weight: 800; margin-top: 8px; }
  .rule { width: 90px; height: 5px; background: #E2602C; }
  .body-copy { font-size: 34px; line-height: 1.5; color: #D4CFC7; }
  .close-center { display: flex; flex-direction: column; gap: 28px; }
  .cta-pill { align-self: flex-start; margin-top: 10px; border: 2px solid #E2602C; color: #F2EDE4; padding: 18px 34px; border-radius: 14px; font-size: 28px; font-weight: 800; }
  .foot-row { display: flex; justify-content: space-between; align-items: center; border-top: 1px solid rgba(255,255,255,0.14); padding-top: 26px; font-size: 22px; color: #9A938A; font-weight: 600; }
  .swipe { color: #E2602C; font-weight: 800; letter-spacing: 0.08em; }
</style>
</head>
<body>
${pages.join('\n')}
</body>
</html>`;
}

/**
 * Mengambil berita paling atas dari Google Alert Gmail (atau fallback Google News RSS MY),
 * merender carousel 5 slide DENGAN gambar berita, dan menyimpannya ke ig_jobs + ig_news_articles.
 */
export async function generateNewsCarouselPost({
  gmailUser = process.env.GMAIL_ALERT_USER || '',
  gmailPass = process.env.GMAIL_ALERT_APP_PASS || '',
  apiKey = process.env.GEMINI_API_KEY || '',
  publicBaseUrl = 'https://marketing-mij.chainasiaconnect.co.id',
  allowRssFallback = true,
  skipDuplicateCheck = false,
} = {}) {
  let rawArticle = await fetchTopGoogleAlertFromGmail({ user: gmailUser, pass: gmailPass }).catch(() => null);
  if (!rawArticle && allowRssFallback) {
    rawArticle = await fetchTopMalaysiaTechNewsRss();
  }
  if (!rawArticle) {
    throw new Error('Tidak ada berita Google Alert baru maupun RSS Tech Malaysia.');
  }

  const article = await enrichArticleWithImage(rawArticle);

  if (!skipDuplicateCheck) {
    const exists = igDb.prepare('SELECT id FROM ig_news_articles WHERE url = ? OR title = ?').get(article.url, article.title);
    if (exists) {
      return { skipped: true, reason: 'Berita sudah pernah diproses', article };
    }
  }

  const plan = await summarizeNewsForCarousel(article, apiKey);
  const jobUid = `ignews_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const executablePath = findChromiumExecutable();
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });

  const mediaUrls = [];
  const filePaths = [];
  try {
    const html = buildNewsSlideHtml(plan, article);
    const context = await browser.newContext({
      viewport: { width: 1200, height: 7500 },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    await page.setContent(html, { waitUntil: 'networkidle' }).catch(async () => {
      await page.setContent(html, { waitUntil: 'load' });
    });
    await page.waitForTimeout(1000);

    const boxes = await page.evaluate(() => {
      return [...document.querySelectorAll('.slide')].map((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height };
      });
    });

    for (let i = 0; i < boxes.length; i++) {
      const filename = `${jobUid}_s${i + 1}.png`;
      const outPath = path.join(MEDIA_DIR, filename);
      await page.screenshot({ path: outPath, clip: boxes[i] });
      filePaths.push(outPath);
      mediaUrls.push(`${publicBaseUrl.replace(/\/$/, '')}/media/${filename}`);
    }
  } finally {
    await browser.close().catch(() => {});
  }

  const insJob = igDb.prepare(`
    INSERT INTO ig_jobs (
      job_uid, idea_id, post_type, theme_style, title, caption,
      first_comment, slides_json, media_urls_json, status
    ) VALUES (?, NULL, 'carousel', 'news-carousel', ?, ?, '', ?, ?, 'READY')
  `);
  const jobInfo = insJob.run(
    jobUid,
    article.title.slice(0, 120),
    plan.caption.slice(0, 2100),
    JSON.stringify(plan.slides),
    JSON.stringify(mediaUrls)
  );
  const jobId = Number(jobInfo.lastInsertRowid);

  igDb.prepare(`
    INSERT OR IGNORE INTO ig_news_articles (source_type, title, url, source_name, image_url, snippet, job_id)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    article.sourceType,
    article.title,
    article.url,
    article.sourceName || '',
    article.imageUrl || '',
    article.snippet || '',
    jobId
  );

  return {
    skipped: false,
    jobId,
    jobUid,
    sourceType: article.sourceType,
    title: article.title,
    sourceName: article.sourceName,
    articleUrl: article.url,
    hasImage: Boolean(article.imageDataUri),
    imageUrl: article.imageUrl,
    slideCount: mediaUrls.length,
    mediaUrls,
    filePaths,
  };
}
