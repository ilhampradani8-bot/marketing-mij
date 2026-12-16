import fs from 'node:fs';
import { getBufferPostStatus, publishToBuffer } from '../bufferClient.js';
import { CHANNELS, getMYTParts } from '../config.js';
import { fbReelsDb, initFbReelsDB } from '../fb_reels/fbReelsDb.js';
import { igDb, initInstagramDB } from '../instagram/igDb.js';
import { igReelsDb, initIgReelsDB } from './igReelsDb.js';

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
initIgReelsDB();
initFbReelsDB();
initInstagramDB();

const BUFFER_IG_TOKEN = process.env.BUFFER_IG_TOKEN || '';

// Aturan Aman IG Reels: 2-3 Reels/hari random, jeda minimal 3.5 jam (210 menit), anti-bentrok >= 60 menit dengan IG Utama (ig_main)
const MIN_IG_REELS_GAP_MINUTES = 210;
const MIN_IG_MAIN_CROSS_GAP_MINUTES = 60;
const SLOT_MAP = {
  2: [10 * 60 + 15, 18 * 60 + 30],               // 10:15, 18:30 MYT
  3: [9 * 60 + 30, 14 * 60 + 45, 20 * 60 + 15],  // 09:30, 14:45, 20:15 MYT
};

let isCycleRunning = false;

function getOrCreateDailyTarget(dateStr) {
  const existing = igReelsDb.prepare('SELECT target_count FROM ig_reels_daily WHERE date_str = ?').get(dateStr);
  if (existing?.target_count) return Number(existing.target_count);
  const target = Math.random() < 0.5 ? 2 : 3;
  igReelsDb.prepare('INSERT INTO ig_reels_daily (date_str, target_count) VALUES (?, ?)').run(dateStr, target);
  return target;
}

function countTodayIgReelsMYT(dateStr) {
  const row = igReelsDb
    .prepare(`
      SELECT COUNT(*) AS cnt FROM ig_reels_jobs
      WHERE status IN ('PUBLISHED','SCHEDULED','PUBLISH_FAILED')
        AND substr(datetime(created_at, '+8 hours'), 1, 10) = ?
    `)
    .get(dateStr);
  return Number(row?.cnt || 0);
}

function getLastIgReelMinutesAgo() {
  const row = igReelsDb
    .prepare(`
      SELECT (strftime('%s','now') - strftime('%s', created_at)) / 60.0 AS mins_ago
      FROM ig_reels_jobs
      WHERE status IN ('PUBLISHED','SCHEDULED','PUBLISH_FAILED')
      ORDER BY id DESC LIMIT 1
    `)
    .get();
  return row ? Number(row.mins_ago) : 9999;
}

function getLastIgMainPostMinutesAgo() {
  try {
    const row = igDb
      .prepare(`
        SELECT (strftime('%s','now') - strftime('%s', created_at)) / 60.0 AS mins_ago
        FROM ig_jobs
        WHERE account_role = 'ig_main' AND status IN ('PUBLISHED','SCHEDULED')
        ORDER BY id DESC LIMIT 1
      `)
      .get();
    return row ? Number(row.mins_ago) : 9999;
  } catch {
    return 9999;
  }
}

async function syncPendingIgReels() {
  if (!BUFFER_IG_TOKEN) return;
  const rows = igReelsDb
    .prepare(`SELECT id, ig_post_id FROM ig_reels_jobs WHERE status = 'SCHEDULED' AND ig_post_id != '' LIMIT 15`)
    .all();

  for (const r of rows) {
    try {
      const st = await getBufferPostStatus({ token: BUFFER_IG_TOKEN, postId: r.ig_post_id });
      const statusUp = String(st?.status || '').toUpperCase();
      if (statusUp === 'SENT') {
        igReelsDb
          .prepare(`UPDATE ig_reels_jobs SET status = 'PUBLISHED', updated_at = datetime('now') WHERE id = ?`)
          .run(r.id);
      } else if (statusUp === 'ERROR') {
        igReelsDb
          .prepare(`UPDATE ig_reels_jobs SET status = 'PUBLISH_FAILED', error_message = ?, updated_at = datetime('now') WHERE id = ?`)
          .run(st?.error?.message || 'Buffer error', r.id);
      }
    } catch {
      // Ignore transient poll errors
    }
  }
}

function pickRandomUnpushedReel() {
  const pushedIds = new Set(
    igReelsDb.prepare('SELECT fb_job_id FROM ig_reels_jobs').all().map((r) => r.fb_job_id)
  );
  const candidates = fbReelsDb
    .prepare(`
      SELECT job_id, category, header_sub, caption_text, video_url
      FROM fb_reels_jobs
      WHERE status IN ('READY', 'PUBLISHED', 'SCHEDULED') AND video_url != ''
      ORDER BY id DESC LIMIT 40
    `)
    .all()
    .filter((j) => !pushedIds.has(j.job_id));

  if (candidates.length === 0) return null;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

async function runCycle() {
  if (isCycleRunning) return;
  isCycleRunning = true;
  try {
    await syncPendingIgReels();

    const { dateStr, minutesOfDay, isoMYT } = getMYTParts();
    // Active window: 09:00 - 21:30 MYT
    if (minutesOfDay < 9 * 60 || minutesOfDay > 21 * 60 + 30) {
      return;
    }

    const dailyTarget = getOrCreateDailyTarget(dateStr);
    const todayCount = countTodayIgReelsMYT(dateStr);
    if (todayCount >= dailyTarget) {
      return;
    }

    const slots = SLOT_MAP[dailyTarget] || SLOT_MAP[2];
    if (minutesOfDay < slots[todayCount]) {
      return;
    }

    const minsAgo = getLastIgReelMinutesAgo();
    if (minsAgo < MIN_IG_REELS_GAP_MINUTES) {
      return;
    }

    // Anti-bentrok dengan mesin IG Utama (photo/carousel)
    const igMainMinsAgo = getLastIgMainPostMinutesAgo();
    if (igMainMinsAgo < MIN_IG_MAIN_CROSS_GAP_MINUTES) {
      return;
    }

    if (!BUFFER_IG_TOKEN) {
      console.warn('[ig-reels] BUFFER_IG_TOKEN belum diset, skip cycle.');
      return;
    }

    const chosen = pickRandomUnpushedReel();
    if (!chosen) {
      return;
    }

    console.log(`[ig-reels] (${isoMYT}) Posting slot #${todayCount + 1}/${dailyTarget} ke @mijdigital2026: ${chosen.header_sub}`);

    try {
      const postRes = await publishToBuffer({
        token: BUFFER_IG_TOKEN,
        channelId: CHANNELS.ig_main.channelId,
        service: 'instagram',
        instagramType: 'reel',
        posts: [chosen.caption_text],
        mediaUrl: chosen.video_url,
      });

      const newStatus = String(postRes?.status || '').toUpperCase() === 'SENT' ? 'PUBLISHED' : 'SCHEDULED';
      igReelsDb.prepare(`
        INSERT INTO ig_reels_jobs (fb_job_id, category, header_sub, caption_text, video_url, status, ig_post_id)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        chosen.job_id,
        chosen.category,
        chosen.header_sub,
        chosen.caption_text,
        chosen.video_url,
        newStatus,
        postRes.id
      );

      console.log(`[ig-reels] Sukses kirim ke Buffer IG Reels (postId=${postRes.id}, status=${newStatus}).`);
    } catch (pubErr) {
      igReelsDb.prepare(`
        INSERT INTO ig_reels_jobs (fb_job_id, category, header_sub, caption_text, video_url, status, error_message)
        VALUES (?, ?, ?, ?, ?, 'PUBLISH_FAILED', ?)
      `).run(
        chosen.job_id,
        chosen.category,
        chosen.header_sub,
        chosen.caption_text,
        chosen.video_url,
        String(pubErr.message || pubErr)
      );
      console.error(`[ig-reels] Gagal publish ${chosen.job_id}:`, pubErr.message);
    }
  } catch (err) {
    console.error('[ig-reels] Error:', err.message);
  } finally {
    isCycleRunning = false;
  }
}

console.log(`[ig-reels] Mesin IG Reels (@mijdigital2026) aktif (2–3 random/hari, jeda min ${MIN_IG_REELS_GAP_MINUTES} menit, anti-bentrok ${MIN_IG_MAIN_CROSS_GAP_MINUTES} menit dengan IG Utama).`);
runCycle();
setInterval(runCycle, 60 * 1000);
