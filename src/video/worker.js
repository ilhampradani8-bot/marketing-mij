import fs from 'node:fs';
import { getBufferPostStatus, publishToBuffer } from '../bufferClient.js';
import { CHANNELS, getMYTParts } from '../config.js';
import { MEDIA_DIR } from '../db.js';
import { generateAutoVideo } from './index.js';
import { generateOrganicVideoIdeas } from './ideaEngine.js';
import { initVideoDB, videoDb } from './videoDb.js';

function loadEnv(envPath = '/root/marketing-mij/.env') {
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq === -1) continue;
    const k = t.slice(0, eq).trim();
    const v = t.slice(eq + 1).trim();
    if (!(k in process.env)) process.env[k] = v;
  }
}

loadEnv();
initVideoDB();

const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || 'https://marketing-mij.chainasiaconnect.co.id').replace(/\/$/, '');
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const BUFFER_GBP_TOKEN = process.env.BUFFER_GBP_TOKEN || '';
const MAX_VIDEOS_PER_DAY = 3;
const MIN_GAP_MINUTES = 240; // Jeda minimal 4 jam antar upload YouTube Shorts (3 slot: ~10:00, ~15:00, ~20:00 MYT)
const DAILY_SLOTS_MINUTES = [10 * 60, 15 * 60, 20 * 60];

function countTodayJobsMYT() {
  const { dateStr } = getMYTParts();
  const row = videoDb
    .prepare(`SELECT COUNT(*) AS cnt FROM video_jobs WHERE status IN ('READY','PUBLISHED') AND substr(datetime(created_at, '+8 hours'), 1, 10) = ?`)
    .get(dateStr);
  return Number(row?.cnt || 0);
}

function minutesSinceLastJob() {
  const row = videoDb.prepare(`SELECT created_at FROM video_jobs ORDER BY id DESC LIMIT 1`).get();
  if (!row?.created_at) return 9999;
  const lastMs = Date.parse(row.created_at.replace(' ', 'T') + 'Z');
  return Math.floor((Date.now() - lastMs) / 60000);
}

export async function runOneVideoCycle({ autoPublishYouTube = true, force = false } = {}) {
  const { minutesOfDay } = getMYTParts();
  if (!force) {
    const todayCount = countTodayJobsMYT();
    if (todayCount >= MAX_VIDEOS_PER_DAY) return { skipped: 'daily_quota_reached' };
    const nextSlot = DAILY_SLOTS_MINUTES[todayCount] ?? (20 * 60);
    if (minutesOfDay < nextSlot || minutesOfDay > 22 * 60) return { skipped: 'waiting_for_slot', nextSlot };
    if (minutesSinceLastJob() < MIN_GAP_MINUTES) return { skipped: 'cooldown_active' };
  }

  // 1. Pastikan ada batch ide organik harian MYT (minimal 2 ide baru per hari, anti-duplikat + SEO)
  const { dateStr } = getMYTParts();
  const todayIdeasCount = Number(
    videoDb.prepare(`SELECT COUNT(*) AS cnt FROM video_ideas WHERE language = 'en' AND substr(datetime(created_at, '+8 hours'), 1, 10) = ?`).get(dateStr)?.cnt || 0
  );
  if (todayIdeasCount < MAX_VIDEOS_PER_DAY) {
    await generateOrganicVideoIdeas({ count: MAX_VIDEOS_PER_DAY - todayIdeasCount, pillar: 'auto', language: 'en', geminiApiKey: GEMINI_API_KEY });
  }
  let idea = videoDb.prepare(`SELECT * FROM video_ideas WHERE status = 'NEW' AND language = 'en' ORDER BY id ASC LIMIT 1`).get();
  if (!idea) {
    const gen = await generateOrganicVideoIdeas({ count: 1, pillar: 'auto', language: 'en', geminiApiKey: GEMINI_API_KEY });
    idea = gen.ideas?.[0] || null;
  }
  if (!idea) throw new Error('Gagal membuat ide video organik.');

  videoDb.prepare(`UPDATE video_ideas SET status = 'RENDERING' WHERE id = ?`).run(idea.id);
  const topicWithContext = `${idea.title}. Hook: ${idea.hook_angle}. Layman analogy: ${idea.layman_analogy}`;

  try {
    // 2. Render video English vertical 1080x1920 + caption siap feed
    const res = await generateAutoVideo({
      topic: topicWithContext,
      styleId: idea.style_id === 'assembly-line-diagram' ? 'assembly-line-diagram' : 'midcentury-toon',
      language: 'en',
      voiceGender: 'female',
      aspect: 'vertical',
      fps: 24,
      grain: 1,
      sceneCount: 10,
      brand: 'MIJ Digital',
      geminiApiKey: GEMINI_API_KEY,
      mediaDir: MEDIA_DIR,
      publicBaseUrl: PUBLIC_BASE_URL,
    });

    const captionTitle = res.caption?.title || `${res.title} #Shorts`;
    const captionFull = [res.caption?.caption || '', (res.caption?.hashtags || []).join(' ')].filter(Boolean).join('\n\n');

    videoDb.prepare(`
      INSERT INTO video_jobs (idea_id, job_id, title, style_id, mp4_key, video_url, watch_url, caption_title, caption_text, hashtags, duration_sec, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'READY')
    `).run(
      idea.id,
      res.jobId,
      res.title,
      res.style.id,
      res.key,
      res.videoUrl,
      res.watchUrl,
      captionTitle,
      captionFull,
      JSON.stringify(res.caption?.hashtags || []),
      res.durationSec
    );

    let ytResult = null;
    if (autoPublishYouTube && BUFFER_GBP_TOKEN && CHANNELS.yt_main?.enabled) {
      ytResult = await publishToBuffer({
        token: BUFFER_GBP_TOKEN,
        channelId: CHANNELS.yt_main.channelId,
        service: 'youtube',
        posts: [captionFull || captionTitle],
        mediaUrl: res.videoUrl,
        videoTitle: captionTitle,
      });
      videoDb.prepare(`UPDATE video_jobs SET status = 'PUBLISHED', youtube_post_id = ?, updated_at = datetime('now') WHERE job_id = ?`).run(
        ytResult.id || '',
        res.jobId
      );
      if (ytResult.id) {
        // Cek status awal dari Buffer
        const st = await getBufferPostStatus(BUFFER_GBP_TOKEN, ytResult.id).catch(() => null);
        if (st) ytResult.statusCheck = st;
      }
    }

    videoDb.prepare(`UPDATE video_ideas SET status = 'RENDERED' WHERE id = ?`).run(idea.id);
    return { ok: true, idea, video: res, youtube: ytResult };
  } catch (err) {
    videoDb.prepare(`UPDATE video_ideas SET status = 'FAILED' WHERE id = ?`).run(idea.id);
    throw err;
  }
}

const args = process.argv.slice(2);
if (args.includes('--once')) {
  const autoPush = args.includes('--publish');
  const out = await runOneVideoCycle({ autoPublishYouTube: autoPush, force: true });
  console.log(JSON.stringify(out, null, 2));
} else {
  console.log('[marketing-mij-video] Worker 2 video/hari berjalan terpisah (cek setiap 5 menit)...');
  setInterval(() => {
    runOneVideoCycle({ autoPublishYouTube: true, force: false })
      .then((r) => {
        if (r?.ok) console.log('[marketing-mij-video] Published:', r.video.key, r.youtube?.id || '');
      })
      .catch((e) => console.error('[marketing-mij-video] Error:', e.message));
  }, 5 * 60 * 1000);
}
