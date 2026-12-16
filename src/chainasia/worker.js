import fs from 'node:fs';
import { getBufferPostStatus } from '../bufferClient.js';
import { getMYTParts } from '../config.js';
import { caDb, initChainAsiaDB } from './caDb.js';
import { generateChainAsiaResearchNews, publishChainAsiaJob } from './caEngine.js';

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
initChainAsiaDB();

const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || 'https://marketing-mij.chainasiaconnect.co.id').replace(/\/$/, '');
const BUFFER_IG_TOKEN = process.env.BUFFER_IG_TOKEN || '';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GMAIL_CHAINASIA_USER = process.env.GMAIL_CHAINASIA_USER || '';
const GMAIL_CHAINASIA_APP_PASS = process.env.GMAIL_CHAINASIA_APP_PASS || '';

const MIN_GAP_MINUTES = 15; // Tanpa batas harian; jeda aman 15 menit antar alert baru

let isRunning = false;

function countTodayResearchNewsMYT() {
  const { dateStr } = getMYTParts();
  return Number(caDb.prepare(`
    SELECT COUNT(*) AS cnt FROM ca_jobs
    WHERE theme_style = 'research-news'
      AND status IN ('PUBLISHED','SCHEDULED','PUBLISH_FAILED')
      AND substr(datetime(created_at, '+8 hours'), 1, 10) = ?
  `).get(dateStr)?.cnt || 0);
}

function minutesSinceLastCaJob() {
  const row = caDb.prepare(`
    SELECT CAST((julianday('now') - julianday(created_at)) * 1440 AS INTEGER) AS diff_min
    FROM ca_jobs WHERE status IN ('PUBLISHED','SCHEDULED','PUBLISH_FAILED') ORDER BY id DESC LIMIT 1
  `).get();
  return row ? Number(row.diff_min) : 9999;
}

async function syncScheduled() {
  if (!BUFFER_IG_TOKEN) return;
  const rows = caDb.prepare("SELECT id, buffer_post_id FROM ca_jobs WHERE status = 'SCHEDULED' AND buffer_post_id != '' ORDER BY id DESC LIMIT 15").all();
  for (const r of rows) {
    try {
      const st = await getBufferPostStatus({ token: BUFFER_IG_TOKEN, postId: r.buffer_post_id });
      const b = String(st?.status || '').toLowerCase();
      if (b === 'sent' || b === 'published') caDb.prepare("UPDATE ca_jobs SET status = 'PUBLISHED', updated_at = datetime('now') WHERE id = ?").run(r.id);
      else if (b === 'error' || b === 'failed') caDb.prepare("UPDATE ca_jobs SET status = 'PUBLISH_FAILED', error_message = ?, updated_at = datetime('now') WHERE id = ?").run(st?.error?.message || 'Error', r.id);
    } catch {}
  }
}

async function runResearchAlertCycle() {
  if (isRunning) return;
  isRunning = true;
  try {
    await syncScheduled();
    if (!BUFFER_IG_TOKEN || !GMAIL_CHAINASIA_USER || !GMAIL_CHAINASIA_APP_PASS) return;
    if (minutesSinceLastCaJob() < MIN_GAP_MINUTES) return;

    const newsRes = await generateChainAsiaResearchNews({
      gmailUser: GMAIL_CHAINASIA_USER,
      gmailPass: GMAIL_CHAINASIA_APP_PASS,
      apiKey: GEMINI_API_KEY,
      publicBaseUrl: PUBLIC_BASE_URL,
    });

    if (!newsRes.skipped) {
      await publishChainAsiaJob({ jobId: newsRes.jobId, bufferToken: BUFFER_IG_TOKEN });
      console.log(`[marketing-mij-ig-chainasia] Published Research Alert #${newsRes.jobId}: ${newsRes.title}`);
    }
  } catch (e) {
    if (!/Belum ada email Google Alert/i.test(String(e.message || ''))) {
      console.error('[marketing-mij-ig-chainasia] Research alert error:', e.message);
    }
  } finally {
    isRunning = false;
  }
}

console.log('[marketing-mij-ig-chainasia] Watcher Google Alert "research international" aktif (100% berita riset, tanpa postingan random/iklan)...');
runResearchAlertCycle().catch((e) => console.error('[marketing-mij-ig-chainasia] Init error:', e));
setInterval(() => {
  runResearchAlertCycle().catch((e) => console.error('[marketing-mij-ig-chainasia] Loop error:', e));
}, 5 * 60 * 1000);
