import fs from 'node:fs';
import { fbReelsDb, initFbReelsDB } from './fbReelsDb.js';
import { createAndSaveReelIdea, renderReelFromIdea } from './fbReelsEngine.js';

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

// Menjaga stok siap tayang di antrian tanpa mengganggu proses posting
const TARGET_NEW_IDEAS = 4;
const TARGET_READY_VIDEOS = 4;

let isIdeaCycleRunning = false;

async function runIdeaAndRenderCycle() {
  if (isIdeaCycleRunning) return;
  isIdeaCycleRunning = true;
  try {
    // 1. Pastikan stok ide 'NEW' mencukupi
    const newIdeasCount = Number(
      fbReelsDb.prepare(`SELECT COUNT(*) AS cnt FROM fb_reels_ideas WHERE status = 'NEW'`).get()?.cnt || 0
    );
    if (newIdeasCount < TARGET_NEW_IDEAS) {
      const idea = await createAndSaveReelIdea({ geminiApiKey: GEMINI_API_KEY });
      console.log(`[fb-reels-ideas] Ide baru disimpan (#${idea.id}): [${idea.category}] ${idea.header_sub}`);
    }

    // 2. Pastikan stok video 'READY' siap posting mencukupi
    const readyCount = Number(
      fbReelsDb.prepare(`SELECT COUNT(*) AS cnt FROM fb_reels_jobs WHERE status = 'READY'`).get()?.cnt || 0
    );
    if (readyCount < TARGET_READY_VIDEOS) {
      const nextIdea = fbReelsDb
        .prepare(`SELECT * FROM fb_reels_ideas WHERE status = 'NEW' ORDER BY id ASC LIMIT 1`)
        .get();
      if (nextIdea) {
        try {
          const res = await renderReelFromIdea(nextIdea, {
            pixabayApiKey: PIXABAY_API_KEY,
            publicBaseUrl: PUBLIC_BASE_URL,
            durationSec: 20,
          });
          console.log(`[fb-reels-ideas] Video READY (#${res.jobId}): ${res.mp4Key} (stok READY=${readyCount + 1}/${TARGET_READY_VIDEOS})`);
        } catch (renderErr) {
          fbReelsDb
            .prepare(`UPDATE fb_reels_ideas SET status = 'FAILED', error_message = ?, updated_at = datetime('now') WHERE id = ?`)
            .run(String(renderErr.message || renderErr), nextIdea.id);
          console.error(`[fb-reels-ideas] Gagal render ide #${nextIdea.id}:`, renderErr.message);
        }
      }
    }
  } catch (err) {
    console.error('[fb-reels-ideas] Error:', err.message);
  } finally {
    isIdeaCycleRunning = false;
  }
}

console.log(`[fb-reels-ideas] Mesin pembuat ide & pre-render aktif (Target stok: ${TARGET_NEW_IDEAS} ide NEW, ${TARGET_READY_VIDEOS} video READY).`);
runIdeaAndRenderCycle();
setInterval(runIdeaAndRenderCycle, 90 * 1000);
