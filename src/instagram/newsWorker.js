import fs from 'node:fs';
import { getMYTParts } from '../config.js';
import { igDb, initInstagramDB } from './igDb.js';
import { generateNewsCarouselPost } from './igNewsCarousel.js';
import { publishInstagramJob } from './index.js';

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
const GMAIL_ALERT_USER = process.env.GMAIL_ALERT_USER || '';
const GMAIL_ALERT_APP_PASS = process.env.GMAIL_ALERT_APP_PASS || '';
const MIN_CROSS_ENGINE_GAP_MINUTES = 30; // Jeda aman minimal 30 menit agar tidak tabrakan dengan marketing-mij-ig.service

let isRunning = false;

function hasPostedNewsTodayMYT() {
  const { dateStr } = getMYTParts();
  const row = igDb
    .prepare(`
      SELECT COUNT(*) AS cnt FROM ig_jobs
      WHERE theme_style = 'news-carousel'
        AND status IN ('PUBLISHED','SCHEDULED','PUBLISH_FAILED')
        AND substr(datetime(created_at, '+8 hours'), 1, 10) = ?
    `)
    .get(dateStr);
  return Number(row?.cnt || 0) > 0;
}

function minutesSinceLastAnyIgJob() {
  const row = igDb
    .prepare(`
      SELECT CAST((julianday('now') - julianday(created_at)) * 1440 AS INTEGER) AS diff_min
      FROM ig_jobs
      WHERE status IN ('PUBLISHED','SCHEDULED','PUBLISH_FAILED')
      ORDER BY id DESC LIMIT 1
    `)
    .get();
  return row ? Number(row.diff_min) : 9999;
}

async function runAlertCheckCycle() {
  if (isRunning) return;
  isRunning = true;
  try {
    if (!BUFFER_IG_TOKEN || !GMAIL_ALERT_USER || !GMAIL_ALERT_APP_PASS) return;
    if (hasPostedNewsTodayMYT()) return;

    // Pastikan tidak bentrok detik/menit yang sama dengan worker IG utama
    if (minutesSinceLastAnyIgJob() < MIN_CROSS_ENGINE_GAP_MINUTES) {
      return;
    }

    const res = await generateNewsCarouselPost({
      gmailUser: GMAIL_ALERT_USER,
      gmailPass: GMAIL_ALERT_APP_PASS,
      apiKey: GEMINI_API_KEY,
      publicBaseUrl: PUBLIC_BASE_URL,
      allowRssFallback: false, // Hanya jalan saat ada email Google Alert baru masuk
    });

    if (res.skipped) return;

    await publishInstagramJob({ jobId: res.jobId, bufferToken: BUFFER_IG_TOKEN });
    console.log(`[marketing-mij-ig-news] Google Alert baru masuk -> Sukses publish News Carousel #${res.jobId}: ${res.title}`);
  } catch (err) {
    if (!/Tidak ada berita Google Alert baru/i.test(String(err.message || ''))) {
      console.error('[marketing-mij-ig-news] Error:', err.message);
    }
  } finally {
    isRunning = false;
  }
}

console.log('[marketing-mij-ig-news] Watcher Google Alerts aktif (cek tiap 5 menit, max 1x/hari)...');
runAlertCheckCycle().catch((e) => console.error('[marketing-mij-ig-news] Init error:', e));
setInterval(() => {
  runAlertCheckCycle().catch((e) => console.error('[marketing-mij-ig-news] Loop error:', e));
}, 5 * 60 * 1000);
