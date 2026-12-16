import fs from 'node:fs';
import { getBufferPostStatus } from '../bufferClient.js';
import { getMYTParts } from '../config.js';
import { syncZernioAnalytics } from './igAnalytics.js';
import { initInstagramDB, igDb } from './igDb.js';
import { generateInstagramIdeas } from './igIdeaEngine.js';
import { generateInstagramPost, publishInstagramJob } from './index.js';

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
initInstagramDB();

const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || 'https://marketing-mij.chainasiaconnect.co.id').replace(/\/$/, '');
const BUFFER_IG_TOKEN = process.env.BUFFER_IG_TOKEN || '';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const MAX_POSTS_PER_DAY = 2;
const MIN_GAP_MINUTES = 300; // Jeda minimal 5 jam antar postingan IG per akun
const DAILY_SLOTS_MINUTES = [11 * 60 + 30, 18 * 60 + 30]; // 11:30 MYT (Carousel/Slide) & 18:30 MYT (Single Photo)
const IG_ACCOUNTS = ['ig_main', 'ig_chainasia'];

let isCycleRunning = false;

function countTodayIgJobsMYT(accountRole = 'ig_main') {
  const { dateStr } = getMYTParts();
  const row = igDb
    .prepare(`
      SELECT COUNT(*) AS cnt FROM ig_jobs
      WHERE account_role = ?
        AND status IN ('PUBLISHED','SCHEDULED','PUBLISH_FAILED')
        AND substr(datetime(created_at, '+8 hours'), 1, 10) = ?
    `)
    .get(accountRole, dateStr);
  return Number(row?.cnt || 0);
}

function minutesSinceLastIgJob(accountRole = 'ig_main') {
  const row = igDb
    .prepare(`
      SELECT CAST((julianday('now') - julianday(created_at)) * 1440 AS INTEGER) AS diff_min
      FROM ig_jobs
      WHERE account_role = ?
        AND status IN ('PUBLISHED','SCHEDULED','PUBLISH_FAILED')
      ORDER BY id DESC LIMIT 1
    `)
    .get(accountRole);
  return row ? Number(row.diff_min) : 9999;
}

async function publishWithNextDayFallback(jobId, accountRole = 'ig_main') {
  try {
    return await publishInstagramJob({ jobId, bufferToken: BUFFER_IG_TOKEN, accountRole });
  } catch (err) {
    const msg = String(err.message || err);
    if (!/queue.*limit|scheduled posts|daily.*limit|too many/i.test(msg)) {
      throw err;
    }
    const { minutesOfDay } = getMYTParts();
    const targetMin = DAILY_SLOTS_MINUTES[0];
    const nowUtc = Date.now();
    const nextDayIso = new Date(nowUtc + (24 * 60 + (targetMin - minutesOfDay)) * 60000).toISOString();
    console.log(`[marketing-mij-ig:${accountRole}] Kuota Buffer IG hari ini penuh, jadwalkan ke besok (${nextDayIso})`);
    return await publishInstagramJob({ jobId, dueAt: nextDayIso, bufferToken: BUFFER_IG_TOKEN, accountRole });
  }
}

async function syncScheduledIgPosts() {
  if (!BUFFER_IG_TOKEN) return;
  const rows = igDb
    .prepare("SELECT id, buffer_post_id FROM ig_jobs WHERE status = 'SCHEDULED' AND buffer_post_id != '' ORDER BY id DESC LIMIT 20")
    .all();
  for (const row of rows) {
    try {
      const st = await getBufferPostStatus({ token: BUFFER_IG_TOKEN, postId: row.buffer_post_id });
      const bStatus = String(st?.status || '').toLowerCase();
      if (bStatus === 'sent' || bStatus === 'published') {
        igDb.prepare("UPDATE ig_jobs SET status = 'PUBLISHED', updated_at = datetime('now') WHERE id = ?").run(row.id);
      } else if (bStatus === 'error' || bStatus === 'failed') {
        const errTxt = st?.error?.message || 'Buffer publish error';
        igDb.prepare("UPDATE ig_jobs SET status = 'PUBLISH_FAILED', error_message = ?, updated_at = datetime('now') WHERE id = ?").run(errTxt, row.id);
      }
    } catch {
      // Abaikan sementara jika koneksi Buffer fluktuatif
    }
  }
}

async function runCycle() {
  if (isCycleRunning) return;
  isCycleRunning = true;
  try {
    await syncScheduledIgPosts();
    await syncZernioAnalytics().catch((err) => {
      console.warn('[marketing-mij-ig] Zernio analytics sync dilewati:', err.message);
    });

    if (!BUFFER_IG_TOKEN) {
      return;
    }

    const { minutesOfDay } = getMYTParts();

    for (const accountRole of IG_ACCOUNTS) {
      const todayCount = countTodayIgJobsMYT(accountRole);
      if (todayCount >= MAX_POSTS_PER_DAY) continue;

      const targetSlot = DAILY_SLOTS_MINUTES[todayCount];
      if (minutesOfDay < targetSlot) continue;

      const gap = minutesSinceLastIgJob(accountRole);
      if (todayCount > 0 && gap < MIN_GAP_MINUTES) continue;

      // Slot 0 (11:30 MYT) = Engine 1 (carousel-factory), Slot 1 (18:30 MYT) = Engine 2 (html-carousel-renderer)
      const engine = todayCount % 2 === 0 ? 'carousel-factory' : 'html-carousel-renderer';
      const desiredType = todayCount % 2 === 0 ? 'carousel' : 'photo';

      let idea = igDb
        .prepare("SELECT * FROM ig_ideas WHERE account_role = ? AND status = 'PENDING' AND post_type = ? ORDER BY id ASC LIMIT 1")
        .get(accountRole, desiredType);

      if (!idea) {
        await generateInstagramIdeas({ count: 4, apiKey: GEMINI_API_KEY, accountRole });
        idea = igDb
          .prepare("SELECT * FROM ig_ideas WHERE account_role = ? AND status = 'PENDING' AND post_type = ? ORDER BY id ASC LIMIT 1")
          .get(accountRole, desiredType)
          || igDb.prepare("SELECT * FROM ig_ideas WHERE account_role = ? AND status = 'PENDING' ORDER BY id ASC LIMIT 1").get(accountRole);
      }

      if (!idea) continue;

      igDb.prepare("UPDATE ig_ideas SET status = 'GENERATING' WHERE id = ?").run(idea.id);
      console.log(`[marketing-mij-ig:${accountRole}] Memulai generasi IG (${engine} | ${idea.post_type}): ${idea.theme}`);

      try {
        const result = await generateInstagramPost({
          ideaId: idea.id,
          accountRole,
          engine,
          postType: idea.post_type,
          topic: idea.theme,
          hook: idea.hook,
          angle: idea.angle,
          pillar: idea.pillar,
          apiKey: GEMINI_API_KEY,
          publicBaseUrl: PUBLIC_BASE_URL,
          publishNow: false,
        });

        await publishWithNextDayFallback(result.jobId, accountRole);
        igDb.prepare("UPDATE ig_ideas SET status = 'DONE' WHERE id = ?").run(idea.id);
        console.log(`[marketing-mij-ig:${accountRole}] Sukses publish IG Job #${result.jobId} (${result.postType}, ${result.slideCount} gambar)`);
      } catch (err) {
        igDb.prepare("UPDATE ig_ideas SET status = 'FAILED' WHERE id = ?").run(idea.id);
        console.error(`[marketing-mij-ig:${accountRole}] Gagal memproses ide #${idea.id}:`, err.message);
      }
    }
  } finally {
    isCycleRunning = false;
  }
}

console.log('[marketing-mij-ig] Instagram Photo & Slide Engine berjalan (24/7 UTM)...');
runCycle().catch((e) => console.error('[marketing-mij-ig] Init cycle error:', e));
setInterval(() => {
  runCycle().catch((e) => console.error('[marketing-mij-ig] Loop error:', e));
}, 60 * 1000);
