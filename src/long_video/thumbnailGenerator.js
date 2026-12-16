import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { chromium } from 'playwright-core';
import { callGeminiWithRotation } from '../video/geminiClient.js';

const execFileAsync = promisify(execFile);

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

async function generateThumbnailCopy(title, apiKey = '') {
  const prompt = `Create ultra-short, high-CTR YouTube thumbnail text for this B2B video title:
TITLE: "${title}"

RULES:
- "badge": 2-3 words uppercase (max 20 chars, e.g. "PROFIT LEAK", "SYSTEMS BRIEF", "SME AUTOMATION")
- "bigLine1": 2-3 punchy words (max 16 chars)
- "bigLine2": 2-3 punchy words in accent color (max 16 chars)
- "subline": 4-7 words (max 42 chars)

Return STRICT JSON:
{ "badge": "...", "bigLine1": "...", "bigLine2": "...", "subline": "..." }`;

  try {
    const res = await callGeminiWithRotation({ apiKey, prompt, json: true, temperature: 0.65 });
    if (res?.bigLine1 && res?.bigLine2) return res;
  } catch {}

  const words = String(title || 'Business Systems Upgrade').replace(/[^\w\s-]/g, '').split(/\s+/).filter(Boolean);
  return {
    badge: 'MIJ SYSTEMS BRIEF',
    bigLine1: words.slice(0, 2).join(' ').toUpperCase() || 'STOP MANUAL',
    bigLine2: words.slice(2, 5).join(' ').toUpperCase() || 'PROFIT LEAKS',
    subline: 'How Malaysian SMEs scale without chaos',
  };
}

function buildThumbnailHtml(copy) {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700;12..96,800&display=swap" rel="stylesheet">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1280px;
    height: 720px;
    background-color: #090C12;
    background-image:
      radial-gradient(circle at 82% 28%, rgba(245, 158, 11, 0.24), transparent 46%),
      radial-gradient(circle at 18% 85%, rgba(226, 96, 44, 0.18), transparent 45%),
      linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px),
      linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px);
    background-size: 100% 100%, 100% 100%, 48px 48px, 48px 48px;
    color: #F8FAFC;
    font-family: 'Bricolage Grotesque', -apple-system, BlinkMacSystemFont, 'Inter', sans-serif;
    display: flex;
    padding: 58px 68px;
    justify-content: space-between;
    align-items: center;
    overflow: hidden;
  }
  .left {
    width: 720px;
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
  .badge {
    align-self: flex-start;
    background: #E2602C;
    color: #FFFFFF;
    font-size: 24px;
    font-weight: 800;
    letter-spacing: 0.12em;
    padding: 12px 26px;
    border-radius: 10px;
    text-transform: uppercase;
  }
  .headline {
    font-size: 86px;
    line-height: 1.02;
    font-weight: 800;
    letter-spacing: -0.03em;
    text-transform: uppercase;
  }
  .accent {
    color: #F59E0B;
  }
  .sub {
    font-size: 32px;
    color: #CBD5E1;
    font-weight: 700;
  }
  .brand {
    margin-top: 10px;
    display: inline-flex;
    align-items: center;
    gap: 12px;
    font-size: 24px;
    color: #94A3B8;
    font-weight: 700;
    letter-spacing: 0.08em;
  }
  .dot { width: 14px; height: 14px; border-radius: 4px; background: #F59E0B; }
  .right {
    width: 390px;
    height: 540px;
    background: rgba(255,255,255,0.04);
    border: 2px solid rgba(245, 158, 11, 0.45);
    border-radius: 28px;
    padding: 34px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    box-shadow: 0 30px 70px rgba(0,0,0,0.6);
    transform: rotate(2deg);
  }
  .card-top { font-size: 20px; font-weight: 800; color: #F59E0B; letter-spacing: 0.1em; }
  .bars { display: flex; align-items: flex-end; gap: 18px; height: 260px; padding: 12px 0; }
  .bar { flex: 1; border-radius: 10px 10px 4px 4px; background: rgba(255,255,255,0.14); }
  .bar.b2 { height: 48%; }
  .bar.b1 { height: 30%; }
  .bar.b3 { height: 68%; }
  .bar.b4 { height: 95%; background: linear-gradient(180deg, #F59E0B, #E2602C); }
  .card-foot { font-size: 26px; font-weight: 800; color: #F8FAFC; }
</style>
</head>
<body>
  <div class="left">
    <div class="badge">${escHtml(copy.badge)}</div>
    <div class="headline">
      <div>${escHtml(copy.bigLine1)}</div>
      <div class="accent">${escHtml(copy.bigLine2)}</div>
    </div>
    <div class="sub">${escHtml(copy.subline)}</div>
    <div class="brand"><span class="dot"></span>MIJ DIGITAL • MALAYSIA</div>
  </div>
  <div class="right">
    <div class="card-top">SYSTEMS VS MANUAL</div>
    <div class="bars">
      <div class="bar b1"></div>
      <div class="bar b2"></div>
      <div class="bar b3"></div>
      <div class="bar b4"></div>
    </div>
    <div class="card-foot">SCALE WITHOUT CHAOS</div>
  </div>
</body>
</html>`;
}

/**
 * Merender thumbnail YouTube 1280x720 PNG dan menyisipkannya sebagai frame pembuka (0.6s)
 * di awal video panjang agar Buffer/YouTube otomatis memilihnya sebagai thumbnail.
 */
export async function generateAndPrependThumbnail({
  title,
  videoPath,
  thumbOutPath,
  apiKey = '',
  holdSec = 0.6,
}) {
  const copy = await generateThumbnailCopy(title, apiKey);
  const executablePath = findChromiumExecutable();
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    await page.setContent(buildThumbnailHtml(copy), { waitUntil: 'networkidle' }).catch(async () => {
      await page.setContent(buildThumbnailHtml(copy), { waitUntil: 'load' });
    });
    await page.waitForTimeout(800);
    await page.screenshot({ path: thumbOutPath, type: 'png' });
  } finally {
    await browser.close().catch(() => {});
  }

  // Probe resolusi & fps video asli agar concat presisi 100%
  const { stdout: probeOut } = await execFileAsync('ffprobe', [
    '-v', 'error', '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height,r_frame_rate',
    '-of', 'json', videoPath,
  ]);
  const stream = JSON.parse(probeOut)?.streams?.[0] || {};
  const w = Number(stream.width || 1280);
  const h = Number(stream.height || 720);

  const dir = path.dirname(videoPath);
  const base = path.basename(videoPath, '.mp4');
  const introMp4 = path.join(dir, `${base}_thumb_intro.mp4`);
  const mergedMp4 = path.join(dir, `${base}_merged.mp4`);

  await execFileAsync('ffmpeg', [
    '-y',
    '-loop', '1', '-t', String(holdSec), '-i', thumbOutPath,
    '-f', 'lavfi', '-t', String(holdSec), '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
    '-vf', `scale=${w}:${h},fps=24,format=yuv420p`,
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20',
    '-c:a', 'aac', '-b:a', '128k', '-shortest',
    introMp4,
  ], { maxBuffer: 20 * 1024 * 1024 });

  await execFileAsync('ffmpeg', [
    '-y',
    '-i', introMp4,
    '-i', videoPath,
    '-filter_complex', '[0:v][0:a][1:v][1:a]concat=n=2:v=1:a=1[v][a]',
    '-map', '[v]', '-map', '[a]',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '128k',
    '-movflags', '+faststart',
    mergedMp4,
  ], { maxBuffer: 50 * 1024 * 1024 });

  fs.renameSync(mergedMp4, videoPath);
  fs.rmSync(introMp4, { force: true });

  return { thumbOutPath, copy };
}
