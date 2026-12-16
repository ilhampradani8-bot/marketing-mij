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
    bgQueries: ['waterfall forest', 'misty mountain', 'rain nature', 'calm ocean waves', 'pine forest fog'],
  },
  {
    id: 'general_facts',
    label: 'MIND-BLOWING FACTS',
    promptTopic: 'Surprising General Science, Everyday Life & Human Body Facts that make people say "I never knew that!"',
    bgQueries: ['night sky stars', 'city rain night', 'clouds timelapse', 'lightning storm', 'sunrise mountain'],
  },
  {
    id: 'world_facts',
    label: 'WORLD SECRETS',
    promptTopic: 'Fascinating World Facts, Geography, Ancient Wonders & Unusual Cultural Facts from around the globe',
    bgQueries: ['aerial island ocean', 'desert dunes', 'mountain valley', 'tropical waterfall', 'aurora night'],
  },
  {
    id: 'animal_facts',
    label: 'WILDLIFE FACTS',
    promptTopic: 'Unique & Amazing Animal Facts (smart survival instincts, ocean creatures, birds, wildlife behavior)',
    bgQueries: ['ocean underwater', 'forest trees sunlight', 'eagle flying sky', 'river forest', 'savanna sunset'],
  },
];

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
      .prepare("SELECT music_file FROM fb_reels_jobs WHERE music_file != '' ORDER BY id DESC LIMIT 8")
      .all()
      .map((r) => r.music_file)
  );

  const fresh = pool.filter((p) => !recentMusic.has(p));
  const candidates = fresh.length > 0 ? fresh : pool;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

async function generateReelContent(category, geminiApiKey) {
  const recentTitles = getRecentTitles(35);
  const avoidText = recentTitles.length > 0
    ? `\nAVOID repeating any of these recent topics:\n- ${recentTitles.join('\n- ')}`
    : '';

  const prompt = `You are a viral Facebook Reels content creator targeting a US / Global English-speaking audience.
Category: ${category.promptTopic}
${avoidText}

Create 1 viral "stacked text-card" Reels script designed to be read in 18-20 seconds on a phone screen.
Rules:
1. headerTop: Short 2-3 word uppercase label (e.g. "${category.label}:").
2. headerSub: Punchy, curiosity-inducing uppercase title (4-8 words, e.g. "BODY LANGUAGE THAT NEVER LIES").
3. items: Exactly 6 or 7 numbered points. Each item has:
   - title: Uppercase bold hook (3-7 words, e.g. "1. THEIR FEET DON'T LIE.")
   - desc: Short crisp explanation (8-14 words max, 1-2 short lines).
4. caption: Engaging 1-2 sentence Facebook Reels caption + 3-4 relevant English hashtags (e.g. #psychologyfacts #mindset #facts #reels).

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
    temperature: 0.85,
  });

  if (parsed?.headerSub && Array.isArray(parsed.items) && parsed.items.length >= 5) {
    return {
      headerTop: String(parsed.headerTop || `${category.label}:`).toUpperCase(),
      headerSub: String(parsed.headerSub).toUpperCase(),
      items: parsed.items.slice(0, 7).map((it, i) => ({
        title: String(it.title || `${i + 1}. FACT`).toUpperCase(),
        desc: String(it.desc || '').trim(),
      })),
      caption: String(parsed.caption || `${parsed.headerSub} #facts #reels`).trim(),
    };
  }

  throw new Error('Gagal generate konten FB Reels (format JSON tidak lengkap).');
}

async function fetchPixabayVerticalVideo(category, pixabayApiKey) {
  if (!pixabayApiKey) throw new Error('PIXABAY_API_KEY belum dikonfigurasi.');
  const usedIds = getUsedPixabayIds(40);
  const queries = [...category.bgQueries].sort(() => Math.random() - 0.5);

  for (const q of queries) {
    const url = `https://pixabay.com/api/videos/?key=${encodeURIComponent(pixabayApiKey)}&q=${encodeURIComponent(q)}&per_page=15&safesearch=true`;
    const res = await fetch(url);
    if (!res.ok) continue;
    const data = await res.json();
    const hits = Array.isArray(data.hits) ? data.hits : [];

    // Prefer portrait/vertical or high-res videos not recently used
    const candidates = hits.filter((h) => !usedIds.has(String(h.id)));
    const pool = candidates.length > 0 ? candidates : hits;
    if (pool.length === 0) continue;

    // Prefer vertical (height >= width) if available, otherwise any HD video (we will center-crop 9:16)
    const vertical = pool.filter((h) => {
      const v = h.videos?.medium || h.videos?.large || h.videos?.small;
      return v && v.height >= v.width;
    });
    const chosen = (vertical.length > 0 ? vertical : pool)[Math.floor(Math.random() * (vertical.length > 0 ? vertical.length : pool.length))];
    const videoObj = chosen.videos?.large || chosen.videos?.medium || chosen.videos?.small;
    if (videoObj?.url) {
      return {
        videoId: String(chosen.id),
        query: q,
        downloadUrl: videoObj.url,
      };
    }
  }

  throw new Error('Tidak menemukan video background yang cocok di Pixabay.');
}

async function renderTransparentOverlayPng(content, outPngPath) {
  const itemsHtml = content.items
    .map(
      (it) => `
      <div class="card">
        <div class="card-title">${escHtml(it.title)}</div>
        <div class="card-desc">${escHtml(it.desc)}</div>
      </div>`
    )
    .join('\n');

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body {
    width: 1080px;
    height: 1920px;
    background: transparent;
    font-family: 'Inter', 'Segoe UI', 'DejaVu Sans', Arial, sans-serif;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    padding: 150px 76px 140px;
  }
  .stack {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
  .header-box {
    background: rgba(0, 0, 0, 0.90);
    padding: 28px 34px;
    border-radius: 6px;
    text-align: center;
    margin-bottom: 6px;
  }
  .header-top {
    font-size: 46px;
    font-weight: 900;
    color: #ffffff;
    text-transform: uppercase;
    letter-spacing: 1px;
    line-height: 1.2;
  }
  .header-sub {
    font-size: 42px;
    font-weight: 900;
    color: #f59e0b;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    line-height: 1.25;
    margin-top: 6px;
  }
  .card {
    background: rgba(0, 0, 0, 0.88);
    padding: 20px 28px;
    border-radius: 6px;
    text-align: left;
  }
  .card-title {
    font-size: 29px;
    font-weight: 900;
    color: #f59e0b;
    text-transform: uppercase;
    line-height: 1.25;
    margin-bottom: 6px;
  }
  .card-desc {
    font-size: 28px;
    font-weight: 500;
    color: #ffffff;
    line-height: 1.35;
  }
  .brand-wrap {
    margin-top: 42px;
    display: flex;
    justify-content: center;
  }
  .brand-box {
    background: rgba(0, 0, 0, 0.90);
    color: #ffffff;
    font-size: 26px;
    font-weight: 700;
    font-style: italic;
    padding: 10px 26px;
    border-radius: 4px;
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
    ${itemsHtml}
  </div>
  <div class="brand-wrap">
    <div class="brand-box">Fb: MIJ Digital | @mijdigital.my</div>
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
    await page.setContent(html, { waitUntil: 'load' });
    await page.screenshot({ path: outPngPath, type: 'png', omitBackground: true });
  } finally {
    await browser.close();
  }
}

export async function createAndSaveReelIdea({ geminiApiKey = process.env.GEMINI_API_KEY || '' } = {}) {
  const category = pickNextCategory();
  const content = await generateReelContent(category, geminiApiKey);

  const info = fbReelsDb.prepare(`
    INSERT INTO fb_reels_ideas (category, header_top, header_sub, items_json, caption_text, status)
    VALUES (?, ?, ?, ?, ?, 'NEW')
  `).run(
    category.id,
    content.headerTop,
    content.headerSub,
    JSON.stringify(content.items),
    content.caption
  );

  return fbReelsDb.prepare('SELECT * FROM fb_reels_ideas WHERE id = ?').get(info.lastInsertRowid);
}

export async function renderReelFromIdea(ideaRow, {
  pixabayApiKey = process.env.PIXABAY_API_KEY || '',
  publicBaseUrl = (process.env.PUBLIC_BASE_URL || 'https://marketing-mij.chainasiaconnect.co.id').replace(/\/$/, ''),
  durationSec = 20,
} = {}) {
  const category = REEL_CATEGORIES.find((c) => c.id === ideaRow.category) || REEL_CATEGORIES[0];
  const content = {
    headerTop: ideaRow.header_top,
    headerSub: ideaRow.header_sub,
    items: JSON.parse(ideaRow.items_json),
    caption: ideaRow.caption_text,
  };

  const jobId = `fbr_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const bgVideo = await fetchPixabayVerticalVideo(category, pixabayApiKey);
  const musicPath = pickMusicFile();

  const rawBgPath = path.join(TEMP_DIR, `${jobId}_bg.mp4`);
  const overlayPngPath = path.join(TEMP_DIR, `${jobId}_overlay.png`);
  const mp4Key = `${jobId}.mp4`;
  const finalMp4Path = path.join(MEDIA_DIR, mp4Key);

  try {
    // 1. Download Pixabay background video
    const vidRes = await fetch(bgVideo.downloadUrl);
    if (!vidRes.ok) throw new Error(`Gagal download video Pixabay (${vidRes.status})`);
    const vidBuf = Buffer.from(await vidRes.arrayBuffer());
    fs.writeFileSync(rawBgPath, vidBuf);

    // 2. Render transparent stacked black-card overlay PNG
    await renderTransparentOverlayPng(content, overlayPngPath);

    // 3. Composite with FFmpeg: loop bg video to 20s, scale/crop 1080x1920, dim bg, overlay PNG, mix audio
    const filterComplex = [
      `[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,eq=saturation=0.6:brightness=-0.12,setsar=1[bg]`,
      `[bg][1:v]overlay=0:0:format=auto[vout]`,
      `[2:a]afade=t=in:st=0:d=1,afade=t=out:st=${Math.max(1, durationSec - 2)}:d=2,volume=0.85[aout]`,
    ].join(';');

    await execFileAsync('ffmpeg', [
      '-y',
      '-stream_loop', '-1',
      '-i', rawBgPath,
      '-i', overlayPngPath,
      '-ss', '5',
      '-stream_loop', '-1',
      '-i', musicPath,
      '-filter_complex', filterComplex,
      '-map', '[vout]',
      '-map', '[aout]',
      '-t', String(durationSec),
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-crf', '22',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', '128k',
      '-movflags', '+faststart',
      finalMp4Path,
    ], { timeout: 120000 });

    const videoUrl = `${publicBaseUrl}/media/${mp4Key}`;

    fbReelsDb.prepare(`
      INSERT INTO fb_reels_jobs (
        idea_id, job_id, category, header_top, header_sub, items_json, caption_text,
        pixabay_video_id, pixabay_query, music_file, mp4_key, video_url, duration_sec, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'READY')
    `).run(
      ideaRow.id,
      jobId,
      category.id,
      content.headerTop,
      content.headerSub,
      JSON.stringify(content.items),
      content.caption,
      bgVideo.videoId,
      bgVideo.query,
      musicPath,
      mp4Key,
      videoUrl,
      durationSec
    );

    fbReelsDb
      .prepare(`UPDATE fb_reels_ideas SET status = 'RENDERED', updated_at = datetime('now') WHERE id = ?`)
      .run(ideaRow.id);

    return {
      ideaId: ideaRow.id,
      jobId,
      category: category.id,
      headerTop: content.headerTop,
      headerSub: content.headerSub,
      caption: content.caption,
      pixabayVideoId: bgVideo.videoId,
      musicFile: path.basename(musicPath),
      mp4Key,
      finalMp4Path,
      videoUrl,
    };
  } finally {
    try { if (fs.existsSync(rawBgPath)) fs.unlinkSync(rawBgPath); } catch {}
    try { if (fs.existsSync(overlayPngPath)) fs.unlinkSync(overlayPngPath); } catch {}
  }
}

export async function generateFbReelVideo({
  geminiApiKey = process.env.GEMINI_API_KEY || '',
  pixabayApiKey = process.env.PIXABAY_API_KEY || '',
  publicBaseUrl = (process.env.PUBLIC_BASE_URL || 'https://marketing-mij.chainasiaconnect.co.id').replace(/\/$/, ''),
  durationSec = 20,
} = {}) {
  const ideaRow = await createAndSaveReelIdea({ geminiApiKey });
  return renderReelFromIdea(ideaRow, { pixabayApiKey, publicBaseUrl, durationSec });
}
