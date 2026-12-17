import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { chromium } from 'playwright-core';
import { callGeminiWithRotation } from '../video/geminiClient.js';
import { fbReelsDb } from './fbReelsDb.js';

const execFileAsync = promisify(execFile);

const MEDIA_DIR = '/root/marketing-mij/data/media';
const CUSTOM_MUSIC_DIR = '/root/marketing-mij/data/music';
const FALLBACK_MUSIC_DIR = '/root/MoneyPrinterTurbo/resource/songs';
const TEMP_DIR = '/root/marketing-mij/data/tmp_fb_reels';

fs.mkdirSync(MEDIA_DIR, { recursive: true });
fs.mkdirSync(CUSTOM_MUSIC_DIR, { recursive: true });
fs.mkdirSync(TEMP_DIR, { recursive: true });

export const REEL_CATEGORIES = [
  {
    id: 'psychology_facts',
    label: 'PSYCHOLOGY TRICKS',
    promptTopic: 'Psychology Facts & Human Behavior (body language, subconscious habits, social dynamics, focus, emotional intelligence)',
    bgQueries: ['waterfall forest', 'neon city night', 'rainy window night', 'misty mountain', 'calm ocean waves', 'aurora borealis'],
  },
  {
    id: 'general_facts',
    label: 'MIND-BLOWING FACTS',
    promptTopic: 'Surprising General Science, Everyday Life & Human Body Facts that make people say "I never knew that!"',
    bgQueries: ['space nebula stars', 'city rain night', 'clouds timelapse', 'lightning storm', 'sunrise mountain', 'tokyo night street'],
  },
  {
    id: 'world_facts',
    label: 'WORLD SECRETS',
    promptTopic: 'Fascinating World Facts, Geography, Ancient Wonders & Unusual Cultural Facts from around the globe',
    bgQueries: ['aerial island ocean', 'desert dunes sunset', 'mountain valley', 'tropical waterfall', 'european street night', 'canyon aerial'],
  },
  {
    id: 'animal_facts',
    label: 'WILDLIFE FACTS',
    promptTopic: 'Unique & Amazing Animal Facts (smart survival instincts, ocean creatures, birds, wildlife behavior)',
    bgQueries: ['ocean underwater', 'forest trees sunlight', 'eagle flying sky', 'river forest', 'savanna sunset', 'wolf forest'],
  },
  {
    id: 'business_tips',
    label: 'BUSINESS PSYCHOLOGY',
    promptTopic: 'Business Psychology & Buyer Behavior for Founders and SMEs (why clients trust premium brands over cheap ones, perceived value, subconscious friction that kills conversions, hidden psychology of customer retention)',
    bgQueries: ['modern office night', 'city skyline sunset', 'laptop desk aesthetic', 'luxury architecture', 'tokyo night street', 'coffee desk minimal'],
  },
  {
    id: 'negotiation_dark_psych',
    label: 'DARK PSYCHOLOGY & NEGOTIATION',
    promptTopic: 'Dark Psychology & High-Stakes Negotiation Tactics (anchoring price perception, strategic silence, reverse psychology with clients, reading micro-hesitations, making people feel it was their idea)',
    bgQueries: ['chess dark moody', 'rainy window night', 'dark city highway', 'neon street night', 'luxury car night', 'misty mountain dark'],
  },
];

const ACCENT_PALETTES = [
  { id: 'amber', accent: '#fbbf24', pillBg: 'rgba(0, 0, 0, 0.62)' },
  { id: 'cyan', accent: '#38bdf8', pillBg: 'rgba(8, 15, 28, 0.64)' },
  { id: 'emerald', accent: '#34d399', pillBg: 'rgba(6, 18, 14, 0.64)' },
  { id: 'coral', accent: '#fb7185', pillBg: 'rgba(20, 8, 12, 0.64)' },
  { id: 'terracotta', accent: '#e2602c', pillBg: 'rgba(13, 12, 11, 0.65)' },
];

let lastLayoutMode = '';
let lastPaletteId = '';
function pickVisualStyle() {
  const modes = ['editorial_quote', 'single_card_story', 'clean_list'];
  const availModes = modes.filter((m) => m !== lastLayoutMode);
  const layoutMode = availModes[Math.floor(Math.random() * availModes.length)];

  const availPalettes = ACCENT_PALETTES.filter((p) => p.id !== lastPaletteId);
  const palette = availPalettes[Math.floor(Math.random() * availPalettes.length)];

  lastLayoutMode = layoutMode;
  lastPaletteId = palette.id;
  return { layoutMode, ...palette };
}

async function getAudioDurationSec(filePath) {
  try {
    const { stdout } = await execFileAsync('ffprobe', [
      '-v', 'error',
      '-show_entries', 'format=duration',
      '-of', 'default=noprint_wrappers=1:nokey=1',
      filePath,
    ], { timeout: 10000 });
    const d = parseFloat(String(stdout || '').trim());
    return Number.isFinite(d) && d > 0 ? d : 30;
  } catch {
    return 30;
  }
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

function escHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function pickNextCategory() {
  const lastRow = fbReelsDb.prepare('SELECT category FROM fb_reels_ideas ORDER BY id DESC LIMIT 1').get()
    || fbReelsDb.prepare('SELECT category FROM fb_reels_jobs ORDER BY id DESC LIMIT 1').get();
  const lastIdx = REEL_CATEGORIES.findIndex((c) => c.id === lastRow?.category);
  const nextIdx = (lastIdx + 1) % REEL_CATEGORIES.length;
  return REEL_CATEGORIES[nextIdx];
}

function getRecentTitles(limit = 35) {
  const ideaTitles = fbReelsDb
    .prepare('SELECT header_sub FROM fb_reels_ideas ORDER BY id DESC LIMIT ?')
    .all(limit)
    .map((r) => r.header_sub);
  if (ideaTitles.length >= limit) return ideaTitles;
  const jobTitles = fbReelsDb
    .prepare('SELECT header_sub FROM fb_reels_jobs ORDER BY id DESC LIMIT ?')
    .all(limit)
    .map((r) => r.header_sub);
  return [...new Set([...ideaTitles, ...jobTitles])].slice(0, limit);
}

function getUsedPixabayIds(limit = 40) {
  return new Set(
    fbReelsDb
      .prepare("SELECT pixabay_video_id FROM fb_reels_jobs WHERE pixabay_video_id != '' ORDER BY id DESC LIMIT ?")
      .all(limit)
      .map((r) => String(r.pixabay_video_id))
  );
}

function pickMusicFile() {
  const listMp3 = (dir) => {
    if (!fs.existsSync(dir)) return [];
    return fs
      .readdirSync(dir)
      .filter((f) => /\.(mp3|m4a|wav)$/i.test(f))
      .map((f) => path.join(dir, f));
  };

  const customTracks = listMp3(CUSTOM_MUSIC_DIR);
  const pool = customTracks.length > 0 ? customTracks : listMp3(FALLBACK_MUSIC_DIR);
  if (pool.length === 0) {
    throw new Error('Tidak ada file musik MP3 di data/music maupun MoneyPrinterTurbo/resource/songs.');
  }

  const recentMusic = new Set(
    fbReelsDb
      .prepare("SELECT music_file FROM fb_reels_jobs WHERE music_file != '' ORDER BY id DESC LIMIT 10")
      .all()
      .map((r) => r.music_file)
  );

  const fresh = pool.filter((p) => !recentMusic.has(p));
  const candidates = fresh.length > 0 ? fresh : pool;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

async function generateReelContent(category, geminiApiKey, layoutMode = 'editorial_quote') {
  const recentTitles = getRecentTitles(35);
  const avoidText = recentTitles.length > 0
    ? `\nAVOID repeating any of these recent topics:\n- ${recentTitles.join('\n- ')}`
    : '';

  const prompt = layoutMode === 'editorial_quote'
    ? `You are a viral English Reels creator (like minimalist editorial quote pages on IG/FB) targeting a US / Global audience.
Category: ${category.promptTopic}
${avoidText}

Create 1 punchy, relatable, high-retention editorial quote/fact Reel meant to be read in 12-15 seconds.
Rules:
1. headerTop: Short 1-2 word topic tag (e.g. "${category.label}").
2. headerSub: Short 3-6 word internal title for tracking (e.g. "WHY QUIET PEOPLE WIN").
3. mainQuote: One powerful, natural-sounding sentence (10-18 words). Wrap 1 to 3 key punchline words in <b>...</b> so they highlight in accent color. Example: "The more you explain your achievements, the more you look like a <b>liar</b>."
4. subLine: One short italic twist or deeper truth underneath (8-16 words). Example: "Not because you are lying. Because they are not ready to accept it."
5. caption: Engaging 1-2 sentence caption + 3-4 English hashtags.

Return STRICT JSON only:
{
  "headerTop": "...",
  "headerSub": "...",
  "mainQuote": "...",
  "subLine": "...",
  "caption": "..."
}`
    : layoutMode === 'single_card_story'
    ? `You are a viral English Facebook Reels creator (high-retention single-card reading Reels) targeting a US / Global audience.
Category: ${category.promptTopic}
${avoidText}

Create 1 high-retention "single-card" Reel (either 6-7 quick practical tips OR 4-5 short emotional/eye-opening paragraphs) that makes viewers pause to read all the way to the end.
Rules:
1. headerTop: Short 2-4 word uppercase hook title (e.g. "PSYCHOLOGY HABITS", "EVERYDAY LIFE TRUTHS").
2. headerSub: Punchy uppercase headline (5-8 words, e.g. "EVERYDAY HABITS THAT MAKE LIFE EASIER").
3. lines: Array of 5 to 7 short, crisp centered lines/paragraphs (10-18 words each). Keep them super clear and easy to skim.
4. caption: Engaging 1-2 sentence caption + 3-4 relevant English hashtags.

Return STRICT JSON only:
{
  "headerTop": "...",
  "headerSub": "...",
  "lines": ["...", "..."],
  "caption": "..."
}`
    : `You are a viral Facebook Reels content creator targeting a US / Global English-speaking audience.
Category: ${category.promptTopic}
${avoidText}

Create 1 clean, fast-reading listicle Reels script designed to be read in 16-18 seconds on a phone screen.
Rules:
1. headerTop: Short 2-3 word uppercase label (e.g. "${category.label}:").
2. headerSub: Punchy, curiosity-inducing uppercase title (4-7 words).
3. items: Exactly 4 or 5 numbered points. Each item has:
   - title: Bold hook (3-6 words, e.g. "1. THEIR FEET DON'T LIE.")
   - desc: Crisp 1-line explanation (6-11 words max).
4. caption: Engaging 1-2 sentence caption + 3-4 relevant English hashtags.

Return STRICT JSON only:
{
  "headerTop": "...",
  "headerSub": "...",
  "items": [
    { "title": "1. ...", "desc": "..." }
  ],
  "caption": "..."
}`;

  const parsed = await callGeminiWithRotation({
    apiKey: geminiApiKey,
    prompt,
    json: true,
    temperature: 0.88,
  });

  if (layoutMode === 'editorial_quote' && parsed?.mainQuote) {
    return {
      layoutMode: 'editorial_quote',
      headerTop: String(parsed.headerTop || category.label).toUpperCase(),
      headerSub: String(parsed.headerSub || parsed.mainQuote.replace(/<[^>]+>/g, '').slice(0, 60)).toUpperCase(),
      items: [{ title: String(parsed.mainQuote).trim(), desc: String(parsed.subLine || '').trim() }],
      caption: String(parsed.caption || `${parsed.headerSub} #facts #reels`).trim(),
    };
  }

  if (layoutMode === 'single_card_story' && Array.isArray(parsed?.lines) && parsed.lines.length >= 4) {
    return {
      layoutMode: 'single_card_story',
      headerTop: String(parsed.headerTop || category.label).toUpperCase(),
      headerSub: String(parsed.headerSub || parsed.headerTop).toUpperCase(),
      items: parsed.lines.slice(0, 7).map((ln) => ({ title: String(ln).trim(), desc: '' })),
      caption: String(parsed.caption || `${parsed.headerSub} #facts #reels`).trim(),
    };
  }

  if (parsed?.headerSub && Array.isArray(parsed.items) && parsed.items.length >= 4) {
    return {
      layoutMode: 'clean_list',
      headerTop: String(parsed.headerTop || `${category.label}:`).toUpperCase(),
      headerSub: String(parsed.headerSub).toUpperCase(),
      items: parsed.items.slice(0, 5).map((it, i) => ({
        title: String(it.title || `${i + 1}. FACT`).toUpperCase(),
        desc: String(it.desc || '').trim(),
      })),
      caption: String(parsed.caption || `${parsed.headerSub} #facts #reels`).trim(),
    };
  }

  throw new Error('Gagal generate konten FB Reels (format JSON tidak lengkap).');
}

async function fetchPixabayVerticalVideos(category, pixabayApiKey, count = 1) {
  if (!pixabayApiKey) throw new Error('PIXABAY_API_KEY belum dikonfigurasi.');
  const usedIds = getUsedPixabayIds(40);
  const queries = [...category.bgQueries].sort(() => Math.random() - 0.5);
  const results = [];
  const pickedIds = new Set();

  for (const q of queries) {
    if (results.length >= count) break;
    const url = `https://pixabay.com/api/videos/?key=${encodeURIComponent(pixabayApiKey)}&q=${encodeURIComponent(q)}&per_page=15&safesearch=true`;
    const res = await fetch(url);
    if (!res.ok) continue;
    const data = await res.json();
    const hits = Array.isArray(data.hits) ? data.hits : [];

    const candidates = hits.filter((h) => !usedIds.has(String(h.id)) && !pickedIds.has(String(h.id)));
    const pool = (candidates.length > 0 ? candidates : hits).filter((h) => !pickedIds.has(String(h.id)));
    if (pool.length === 0) continue;

    const vertical = pool.filter((h) => {
      const v = h.videos?.medium || h.videos?.large || h.videos?.small;
      return v && v.height >= v.width;
    });
    const sourceList = (vertical.length > 0 ? vertical : pool).sort(() => Math.random() - 0.5);
    for (const chosen of sourceList) {
      if (results.length >= count) break;
      const videoObj = chosen.videos?.large || chosen.videos?.medium || chosen.videos?.small;
      if (videoObj?.url) {
        pickedIds.add(String(chosen.id));
        results.push({
          videoId: String(chosen.id),
          query: q,
          downloadUrl: videoObj.url,
        });
      }
    }
  }

  if (results.length === 0) {
    throw new Error('Tidak menemukan video background yang cocok di Pixabay.');
  }
  return results;
}

function formatHighlight(str) {
  return escHtml(str)
    .replace(/&lt;b&gt;/gi, '<span class="hl">')
    .replace(/&lt;\/b&gt;/gi, '</span>');
}

async function renderTransparentOverlayPng(content, outPngPath, style) {
  const isEditorial = content.layoutMode === 'editorial_quote' || (content.items?.length === 1 && content.items[0]?.title);
  const isSingleCard = content.layoutMode === 'single_card_story' || (content.items?.length >= 4 && !content.items[0]?.desc);

  const html = isEditorial
    ? `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700;12..96,800&family=Spectral:ital@1&display=swap" rel="stylesheet">
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body {
    width: 1080px;
    height: 1920px;
    background: transparent;
    font-family: 'Bricolage Grotesque', 'Inter', 'Segoe UI', sans-serif;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: flex-start;
    padding: 200px 100px 220px;
  }
  .tag {
    font-size: 26px;
    font-weight: 700;
    letter-spacing: 5px;
    text-transform: uppercase;
    color: ${style.accent};
    margin-bottom: 36px;
    text-shadow: 0 3px 14px rgba(0,0,0,0.85);
  }
  .main-quote {
    font-size: 74px;
    font-weight: 800;
    line-height: 1.15;
    letter-spacing: -1px;
    color: #ffffff;
    text-shadow: 0 6px 28px rgba(0,0,0,0.92);
  }
  .hl { color: ${style.accent}; }
  .sub-line {
    margin-top: 48px;
    font-family: 'Spectral', Georgia, serif;
    font-style: italic;
    font-size: 40px;
    line-height: 1.45;
    color: rgba(255, 255, 255, 0.92);
    text-shadow: 0 4px 18px rgba(0,0,0,0.92);
  }
  .brand {
    position: absolute;
    bottom: 150px;
    left: 0;
    right: 0;
    text-align: center;
    font-size: 28px;
    font-weight: 700;
    letter-spacing: 1px;
    color: rgba(255, 255, 255, 0.85);
    text-shadow: 0 2px 10px rgba(0,0,0,0.9);
  }
</style>
</head>
<body>
  <div class="tag">${escHtml(content.headerTop)}</div>
  <div class="main-quote">${formatHighlight(content.items[0].title)}</div>
  ${content.items[0].desc ? `<div class="sub-line">${escHtml(content.items[0].desc)}</div>` : ''}
  <div class="brand">@mijdigital.my</div>
</body>
</html>`
    : isSingleCard
    ? `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700;12..96,800&family=Inter:wght@500;600&display=swap" rel="stylesheet">
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body {
    width: 1080px;
    height: 1920px;
    background: transparent;
    font-family: 'Inter', 'Segoe UI', sans-serif;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    padding: 170px 88px 180px;
  }
  .top-handle {
    font-size: 24px;
    font-weight: 700;
    color: rgba(255,255,255,0.9);
    background: rgba(0,0,0,0.55);
    padding: 8px 22px;
    border-radius: 999px;
    margin-bottom: 18px;
    align-self: flex-end;
  }
  .panel {
    width: 100%;
    background: rgba(0, 0, 0, 0.64);
    border-radius: 14px;
    padding: 48px 44px;
    text-align: center;
  }
  .panel-title {
    font-family: 'Bricolage Grotesque', sans-serif;
    font-size: 46px;
    font-weight: 800;
    color: ${style.accent};
    text-transform: uppercase;
    line-height: 1.18;
    margin-bottom: 34px;
  }
  .line {
    font-size: 32px;
    font-weight: 600;
    color: #ffffff;
    line-height: 1.42;
    margin-bottom: 24px;
  }
  .line:last-child { margin-bottom: 0; }
</style>
</head>
<body>
  <div class="top-handle">@mijdigital.my</div>
  <div class="panel">
    <div class="panel-title">${escHtml(content.headerSub)}</div>
    ${content.items.map((it) => `<div class="line">${escHtml(it.title)}</div>`).join('\n')}
  </div>
</body>
</html>`
    : `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700;12..96,800&family=Inter:wght@500;600&display=swap" rel="stylesheet">
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body {
    width: 1080px;
    height: 1920px;
    background: transparent;
    font-family: 'Bricolage Grotesque', 'Inter', 'Segoe UI', sans-serif;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    padding: 160px 84px 150px;
  }
  .stack {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 24px;
  }
  .header-box {
    background: ${style.pillBg};
    padding: 28px 34px;
    border-radius: 16px;
    text-align: center;
    margin-bottom: 6px;
  }
  .header-top {
    font-size: 42px;
    font-weight: 800;
    color: #ffffff;
    text-transform: uppercase;
    letter-spacing: 1px;
    line-height: 1.2;
  }
  .header-sub {
    font-size: 40px;
    font-weight: 800;
    color: ${style.accent};
    text-transform: uppercase;
    line-height: 1.22;
    margin-top: 6px;
  }
  .card {
    background: ${style.pillBg};
    padding: 22px 30px;
    border-radius: 14px;
    text-align: left;
  }
  .card-title {
    font-size: 31px;
    font-weight: 800;
    color: ${style.accent};
    text-transform: uppercase;
    line-height: 1.25;
    margin-bottom: 6px;
  }
  .card-desc {
    font-family: 'Inter', sans-serif;
    font-size: 29px;
    font-weight: 500;
    color: #f8fafc;
    line-height: 1.35;
  }
  .brand-wrap {
    margin-top: 40px;
    display: flex;
    justify-content: center;
  }
  .brand-box {
    background: ${style.pillBg};
    color: #ffffff;
    font-size: 26px;
    font-weight: 700;
    padding: 10px 26px;
    border-radius: 999px;
    letter-spacing: 0.5px;
  }
</style>
</head>
<body>
  <div class="stack">
    <div class="header-box">
      <div class="header-top">${escHtml(content.headerTop)}</div>
      <div class="header-sub">${escHtml(content.headerSub)}</div>
    </div>
    ${content.items.map((it) => `
      <div class="card">
        <div class="card-title">${escHtml(it.title)}</div>
        <div class="card-desc">${escHtml(it.desc)}</div>
      </div>`).join('\n')}
  </div>
  <div class="brand-wrap">
    <div class="brand-box">@mijdigital.my</div>
  </div>
</body>
</html>`;

  const browser = await chromium.launch({
    executablePath: findChromiumExecutable(),
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    await page.setContent(html, { waitUntil: 'load', timeout: 15000 });
    await page.screenshot({ path: outPngPath, type: 'png', omitBackground: true });
  } finally {
    await browser.close();
  }
}

export async function createAndSaveReelIdea({ geminiApiKey = process.env.GEMINI_API_KEY || '', status = 'NEW', forceCategoryId = '' } = {}) {
  const category = (forceCategoryId && REEL_CATEGORIES.find((c) => c.id === forceCategoryId)) || pickNextCategory();
  const style = pickVisualStyle();
  const content = await generateReelContent(category, geminiApiKey, style.layoutMode);

  const info = fbReelsDb.prepare(`
    INSERT INTO fb_reels_ideas (category, header_top, header_sub, items_json, caption_text, status)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    category.id,
    content.headerTop,
    content.headerSub,
    JSON.stringify(content.items),
    content.caption,
    status
  );

  return fbReelsDb.prepare('SELECT * FROM fb_reels_ideas WHERE id = ?').get(info.lastInsertRowid);
}

export async function renderReelFromIdea(ideaRow, {
  pixabayApiKey = process.env.PIXABAY_API_KEY || '',
  publicBaseUrl = (process.env.PUBLIC_BASE_URL || 'https://marketing-mij.chainasiaconnect.co.id').replace(/\/$/, ''),
  durationSec = 20,
  jobStatus = 'READY',
} = {}) {
  const category = REEL_CATEGORIES.find((c) => c.id === ideaRow.category) || REEL_CATEGORIES[0];
  const content = {
    headerTop: ideaRow.header_top,
    headerSub: ideaRow.header_sub,
    items: JSON.parse(ideaRow.items_json),
    caption: ideaRow.caption_text,
  };

  const isEditorial = content.items?.length === 1 && Boolean(content.items[0]?.title);
  const desiredClipCount = isEditorial ? 1 : 3;

  const jobId = `fbr_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const bgVideos = await fetchPixabayVerticalVideos(category, pixabayApiKey, desiredClipCount);
  const musicPath = pickMusicFile();

  const rawBgPaths = [];
  const overlayPngPath = path.join(TEMP_DIR, `${jobId}_overlay.png`);
  const mp4Key = `${jobId}.mp4`;
  const finalMp4Path = path.join(MEDIA_DIR, mp4Key);

  try {
    // 1. Download 1 (editorial) or up to 3 (multi-clip 20s) Pixabay background videos
    for (let i = 0; i < bgVideos.length; i++) {
      const vidRes = await fetch(bgVideos[i].downloadUrl);
      if (!vidRes.ok) throw new Error(`Gagal download video Pixabay (${vidRes.status})`);
      const vidBuf = Buffer.from(await vidRes.arrayBuffer());
      const p = path.join(TEMP_DIR, `${jobId}_bg_${i}.mp4`);
      fs.writeFileSync(p, vidBuf);
      rawBgPaths.push(p);
    }

    // Determine target duration: 12-15s for short editorial quote, 20s for multi-clip reading Reels
    let targetDuration = durationSec;
    if (isEditorial) {
      const clipDur = await getAudioDurationSec(rawBgPaths[0]);
      targetDuration = Math.min(15, Math.max(12, Math.round(clipDur)));
    }

    // 2. Render transparent overlay PNG
    const style = pickVisualStyle();
    await renderTransparentOverlayPng(content, overlayPngPath, style);

    // 3. Smart chorus/hook audio offset
    const audioDur = await getAudioDurationSec(musicPath);
    const audioStartSec = audioDur > 45 ? Math.round(audioDur * (0.35 + Math.random() * 0.15)) : 0;

    // 4. Build FFmpeg inputs & filter_complex (1 clip or concat N clips cleanly)
    const ffArgs = ['-y'];
    const clipFilters = [];
    const perClipSec = Math.ceil(targetDuration / rawBgPaths.length) + 1;

    for (let i = 0; i < rawBgPaths.length; i++) {
      ffArgs.push('-stream_loop', '-1', '-i', rawBgPaths[i]);
      clipFilters.push(
        `[${i}:v]trim=duration=${perClipSec},setpts=PTS-STARTPTS,scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,setsar=1[v${i}]`
      );
    }

    const overlayIdx = rawBgPaths.length;
    const audioIdx = rawBgPaths.length + 1;
    ffArgs.push('-i', overlayPngPath);
    ffArgs.push('-ss', String(audioStartSec), '-stream_loop', '-1', '-i', musicPath);

    const concatInputs = rawBgPaths.map((_, i) => `[v${i}]`).join('');
    const bgChain = rawBgPaths.length > 1
      ? `${concatInputs}concat=n=${rawBgPaths.length}:v=1:a=0,eq=saturation=0.72:brightness=-0.10[bg]`
      : `[v0]eq=saturation=0.72:brightness=-0.10[bg]`;

    const filterComplex = [
      ...clipFilters,
      bgChain,
      `[bg][${overlayIdx}:v]overlay=0:0:format=auto[vout]`,
      `[${audioIdx}:a]afade=t=in:st=0:d=0.6,afade=t=out:st=${Math.max(1, targetDuration - 1.5)}:d=1.5,volume=0.88[aout]`,
    ].join(';');

    ffArgs.push(
      '-filter_complex', filterComplex,
      '-map', '[vout]',
      '-map', '[aout]',
      '-t', String(targetDuration),
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-crf', '22',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', '128k',
      '-movflags', '+faststart',
      finalMp4Path
    );

    await execFileAsync('ffmpeg', ffArgs, { timeout: 150000 });

    const videoUrl = `${publicBaseUrl}/media/${mp4Key}`;
    const joinedIds = bgVideos.map((v) => v.videoId).join(',');
    const joinedQueries = bgVideos.map((v) => v.query).join(',');

    fbReelsDb.prepare(`
      INSERT INTO fb_reels_jobs (
        idea_id, job_id, category, header_top, header_sub, items_json, caption_text,
        pixabay_video_id, pixabay_query, music_file, mp4_key, video_url, duration_sec, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      ideaRow.id,
      jobId,
      category.id,
      content.headerTop,
      content.headerSub,
      JSON.stringify(content.items),
      content.caption,
      joinedIds,
      joinedQueries,
      musicPath,
      mp4Key,
      videoUrl,
      targetDuration,
      jobStatus
    );

    if (jobStatus !== 'TEST') {
      fbReelsDb
        .prepare(`UPDATE fb_reels_ideas SET status = 'RENDERED', updated_at = datetime('now') WHERE id = ?`)
        .run(ideaRow.id);
    }

    return {
      ideaId: ideaRow.id,
      jobId,
      category: category.id,
      headerTop: content.headerTop,
      headerSub: content.headerSub,
      caption: content.caption,
      pixabayVideoId: joinedIds,
      musicFile: path.basename(musicPath),
      mp4Key,
      finalMp4Path,
      videoUrl,
    };
  } finally {
    for (const p of rawBgPaths) {
      try { if (fs.existsSync(p)) fs.unlinkSync(p); } catch {}
    }
    try { if (fs.existsSync(overlayPngPath)) fs.unlinkSync(overlayPngPath); } catch {}
  }
}

export async function generateFbReelVideo({
  geminiApiKey = process.env.GEMINI_API_KEY || '',
  pixabayApiKey = process.env.PIXABAY_API_KEY || '',
  publicBaseUrl = (process.env.PUBLIC_BASE_URL || 'https://marketing-mij.chainasiaconnect.co.id').replace(/\/$/, ''),
  durationSec = 20,
  isTest = false,
  forceCategoryId = '',
} = {}) {
  const ideaRow = await createAndSaveReelIdea({
    geminiApiKey,
    status: isTest ? 'TEST' : 'NEW',
    forceCategoryId,
  });
  return renderReelFromIdea(ideaRow, {
    pixabayApiKey,
    publicBaseUrl,
    durationSec,
    jobStatus: isTest ? 'TEST' : 'READY',
  });
}
