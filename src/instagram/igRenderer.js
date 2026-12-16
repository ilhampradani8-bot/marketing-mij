import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { render as renderHtmlCarousel } from './vendor/render.mjs';

const MEDIA_DIR = '/root/marketing-mij/data/media';
const HCR_TEMPLATE_PATH = '/root/marketing-mij/src/instagram/vendor/basic.html';
fs.mkdirSync(MEDIA_DIR, { recursive: true });

const THEMES = {
  'terracotta-obsidian': {
    bg: '#0D0C0B',
    ink: '#F2EDE4',
    dim: '#9A938A',
    accent: '#E2602C',
    line: '#262320',
    bodyBg: '#1A1A1A',
  },
  'emerald-ink': {
    bg: '#0B0F0E',
    ink: '#ECFDF5',
    dim: '#94A3B8',
    accent: '#10B981',
    line: '#1E293B',
    bodyBg: '#111827',
  },
  'cobalt-cream': {
    bg: '#F7F4EF',
    ink: '#141413',
    dim: '#6B6F76',
    accent: '#2563EB',
    line: '#DFDAD0',
    bodyBg: '#E5E0D8',
  },
};

function escHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatBody(str) {
  return escHtml(str)
    .replace(/&lt;b&gt;/gi, '<b>')
    .replace(/&lt;\/b&gt;/gi, '</b>');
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

function buildCarouselFactoryHtml(slides, themeName = 'terracotta-obsidian', bgImageUrl = '') {
  const t = THEMES[themeName] || THEMES['terracotta-obsidian'];

  const bgLayer = bgImageUrl
    ? `<img class="bg-photo" src="${escHtml(bgImageUrl)}" /><div class="bg-scrim"></div>`
    : '';

  const slidesHtml = slides.map((s, idx) => {
    const num = String(idx + 1).padStart(2, '0');
    const tag = escHtml(s.tag || `@mijdigital2026 / ${num}`);
    const foot = s.foot ? `<div class="foot">${escHtml(s.foot)}</div>` : '';

    if (s.kind === 'hook' || s.kind === 'close') {
      const main = escHtml(s.titleMain || s.heading || '');
      const accent = escHtml(s.titleAccent || '');
      return `
        <div class="slide">
          ${idx === 0 ? bgLayer : ''}
          <div class="tag">${tag}</div>
          <h1>${main}${accent ? `<br><span class="acc">${accent}</span>` : ''}</h1>
          ${foot}
          <div class="num">${num}</div>
        </div>`;
    }

    const heading = escHtml(s.heading || '');
    const serifLine = s.serifLine ? `<p class="ser">${escHtml(s.serifLine)}</p><div class="rule"></div>` : '<div class="rule"></div>';
    const body = s.body ? `<p>${formatBody(s.body)}</p>` : '';

    return `
      <div class="slide">
        ${bgImageUrl ? bgLayer : ''}
        <div class="tag">${tag}</div>
        <h2>${heading}</h2>
        ${serifLine}
        ${body}
        ${foot}
        <div class="num">${num}</div>
      </div>`;
  }).join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,700;12..96,800&family=Spectral:ital@1&display=swap" rel="stylesheet">
<style>
  :root{
    --bg:${t.bg};
    --ink:${t.ink};
    --dim:${t.dim};
    --accent:${t.accent};
    --line:${t.line};
    --display:'Bricolage Grotesque', -apple-system, BlinkMacSystemFont, 'Inter', sans-serif;
    --serif:'Spectral', Georgia, serif;
  }
  *{margin:0;padding:0;box-sizing:border-box}
  body{background:${t.bodyBg};display:flex;flex-direction:column;align-items:center;gap:24px;padding:48px}
  .slide{width:420px;height:525px;background:var(--bg);color:var(--ink);position:relative;overflow:hidden;
    padding:36px 32px;display:flex;flex-direction:column;font-family:var(--display)}
  .bg-photo{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0.28;z-index:0}
  .bg-scrim{position:absolute;inset:0;background:linear-gradient(180deg,rgba(12,18,16,0.55) 0%,rgba(12,18,16,0.86) 65%,rgba(12,18,16,0.95) 100%);z-index:0}
  .tag{font-size:9px;letter-spacing:.28em;color:var(--dim);text-transform:uppercase;font-weight:700;position:relative;z-index:1}
  .num{position:absolute;right:14px;bottom:8px;font-size:120px;font-weight:800;line-height:1;
    color:transparent;-webkit-text-stroke:1px var(--line);pointer-events:none;user-select:none}
  h1{font-weight:800;font-size:40px;line-height:1.06;margin-top:auto;position:relative;z-index:1}
  h2{font-weight:800;font-size:31px;line-height:1.12;margin:18px 0 14px;position:relative;z-index:1}
  p{font-size:14.5px;line-height:1.68;color:var(--dim);position:relative;z-index:1}
  p b{color:var(--ink);font-weight:700}
  .ser{font-family:var(--serif);font-style:italic;font-size:17.5px;color:var(--ink);line-height:1.55;position:relative;z-index:1}
  .acc{color:var(--accent)}
  .rule{height:2px;width:46px;background:var(--accent);margin:16px 0;position:relative;z-index:1}
  .foot{margin-top:auto;font-size:10px;letter-spacing:.12em;color:var(--dim);position:relative;z-index:1}
</style>
</head>
<body>
${slidesHtml}
</body>
</html>`;
}

async function renderWithHtmlCarousel({ jobUid, slides, publicBaseUrl }) {
  const templatesHtml = fs.readFileSync(HCR_TEMPLATE_PATH, 'utf8');
  const chrome = findChromiumExecutable();
  const outDir = path.join('/tmp', `cr_${jobUid}`);
  fs.rmSync(outDir, { recursive: true, force: true });

  const manifest = await renderHtmlCarousel({
    post: { footer: '@mijdigital2026', cards: slides },
    templatesHtml,
    outDir,
    chrome,
    minPages: slides.length === 1 ? 1 : 2,
    maxPages: 10,
    minTailLines: 3,
    video: false,
  });

  const mediaUrls = [];
  const filePaths = [];
  try {
    for (let i = 0; i < manifest.images.length; i++) {
      const img = manifest.images[i];
      const srcPath = path.join(outDir, img.file);
      const destName = `${jobUid}_s${i + 1}.jpg`;
      const destPath = path.join(MEDIA_DIR, destName);
      fs.copyFileSync(srcPath, destPath);
      filePaths.push(destPath);
      mediaUrls.push(`${publicBaseUrl.replace(/\/$/, '')}/media/${destName}`);
    }
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
  return { mediaUrls, filePaths };
}

async function renderWithCarouselFactory({ jobUid, slides, themeStyle, publicBaseUrl, bgImageUrl = '' }) {
  const executablePath = findChromiumExecutable();
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });

  const mediaUrls = [];
  const filePaths = [];
  try {
    const html = buildCarouselFactoryHtml(slides, themeStyle, bgImageUrl);
    const scale = 1080 / 420;
    const context = await browser.newContext({
      viewport: { width: 540, height: slides.length * 600 + 200 },
      deviceScaleFactor: scale,
    });
    const page = await context.newPage();
    await page.setContent(html, { waitUntil: 'networkidle' }).catch(async () => {
      await page.setContent(html, { waitUntil: 'load' });
    });
    await page.waitForTimeout(1200);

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
  return { mediaUrls, filePaths };
}

/** Mengambil 1 foto relevan dari Pixabay API berdasarkan kata kunci. */
export async function fetchPixabayBackground(query = 'modern business technology', apiKey = '') {
  const key = apiKey || process.env.PIXABAY_API_KEY || '';
  if (!key) return '';
  try {
    const url = `https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(query)}&image_type=photo&orientation=vertical&per_page=5&safesearch=true`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return '';
    const data = await res.json();
    const hits = Array.isArray(data?.hits) ? data.hits : [];
    if (hits.length === 0) return '';
    const pick = hits[Math.floor(Math.random() * Math.min(3, hits.length))];
    return pick.largeImageURL || pick.webformatURL || '';
  } catch {
    return '';
  }
}

/**
 * Merender slide menggunakan engine yang dipilih ('carousel-factory' atau 'html-carousel-renderer').
 */
export async function renderInstagramSlides({
  engine = 'carousel-factory',
  jobUid,
  slides,
  themeStyle = 'terracotta-obsidian',
  publicBaseUrl = 'https://marketing-mij.chainasiaconnect.co.id',
  bgImageUrl = '',
}) {
  if (engine === 'html-carousel-renderer') {
    return renderWithHtmlCarousel({ jobUid, slides, publicBaseUrl });
  }
  return renderWithCarouselFactory({ jobUid, slides, themeStyle, publicBaseUrl, bgImageUrl });
}
