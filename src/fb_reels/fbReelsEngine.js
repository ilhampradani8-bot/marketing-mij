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
];

const VISUAL_THEMES = [
  {
    id: 'classic_amber',
    cardBg: 'rgba(0, 0, 0, 0.88)',
    border: 'none',
    borderLeft: 'none',
    radius: '6px',
    accent: '#f59e0b',
    headerTopColor: '#ffffff',
    descColor: '#ffffff',
    headerAlign: 'center',
    font: "'Inter', 'Segoe UI', 'DejaVu Sans', Arial, sans-serif",
  },
  {
    id: 'cyber_cyan',
    cardBg: 'rgba(8, 15, 30, 0.88)',
    border: '1.5px solid rgba(56, 189, 248, 0.45)',
    borderLeft: '1.5px solid rgba(56, 189, 248, 0.45)',
    radius: '16px',
    accent: '#38bdf8',
    headerTopColor: '#f8fafc',
    descColor: '#e2e8f0',
    headerAlign: 'center',
    font: "'Inter', 'Segoe UI', 'DejaVu Sans', Arial, sans-serif",
  },
  {
    id: 'emerald_accent',
    cardBg: 'rgba(6, 20, 14, 0.88)',
    border: 'none',
    borderLeft: '8px solid #34d399',
    radius: '10px',
    accent: '#34d399',
    headerTopColor: '#ffffff',
    descColor: '#ecfdf5',
    headerAlign: 'left',
    font: "'Segoe UI', 'Inter', 'DejaVu Sans', Arial, sans-serif",
  },
  {
    id: 'crimson_coral',
    cardBg: 'rgba(24, 8, 14, 0.88)',
    border: 'none',
    borderLeft: '8px solid #fb7185',
    radius: '20px',
    accent: '#fb7185',
    headerTopColor: '#ffffff',
    descColor: '#fff1f2',
    headerAlign: 'center',
    font: "'Inter', 'Segoe UI', 'DejaVu Sans', Arial, sans-serif",
  },
  {
    id: 'royal_violet',
    cardBg: 'rgba(16, 10, 32, 0.88)',
    border: '1.5px solid rgba(192, 132, 252, 0.45)',
    borderLeft: '1.5px solid rgba(192, 132, 252, 0.45)',
    radius: '12px',
    accent: '#c084fc',
    headerTopColor: '#faf5ff',
    descColor: '#f3e8ff',
    headerAlign: 'center',
    font: "'Inter', 'Segoe UI', 'DejaVu Sans', Arial, sans-serif",
  },
  {
    id: 'gold_pill_slate',
    cardBg: 'rgba(15, 23, 42, 0.90)',
    border: 'none',
    borderLeft: '8px solid #fde047',
    radius: '22px',
    accent: '#fde047',
    headerTopColor: '#ffffff',
    descColor: '#f8fafc',
    headerAlign: 'left',
    font: "'Segoe UI', 'Inter', 'DejaVu Sans', Arial, sans-serif",
  },
];

let themeRotationIdx = Math.floor(Math.random() * VISUAL_THEMES.length);
function pickVisualTheme() {
  themeRotationIdx = (themeRotationIdx + 1) % VISUAL_THEMES.length;
  return VISUAL_THEMES[themeRotationIdx];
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

  const targetItems = Math.random() < 0.45 ? '5' : '6 or 7';
  const prompt = `You are a viral Facebook Reels content creator targeting a US / Global English-speaking audience.
Category: ${category.promptTopic}
${avoidText}

Create 1 viral "stacked text-card" Reels script designed to be read in 16-20 seconds on a phone screen.
Rules:
1. headerTop: Short 2-3 word uppercase label (e.g. "${category.label}:").
2. headerSub: Punchy, curiosity-inducing uppercase title (4-8 words, e.g. "BODY LANGUAGE THAT NEVER LIES").
3. items: Exactly ${targetItems} numbered points. Each item has:
   - title: Uppercase bold hook (3-7 words, e.g. "1. THEIR FEET DON'T LIE.")
   - desc: Short crisp explanation (7-13 words max, 1-2 short lines).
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

async function renderTransparentOverlayPng(content, outPngPath, theme) {
  const isCompact = content.items.length <= 5;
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
    font-family: ${theme.font};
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
    gap: ${isCompact ? '26px' : '20px'};
  }
  .header-box {
    background: ${theme.cardBg};
    border: ${theme.border};
    padding: 30px 34px;
    border-radius: ${theme.radius};
    text-align: ${theme.headerAlign};
    margin-bottom: 6px;
  }
  .header-top {
    font-size: 46px;
    font-weight: 900;
    color: ${theme.headerTopColor};
    text-transform: uppercase;
    letter-spacing: 1px;
    line-height: 1.2;
  }
  .header-sub {
    font-size: 42px;
    font-weight: 900;
    color: ${theme.accent};
    text-transform: uppercase;
    letter-spacing: 0.5px;
    line-height: 1.25;
    margin-top: 6px;
  }
  .card {
    background: ${theme.cardBg};
    border: ${theme.border};
    border-left: ${theme.borderLeft};
    padding: ${isCompact ? '24px 30px' : '20px 28px'};
    border-radius: ${theme.radius};
    text-align: left;
  }
  .card-title {
    font-size: ${isCompact ? '32px' : '29px'};
    font-weight: 900;
    color: ${theme.accent};
    text-transform: uppercase;
    line-height: 1.25;
    margin-bottom: 6px;
  }
  .card-desc {
    font-size: ${isCompact ? '30px' : '28px'};
    font-weight: 500;
    color: ${theme.descColor};
    line-height: 1.35;
  }
  .brand-wrap {
    margin-top: 42px;
    display: flex;
    justify-content: center;
  }
  .brand-box {
    background: ${theme.cardBg};
    border: ${theme.border};
    color: #ffffff;
    font-size: 26px;
    font-weight: 700;
    font-style: italic;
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

    // 2. Render transparent stacked card overlay PNG with rotated visual theme
    const theme = pickVisualTheme();
    await renderTransparentOverlayPng(content, overlayPngPath, theme);

    // 3. Smart chorus/hook audio offset (skip slow intros on longer tracks, play from 0s on <45s clips)
    const audioDur = await getAudioDurationSec(musicPath);
    const audioStartSec = audioDur > 45 ? Math.round(audioDur * (0.35 + Math.random() * 0.15)) : 0;

    // 4. Composite with FFmpeg: loop bg video, scale/crop 1080x1920, dim bg, overlay PNG, mix audio
    const filterComplex = [
      `[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,eq=saturation=0.72:brightness=-0.10,setsar=1[bg]`,
      `[bg][1:v]overlay=0:0:format=auto[vout]`,
      `[2:a]afade=t=in:st=0:d=0.6,afade=t=out:st=${Math.max(1, durationSec - 1.5)}:d=1.5,volume=0.88[aout]`,
    ].join(';');

    await execFileAsync('ffmpeg', [
      '-y',
      '-stream_loop', '-1',
      '-i', rawBgPath,
      '-i', overlayPngPath,
      '-ss', String(audioStartSec),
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
