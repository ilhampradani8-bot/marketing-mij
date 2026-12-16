import fs from 'node:fs';
import { getBufferPostStatus, publishToBuffer } from '../bufferClient.js';
import { CHANNELS, getMYTParts } from '../config.js';
import { MEDIA_DIR } from '../db.js';
import { generateAutoVideo } from './index.js';
import { generateOrganicVideoIdeas } from './ideaEngine.js';
import { generateLongWhiteboardVideo } from '../long_video/longVideoEngine.js';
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

let isCycleRunning = false;

// Recovery otomatis saat worker start: kembalikan job 'RENDERING' yang terputus ke 'PARTIAL' agar bisa lanjut dari checkpoint
function recoverInterruptedJobs() {
  const stuck = videoDb.prepare(`UPDATE video_ideas SET status = 'PARTIAL' WHERE status = 'RENDERING'`).run();
  if (stuck.changes > 0) {
    console.log(`[marketing-mij-video] Recovered ${stuck.changes} interrupted idea(s) to PARTIAL for checkpoint resume.`);
  }
}

function countTodayJobsMYT() {
  const { dateStr } = getMYTParts();
  const row = videoDb
    .prepare(`
      SELECT COUNT(*) AS cnt FROM video_jobs
      WHERE status IN ('PUBLISHED','SCHEDULED','PUBLISH_FAILED')
        AND substr(datetime(created_at, '+8 hours'), 1, 10) = ?
        AND substr(datetime(created_at, '+8 hours'), 12, 8) >= '09:00:00'
    `)
    .get(dateStr);
  return Number(row?.cnt || 0);
}

function shouldRunLongVideoToday(todayCount) {
  if (todayCount !== 2) return false; // Slot ke-3 (20:00 MYT) -> 2 Shorts + 1 Long
  const lastLong = videoDb
    .prepare(`
      SELECT substr(datetime(created_at, '+8 hours'), 1, 10) AS d
      FROM video_jobs
      WHERE style_id = 'b9-whiteboard-long'
        AND status IN ('PUBLISHED','SCHEDULED','PUBLISH_FAILED')
      ORDER BY id DESC LIMIT 1
    `)
    .get();
  if (!lastLong?.d) return true;
  const { dateStr } = getMYTParts();
  const diffDays = Math.floor((Date.parse(dateStr) - Date.parse(lastLong.d)) / 86400000);
  return diffDays >= 2;
}

async function publishChannelWithNextDayFallback({ channelCfg, posts, mediaUrl, videoTitle, youtubeType = 'short' }) {
  try {
    const postRes = await publishToBuffer({
      token: BUFFER_GBP_TOKEN,
      channelId: channelCfg.channelId,
      service: channelCfg.service,
      posts,
      mediaUrl,
      videoTitle,
      youtubeType,
    });
    return { status: 'PUBLISHED', postRes };
  } catch (err) {
    const msg = String(err.message || err).toLowerCase();
    if (!msg.includes('maximum number of posts')) throw err;

    for (let dayOffset = 1; dayOffset <= 3; dayOffset++) {
      const due = new Date(Date.now() + dayOffset * 24 * 3600 * 1000);
      due.setUTCHours(2, 0, 0, 0); // 10:00 MYT
      try {
        const postRes = await publishToBuffer({
          token: BUFFER_GBP_TOKEN,
          channelId: channelCfg.channelId,
          service: channelCfg.service,
          posts,
          mediaUrl,
          videoTitle,
          youtubeType,
          dueAt: due.toISOString(),
        });
        return { status: 'SCHEDULED', postRes };
      } catch (nextErr) {
        if (!String(nextErr.message || nextErr).toLowerCase().includes('maximum number of posts')) {
          throw nextErr;
        }
      }
    }
    throw err;
  }
}

async function publishYouTubeWithNextDayFallback({ posts, mediaUrl, videoTitle, skipTikTok = false, youtubeType = 'short' }) {
  let yt = { status: 'READY', postRes: { id: '' } };
  if (CHANNELS.yt_main?.enabled) {
    yt = await publishChannelWithNextDayFallback({
      channelCfg: CHANNELS.yt_main,
      posts,
      mediaUrl,
      videoTitle,
      youtubeType,
    });
  }
  let ttId = '';
  let ttStatus = skipTikTok ? '' : (CHANNELS.tt_main?.enabled ? 'PENDING' : 'PAUSED');
  if (!skipTikTok && CHANNELS.tt_main?.enabled) {
    try {
      const tt = await publishChannelWithNextDayFallback({
        channelCfg: CHANNELS.tt_main,
        posts,
        mediaUrl,
        videoTitle,
      });
      ttId = tt.postRes?.id || '';
      ttStatus = tt.status || 'PUBLISHED';
    } catch (ttErr) {
      ttStatus = 'PUBLISH_FAILED';
      console.warn('[marketing-mij-video] TikTok push warning:', ttErr.message || ttErr);
    }
  }
  return { status: yt.status, ytResult: yt.postRes, ttId, ttStatus };
}

function minutesSinceLastJob() {
  const row = videoDb.prepare(`SELECT created_at FROM video_jobs WHERE status IN ('READY','PUBLISHED','PUBLISH_FAILED') ORDER BY id DESC LIMIT 1`).get();
  if (!row?.created_at) return 9999;
  const lastMs = Date.parse(row.created_at.replace(' ', 'T') + 'Z');
  return Math.floor((Date.now() - lastMs) / 60000);
}

async function retryPendingYouTubePush() {
  if (!BUFFER_GBP_TOKEN || (!CHANNELS.yt_main?.enabled && !CHANNELS.tt_main?.enabled)) return null;
  const pendingJob = videoDb.prepare(`SELECT * FROM video_jobs WHERE status IN ('PUBLISH_FAILED', 'READY') ORDER BY id ASC LIMIT 1`).get();
  if (!pendingJob || !pendingJob.video_url) return null;

  const { dateStr } = getMYTParts();
  const lastUpdatedMYT = videoDb
    .prepare(`SELECT substr(datetime(updated_at, '+8 hours'), 1, 10) AS d FROM video_jobs WHERE id = ?`)
    .get(pendingJob.id)?.d;
  if (
    lastUpdatedMYT === dateStr &&
    String(pendingJob.error_message || '').toLowerCase().includes('maximum number of posts')
  ) {
    return { retried: false, skipped: 'buffer_daily_limit_wait_tomorrow' };
  }

  try {
    const isLong = pendingJob.style_id === 'b9-whiteboard-long';
    const { status, ytResult, ttId, ttStatus } = await publishYouTubeWithNextDayFallback({
      posts: [pendingJob.caption_text || pendingJob.caption_title],
      mediaUrl: pendingJob.video_url,
      videoTitle: pendingJob.caption_title,
      skipTikTok: isLong || Boolean(pendingJob.tiktok_post_id),
      youtubeType: isLong ? 'regularVideo' : 'short',
    });
    videoDb.prepare(`UPDATE video_jobs SET status = ?, youtube_post_id = ?, tiktok_post_id = ?, tiktok_status = ?, error_message = '', updated_at = datetime('now') WHERE id = ?`).run(
      status,
      ytResult.id || '',
      ttId || pendingJob.tiktok_post_id || '',
      isLong ? 'SKIPPED_LONG' : (ttStatus || pendingJob.tiktok_status || 'PAUSED'),
      pendingJob.id
    );
    return { retried: true, status, jobId: pendingJob.job_id, youtube: ytResult, ttId };
  } catch (err) {
    videoDb.prepare(`UPDATE video_jobs SET error_message = ?, updated_at = datetime('now') WHERE id = ?`).run(
      String(err.message || err).slice(0, 300),
      pendingJob.id
    );
    return { retried: false, error: err.message };
  }
}

export async function runOneVideoCycle({ autoPublishYouTube = true, force = false } = {}) {
  if (isCycleRunning) return { skipped: 'already_running' };
  isCycleRunning = true;

  try {
    // 0. Jika ada video yang sudah jadi (.mp4) tapi gagal push ke YouTube, retry push dulu tanpa render ulang!
    if (autoPublishYouTube) {
      const retryRes = await retryPendingYouTubePush();
      if (retryRes?.retried) return { ok: true, resumedPublish: retryRes };
    }

    const { dateStr, minutesOfDay } = getMYTParts();
    const todayCount = countTodayJobsMYT();
    if (!force) {
      if (todayCount >= MAX_VIDEOS_PER_DAY) return { skipped: 'daily_quota_reached' };
      const nextSlot = DAILY_SLOTS_MINUTES[todayCount] ?? (20 * 60);
      if (minutesOfDay < nextSlot || minutesOfDay > 22 * 60) return { skipped: 'waiting_for_slot', nextSlot };
      if (minutesSinceLastJob() < MIN_GAP_MINUTES) return { skipped: 'cooldown_active' };
    }

    // Cek apakah slot ke-3 hari ini giliran Video Panjang (2 hari sekali: 2 Shorts + 1 Long)
    if (shouldRunLongVideoToday(todayCount)) {
      const longRes = await generateLongWhiteboardVideo({
        pillar: 'auto',
        language: 'en',
        geminiApiKey: GEMINI_API_KEY,
        publishToYouTube: false,
      });
      const longCaption = longRes.description || `${longRes.title}\n\nDeep dive into business strategy & automated systems. Visit https://mijdigital.my`;
      const longKey = `${longRes.jobId}.mp4`;
      videoDb.prepare(`
        INSERT OR REPLACE INTO video_jobs (idea_id, job_id, title, style_id, mp4_key, video_url, watch_url, caption_title, caption_text, hashtags, duration_sec, status)
        VALUES (NULL, ?, ?, 'b9-whiteboard-long', ?, ?, ?, ?, ?, '[]', ?, 'READY')
      `).run(
        longRes.jobId,
        longRes.title,
        longKey,
        longRes.videoUrl,
        longRes.watchUrl,
        longRes.title.slice(0, 95),
        longCaption,
        longRes.durationSec
      );

      let ytResult = null;
      if (autoPublishYouTube && BUFFER_GBP_TOKEN && CHANNELS.yt_main?.enabled) {
        try {
          const pub = await publishYouTubeWithNextDayFallback({
            posts: [longCaption],
            mediaUrl: longRes.videoUrl,
            videoTitle: longRes.title.slice(0, 95),
            skipTikTok: true,
            youtubeType: 'regularVideo',
          });
          ytResult = pub.ytResult;
          videoDb.prepare(`UPDATE video_jobs SET status = ?, youtube_post_id = ?, tiktok_status = 'SKIPPED_LONG', error_message = '', updated_at = datetime('now') WHERE job_id = ?`).run(
            pub.status,
            ytResult?.id || '',
            longRes.jobId
          );
        } catch (pubErr) {
          videoDb.prepare(`UPDATE video_jobs SET status = 'PUBLISH_FAILED', error_message = ?, updated_at = datetime('now') WHERE job_id = ?`).run(
            String(pubErr.message || pubErr).slice(0, 300),
            longRes.jobId
          );
        }
      }
      return { ok: true, mode: 'long_video', jobId: longRes.jobId, title: longRes.title, videoUrl: longRes.videoUrl, ytResult };
    }

    // 1. Pastikan ada batch ide organik harian MYT (minimal 3 ide baru per hari, anti-duplikat + SEO)
    const todayIdeasCount = Number(
      videoDb.prepare(`SELECT COUNT(*) AS cnt FROM video_ideas WHERE language = 'en' AND substr(datetime(created_at, '+8 hours'), 1, 10) = ?`).get(dateStr)?.cnt || 0
    );
    if (todayIdeasCount < MAX_VIDEOS_PER_DAY) {
      await generateOrganicVideoIdeas({ count: MAX_VIDEOS_PER_DAY - todayIdeasCount, pillar: 'auto', language: 'en', geminiApiKey: GEMINI_API_KEY });
    }

    // Prioritaskan resume ide 'PARTIAL' (yang terputus di tengah) sebelum ide 'NEW'
    let idea = videoDb.prepare(`SELECT * FROM video_ideas WHERE status = 'PARTIAL' AND language = 'en' ORDER BY id ASC LIMIT 1`).get();
    if (!idea) {
      idea = videoDb.prepare(`SELECT * FROM video_ideas WHERE status = 'NEW' AND language = 'en' ORDER BY id ASC LIMIT 1`).get();
    }
    if (!idea) {
      const gen = await generateOrganicVideoIdeas({ count: 1, pillar: 'auto', language: 'en', geminiApiKey: GEMINI_API_KEY });
      idea = gen.ideas?.[0] || null;
    }
    if (!idea) throw new Error('Gagal membuat ide video organik.');

    videoDb.prepare(`UPDATE video_ideas SET status = 'RENDERING' WHERE id = ?`).run(idea.id);
    const topicWithContext = `${idea.title}. Hook: ${idea.hook_angle}. Layman analogy: ${idea.layman_analogy}`;

    try {
      // 2. Render dengan 5-stage checkpoint resume (skip tahap yang sudah aman!)
      const res = await generateAutoVideo({
        topic: topicWithContext,
        styleId: idea.style_id || 'auto',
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
        resumeJobId: idea.last_job_id || '',
        onJobInit: (jid) => {
          videoDb.prepare(`UPDATE video_ideas SET last_job_id = ? WHERE id = ?`).run(jid, idea.id);
        },
      });

      const captionTitle = res.caption?.title || `${res.title} #Shorts`;
      const captionFull = [res.caption?.caption || '', (res.caption?.hashtags || []).join(' ')].filter(Boolean).join('\n\n');

      videoDb.prepare(`
        INSERT OR REPLACE INTO video_jobs (idea_id, job_id, title, style_id, mp4_key, video_url, watch_url, caption_title, caption_text, hashtags, duration_sec, status)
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

      videoDb.prepare(`UPDATE video_ideas SET status = 'RENDERED' WHERE id = ?`).run(idea.id);

      let ytResult = null;
      if (autoPublishYouTube && BUFFER_GBP_TOKEN && (CHANNELS.yt_main?.enabled || CHANNELS.tt_main?.enabled)) {
        try {
          const pub = await publishYouTubeWithNextDayFallback({
            posts: [captionFull || captionTitle],
            mediaUrl: res.videoUrl,
            videoTitle: captionTitle,
          });
          ytResult = pub.ytResult;
          videoDb.prepare(`UPDATE video_jobs SET status = ?, youtube_post_id = ?, tiktok_post_id = ?, tiktok_status = ?, error_message = '', updated_at = datetime('now') WHERE job_id = ?`).run(
            pub.status,
            ytResult.id || '',
            pub.ttId || '',
            pub.ttStatus || 'PAUSED',
            res.jobId
          );
          if (ytResult.id) {
            const st = await getBufferPostStatus({ token: BUFFER_GBP_TOKEN, postId: ytResult.id }).catch(() => null);
            if (st) ytResult.statusCheck = st;
          }
        } catch (pubErr) {
          // Video .mp4 sudah aman -> tandai PUBLISH_FAILED agar siklus berikutnya langsung retry push tanpa render ulang!
          videoDb.prepare(`UPDATE video_jobs SET status = 'PUBLISH_FAILED', error_message = ?, updated_at = datetime('now') WHERE job_id = ?`).run(
            String(pubErr.message || pubErr).slice(0, 300),
            res.jobId
          );
        }
      }

      return { ok: true, idea, video: res, youtube: ytResult };
    } catch (err) {
      // Tandai PARTIAL (bukan FAILED permanen) agar siklus berikutnya melanjutkan dari checkpoint yang sudah aman!
      videoDb.prepare(`UPDATE video_ideas SET status = 'PARTIAL' WHERE id = ?`).run(idea.id);
      throw err;
    }
  } finally {
    isCycleRunning = false;
  }
}

recoverInterruptedJobs();

const args = process.argv.slice(2);
if (args.includes('--once')) {
  const autoPush = args.includes('--publish');
  const out = await runOneVideoCycle({ autoPublishYouTube: autoPush, force: true });
  console.log(JSON.stringify(out, null, 2));
} else {
  console.log('[marketing-mij-video] Worker 3 video/hari (10:00, 15:00, 20:00 MYT) + checkpoint resume aktif...');
  const tick = () =>
    runOneVideoCycle({ autoPublishYouTube: true, force: false })
      .then((r) => {
        if (r?.ok) console.log('[marketing-mij-video] Done:', r.video?.key || r.resumedPublish?.jobId, r.youtube?.id || '');
        else if (r?.skipped) console.log('[marketing-mij-video] Tick:', r.skipped);
      })
      .catch((e) => console.error('[marketing-mij-video] Error (will resume from checkpoint):', e.message));
  tick();
  setInterval(tick, 5 * 60 * 1000);
}
