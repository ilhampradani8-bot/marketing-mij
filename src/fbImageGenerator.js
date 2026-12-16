import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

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
  throw new Error('Chromium headless binary tidak ditemukan.');
}

function buildVisualPrompt(title = '', theme = '') {
  const cleanTitle = String(title || 'Custom Web & Business Systems').replace(/\s+/g, ' ').trim().slice(0, 120);
  const cleanTheme = String(theme || 'Modern Malaysian SME digital operations').replace(/\s+/g, ' ').trim().slice(0, 180);
  return `Editorial corporate photography for a modern tech and business agency in Malaysia, depicting "${cleanTitle}" (${cleanTheme}). Clean modern office, warm natural lighting, sleek laptop or minimalist business environment, shallow depth of field, high-end commercial magazine style, photorealistic, no text, no watermark, no logos.`;
}

async function refinePromptWithGemini(title, theme, apiKey) {
  if (!apiKey) return buildVisualPrompt(title, theme);
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `Convert this B2B tech/business topic into a 1-sentence photorealistic editorial photography prompt (max 35 words). No text, no words, no watermarks in the image.\nTopic: ${title}\nAngle: ${theme}`,
                },
              ],
            },
          ],
          generationConfig: { temperature: 0.6, maxOutputTokens: 120 },
        }),
        signal: AbortSignal.timeout(10000),
      }
    );
    if (!res.ok) return buildVisualPrompt(title, theme);
    const data = await res.json();
    const txt = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (txt && txt.length > 15) {
      return `${txt.replace(/["`]/g, '')}, editorial corporate photography, no text, no watermark`;
    }
  } catch {}
  return buildVisualPrompt(title, theme);
}

async function fetchPollinationsBuffer(prompt) {
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=1200&height=630&nologo=true`;
  const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`Pollinations HTTP ${res.status}`);
  const ct = res.headers.get('content-type') || '';
  if (!ct.startsWith('image/')) throw new Error(`Pollinations non-image response: ${ct}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 5000) throw new Error('Pollinations returned empty/tiny image');
  return { buf, mime: ct.split(';')[0] || 'image/jpeg' };
}

async function fetchGeminiImageBuffer(prompt, apiKey) {
  if (!apiKey) throw new Error('GEMINI_API_KEY tidak tersedia untuk fallback gambar');
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseModalities: ['IMAGE'] },
      }),
      signal: AbortSignal.timeout(30000),
    }
  );
  if (!res.ok) throw new Error(`Gemini image HTTP ${res.status}`);
  const data = await res.json();
  const part = data?.candidates?.[0]?.content?.parts?.find((p) => p?.inlineData?.data);
  if (!part?.inlineData?.data) throw new Error('Gemini image tidak mengembalikan data gambar');
  return { buf: Buffer.from(part.inlineData.data, 'base64'), mime: part.inlineData.mimeType || 'image/png' };
}

function buildOverlayHtml({ bgDataUri, title, theme, badge }) {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,800&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1200px;
    height: 630px;
    position: relative;
    overflow: hidden;
    font-family: 'Bricolage Grotesque', 'Inter', sans-serif;
    background: #0D0C0B;
    color: #FFFFFF;
  }
  .bg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .scrim {
    position: absolute;
    inset: 0;
    background: linear-gradient(180deg, rgba(10,12,16,0.22) 0%, rgba(10,12,16,0.52) 45%, rgba(10,12,16,0.92) 88%, rgba(10,12,16,0.97) 100%);
  }
  .content {
    position: relative;
    z-index: 2;
    width: 100%;
    height: 100%;
    padding: 40px 56px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .top {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .badge {
    background: #E2602C;
    color: #fff;
    font-family: 'Inter', sans-serif;
    font-size: 14px;
    font-weight: 700;
    letter-spacing: 0.1em;
    padding: 8px 16px;
    border-radius: 6px;
    text-transform: uppercase;
  }
  .domain {
    font-family: 'Inter', sans-serif;
    font-size: 15px;
    font-weight: 600;
    color: rgba(255,255,255,0.88);
    background: rgba(10,12,16,0.55);
    padding: 7px 14px;
    border-radius: 6px;
    border: 1px solid rgba(255,255,255,0.18);
  }
  .bottom {
    max-width: 980px;
  }
  h1 {
    font-size: 46px;
    line-height: 1.12;
    font-weight: 800;
    letter-spacing: -0.02em;
    color: #FFFFFF;
    text-shadow: 0 2px 16px rgba(0,0,0,0.45);
    margin-bottom: 12px;
  }
  .sub {
    font-family: 'Inter', sans-serif;
    font-size: 20px;
    line-height: 1.4;
    font-weight: 400;
    color: rgba(242,237,228,0.9);
  }
</style>
</head>
<body>
  <img class="bg" src="${bgDataUri}" />
  <div class="scrim"></div>
  <div class="content">
    <div class="top">
      <div class="badge">${escHtml(badge)}</div>
      <div class="domain">mijdigital.my</div>
    </div>
    <div class="bottom">
      <h1>${escHtml(title)}</h1>
      <div class="sub">${escHtml(theme)}</div>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Menghasilkan foto AI (1200x630) dari Pollinations Flux/Sana (fallback Gemini Image),
 * lalu menempelkan overlay teks tema postingan yang tajam via Playwright.
 */
export async function generateFacebookCardImage({
  title,
  theme = '',
  badge = 'MIJ DIGITAL • BUSINESS SYSTEMS',
  geminiApiKey = '',
  publicBaseUrl = 'https://marketing-mij.chainasiaconnect.co.id',
}) {
  const apiKey = geminiApiKey || process.env.GEMINI_API_KEY || '';
  const prompt = await refinePromptWithGemini(title, theme, apiKey);

  let imgData;
  try {
    imgData = await fetchPollinationsBuffer(prompt);
  } catch (err) {
    console.warn('[fbImageGenerator] Pollinations fallback ke Gemini Image:', err.message);
    imgData = await fetchGeminiImageBuffer(prompt, apiKey);
  }

  const bgDataUri = `data:${imgData.mime};base64,${imgData.buf.toString('base64')}`;
  const executablePath = findChromiumExecutable();
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });

  const filename = `fb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.jpg`;
  const outPath = path.join(MEDIA_DIR, filename);

  try {
    const context = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const html = buildOverlayHtml({
      bgDataUri,
      title: String(title || 'Custom Web & Business Systems').slice(0, 95),
      theme: String(theme || 'Engineered for speed, security, and lead conversion.').slice(0, 150),
      badge,
    });
    await page.setContent(html, { waitUntil: 'networkidle' }).catch(async () => {
      await page.setContent(html, { waitUntil: 'load' });
    });
    await page.waitForTimeout(400);
    await page.screenshot({ path: outPath, type: 'jpeg', quality: 90 });
  } finally {
    await browser.close();
  }

  const base = String(publicBaseUrl || '').replace(/\/$/, '');
  return {
    filename,
    outPath,
    mediaUrl: `${base}/media/${filename}`,
  };
}
