import fs from 'node:fs';
import { getBufferPostStatus, publishToBuffer } from '../bufferClient.js';
import { CHANNELS, getMYTParts } from '../config.js';
import { db } from '../db.js';
import { fbReelsDb, initFbReelsDB } from './fbReelsDb.js';
import { generateFbReelVideo } from './fbReelsEngine.js';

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
initFbReelsDB();

const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || 'https://marketing-mij.chainasiaconnect.co.id').replace(/\/$/, '');
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const PIXABAY_API_KEY = process.env.PIXABAY_API_KEY || '';
const BUFFER_MAIN_SOCIAL_TOKEN = process.env.BUFFER_MAIN_SOCIAL_TOKEN || '';

// Aturan Aman & Stabil (Reach Terjaga): 5–10 Reels/hari -> 8 Reels/hari, tersebar rata ~110 menit (~2 jam)
const MAX_REELS_PER_DAY = 8;
const MIN_GAP_MINUTES = 95; // Jeda minimal antar Reels (~1.5 - 2 jam)
const MIN_FB_CROSS_GAP_MINUTES = 45; // Jeda minimal 45 menit dari FB Feed Post (fb_main)
const DAILY_SLOTS_MINUTES = [
  8 * 60 + 35,  // 08:35 MYT
  10 * 60 + 25, // 10:25 MYT
  12 * 60 + 15, // 12:15 MYT
  14 * 60 + 5,  // 14:05 MYT
  15 * 60 + 55, // 15:55 MYT
  17 * 60 + 45, // 17:45 MYT
  19 * 60 + 35, // 19:35 MYT
  21 * 60 + 20, // 21:20 MYT
];

let isCycleRunning = false;

function countTodayPostedMYT() {
  const { dateStr } = getMYTParts();
  const row = fbReelsDb
    .prepare(`
      SELECT COUNT(*) AS cnt FROM fb_reels_jobs
      WHERE status IN ('PUBLISHED','SCHEDULED','PUBLISH_FAILED')
        AND substr(datetime(updated_at, '+8 hours'), 1, 10) = ?
    `)
    .get(dateStr);
  return Number(row?.cnt || 0);
}

function getLastPublishedMinutesAgo() {
  const row = fbReelsDb
    .prepare(`
      SELECT (strftime('%s','now') - strftime('%s', updated_at)) / 60.0 AS mins_ago
      FROM fb_reels_jobs
      WHERE status IN ('PUBLISHED','SCHEDULED','PUBLISH_FAILED')
      ORDER BY updated_at DESC LIMIT 1
    `)
    .get();
  return row ? Number(row.mins_ago) : 9999;
}

function getLastFbFeedPostMinutesAgo() {
  try {
    const row = db
      .prepare(`
        SELECT (strftime('%s','now') - strftime('%s', COALESCE(published_at, updated_at, created_at))) / 60.0 AS mins_ago
        FROM queue
        WHERE account_role = 'fb_main' AND status IN ('PUBLISHED','SCHEDULED')
        ORDER BY id DESC LIMIT 1
      `)
      .get();
    return row ? Number(row.mins_ago) : 9999;
  } catch {
    return 9999;
  }
}

async function syncPendingReelsStatuses() {
  if (!BUFFER_MAIN_SOCIAL_TOKEN) return;
  const rows = fbReelsDb
    .prepare(`SELECT id, fb_post_id FROM fb_reels_jobs WHERE status = 'SCHEDULED' AND fb_post_id != '' LIMIT 20`)
    .all();

  for (const r of rows) {
    try {
      const st = await getBufferPostStatus({ token: BUFFER_MAIN_SOCIAL_TOKEN, postId: r.fb_post_id });
      const statusUp = String(st?.status || '').toUpperCase();
      if (statusUp === 'SENT') {
        fbReelsDb
          .prepare(`UPDATE fb_reels_jobs SET status = 'PUBLISHED', updated_at = datetime('now') WHERE id = ?`)
          .run(r.id);
      } else if (statusUp === 'ERROR') {
        fbReelsDb
          .prepare(`UPDATE fb_reels_jobs SET status = 'PUBLISH_FAILED', error_message = ?, updated_at = datetime('now') WHERE id = ?`)
          .run(st?.error?.message || 'Buffer error', r.id);
      }
    } catch {
      // Ignore transient poll errors
    }
  }
}

async function runPostCycle() {
  if (isCycleRunning) return;
  isCycleRunning = true;
  try {
    await syncPendingReelsStatuses();

    const { minutesOfDay, isoMYT } = getMYTParts();
    // Active window: 08:30 - 21:30 MYT
    if (minutesOfDay < 8 * 60 + 30 || minutesOfDay > 21 * 60 + 30) {
      return;
    }

    const todayCount = countTodayPostedMYT();
    if (todayCount >= MAX_REELS_PER_DAY) {
      return;
    }

    const targetSlot = DAILY_SLOTS_MINUTES[todayCount];
    if (minutesOfDay < targetSlot) {
      return;
    }

    const minsAgo = getLastPublishedMinutesAgo();
    if (minsAgo < MIN_GAP_MINUTES) {
      return;
    }

    const fbFeedMinsAgo = getLastFbFeedPostMinutesAgo();
    if (fbFeedMinsAgo < MIN_FB_CROSS_GAP_MINUTES) {
      return;
    }

    if (!BUFFER_MAIN_SOCIAL_TOKEN) {
      console.warn('[fb-reels-poster] BUFFER_MAIN_SOCIAL_TOKEN belum diset, skip cycle.');
      return;
    }

    // Ambil 1 video READY dari mesin pembuat ide/render (tidak render di worker posting)
    const readyJob = fbReelsDb
      .prepare(`SELECT * FROM fb_reels_jobs WHERE status = 'READY' ORDER BY id ASC LIMIT 1`)
      .get();

    if (!readyJob) {
      return;
    }

    console.log(`[fb-reels-poster] (${isoMYT}) Posting slot #${todayCount + 1}/${MAX_REELS_PER_DAY}: ${readyJob.mp4_key} (${readyJob.header_sub})`);

    try {
      const postRes = await publishToBuffer({
        token: BUFFER_MAIN_SOCIAL_TOKEN,
        channelId: CHANNELS.fb_main.channelId,
        service: 'facebook',
        facebookType: 'reel',
        videoTitle: readyJob.header_sub,
        posts: [readyJob.caption_text],
        mediaUrl: readyJob.video_url,
      });

      const newStatus = String(postRes?.status || '').toUpperCase() === 'SENT' ? 'PUBLISHED' : 'SCHEDULED';
      fbReelsDb
        .prepare(`UPDATE fb_reels_jobs SET status = ?, fb_post_id = ?, updated_at = datetime('now') WHERE id = ?`)
        .run(newStatus, postRes.id, readyJob.id);

      console.log(`[fb-reels-poster] Sukses kirim ke Buffer FB Reels (postId=${postRes.id}, status=${newStatus}).`);
    } catch (pubErr) {
      fbReelsDb
        .prepare(`UPDATE fb_reels_jobs SET status = 'PUBLISH_FAILED', error_message = ?, updated_at = datetime('now') WHERE id = ?`)
        .run(String(pubErr.message || pubErr), readyJob.id);
      console.error(`[fb-reels-poster] Gagal publish ${readyJob.mp4_key}:`, pubErr.message);
    }
  } catch (err) {
    console.error('[fb-reels-poster] Error:', err.message);
  } finally {
    isCycleRunning = false;
  }
}

if (process.argv.includes('--test-render')) {
  (async () => {
    console.log('[fb-reels] Running 1x --test-render (status=TEST, tidak masuk jadwal & tidak upload ke Buffer)...');
    const res = await generateFbReelVideo({
      geminiApiKey: GEMINI_API_KEY,
      pixabayApiKey: PIXABAY_API_KEY,
      publicBaseUrl: PUBLIC_BASE_URL,
      durationSec: 20,
      isTest: true,
      forceCategoryId: 'negotiation_dark_psych',
    });
    console.log('[fb-reels] Test render OK:', JSON.stringify(res, null, 2));
    process.exit(0);
  })();
} else {
  console.log(`[fb-reels-poster] Mesin posting aktif (Target: ${MAX_REELS_PER_DAY} Reels/hari, jeda min ${MIN_GAP_MINUTES} menit, 08:30–21:30 MYT).`);
  runPostCycle();
  setInterval(runPostCycle, 60 * 1000);
}
