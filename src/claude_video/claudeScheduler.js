import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { CLAUDE_OUTPUT_DIR, claudeVideoDb, initClaudeVideoDB } from './claudeVideoDb.js';
import {
  completeClaudeVideoJob,
  handleClaudeResponse,
  runOneClaudeVideoAutoCycle,
  syncCompletedClaudeVideos,
} from './claudeVideoWorker.js';
import { sendJobToClaudeWeb } from './claudeWebSender.js';

const CDP_URL = process.env.CLAUDE_CDP_URL || 'http://127.0.0.1:9222';
const TARGET_CHAT_URL = process.env.CLAUDE_3D_CHAT_URL || 'https://claude.ai/chat/2c896957-dc72-3a81-86cd-e7d1285d8bba';
const MAX_PER_DAY = Number(process.env.CLAUDE_VIDEO_MAX_PER_DAY || 3);
const MIN_GAP_MINUTES = Number(process.env.CLAUDE_VIDEO_MIN_GAP_MIN || 240);
const TICK_MS = Number(process.env.CLAUDE_VIDEO_TICK_MS || 5 * 60 * 1000);

function loadEnv(envPath = '/root/marketing-mij/.env') {
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#') || !t.includes('=')) continue;
    const eq = t.indexOf('=');
    const k = t.slice(0, eq).trim();
    const v = t.slice(eq + 1).trim();
    if (!(k in process.env)) process.env[k] = v;
  }
}

loadEnv();
initClaudeVideoDB();

async function isCdpAlive() {
  const timer = setTimeout(() => {
    console.warn('[Claude-Scheduler] Tick timeout (>6m), resetting lock.');
    running = false;
  }, 6 * 60 * 1000);
  try {
    const res = await fetch(`${CDP_URL}/json/version`, { signal: AbortSignal.timeout(2500) });
    return res.ok;
  } catch {
    return false;
  }
}

async function tryCollectInProgressJob(job) {
  let browser;
  const timer = setTimeout(() => {
    console.warn('[Claude-Scheduler] Tick timeout (>6m), resetting lock.');
    running = false;
  }, 6 * 60 * 1000);
  try {
    browser = await chromium.connectOverCDP(CDP_URL);
    const ctx = browser.contexts()[0];
    if (!ctx) return false;
    const page = ctx.pages().find((pg) => /claude\.ai\/chat\//i.test(pg.url())) || ctx.pages()[0];
    if (!page) return false;

    const isStreaming = await page.evaluate(() => {
      const stopBtn = document.querySelector('button[aria-label*="Stop" i], button[data-testid*="stop" i]');
      return Boolean(stopBtn && stopBtn.offsetParent !== null);
    });
    if (isStreaming) {
      console.log(`[Claude-Scheduler] Job #${job.id} masih dirender di Claude...`);
      return false;
    }

    const outPath = path.join(CLAUDE_OUTPUT_DIR, `job_${job.id}.mp4`);
    const mp4Link = page
      .locator('button[aria-label="Download"], a[href*=".mp4"], a[download*=".mp4"], button:has-text("Download")')
      .last();
    if (await mp4Link.isVisible().catch(() => false)) {
      const winDownloads = '/mnt/c/Users/mij/Downloads';
      const before = new Set(fs.existsSync(winDownloads) ? fs.readdirSync(winDownloads) : []);
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Browser.setDownloadBehavior', {
        behavior: 'allow',
        downloadPath: 'C:\\Users\\mij\\Downloads',
        eventsEnabled: true,
      });
      await mp4Link.click();
      for (let i = 0; i < 30; i++) {
        await page.waitForTimeout(1000);
        if (!fs.existsSync(winDownloads)) continue;
        const nowFiles = fs.readdirSync(winDownloads).filter((f) => /\.mp4$/i.test(f));
        const candidate = nowFiles.find((f) => !before.has(f)) || nowFiles.find((f) => f === `job_${job.id}.mp4`);
        if (candidate) {
          const src = path.join(winDownloads, candidate);
          if (fs.statSync(src).size > 10240) {
            fs.copyFileSync(src, outPath);
            fs.unlinkSync(src);
            await completeClaudeVideoJob(job.id, outPath);
            console.log(`[Claude-Scheduler] Job #${job.id} selesai diunduh & disimpan.`);
            return true;
          }
        }
      }
    } else {
      // Claude stopped streaming without producing a Download button -> text-only reply, auto-nudge
      const lastReply = await page.evaluate(() => {
        const msgs = document.querySelectorAll('[data-testid="assistant-message"], .font-claude-response');
        const last = msgs[msgs.length - 1];
        return last ? last.innerText.slice(0, 800) : '';
      });
      const nudgeCount = (String(job.error_message || '').match(/\[NUDGE\]/g) || []).length;
      if (lastReply && nudgeCount < 2) {
        const handled = await handleClaudeResponse({ jobId: job.id, claudeReply: lastReply });
        if (handled.action === 'AUTO_REPLY' && handled.followUpPrompt) {
          const inputSel = 'div[contenteditable="true"].ProseMirror, div[contenteditable="true"], textarea';
          const box = page.locator(inputSel).first();
          if (await box.isVisible().catch(() => false)) {
            await box.click();
            await page.evaluate(
              ({ sel, val }) => {
                const el = document.querySelector(sel);
                if (!el) return;
                el.focus();
                document.execCommand('selectAll', false, null);
                document.execCommand('insertText', false, val);
              },
              { sel: inputSel, val: handled.followUpPrompt }
            );
            await page.waitForTimeout(400);
            const sendBtn = page.locator('button[aria-label*="Send" i], button[data-testid*="send" i]').first();
            if (await sendBtn.isVisible().catch(() => false)) await sendBtn.click();
            else await page.keyboard.press('Enter');
            claudeVideoDb
              .prepare("UPDATE cv_jobs SET status = 'SENT_TO_CLAUDE', error_message = ?, updated_at = datetime('now') WHERE id = ?")
              .run(`${job.error_message || ''}[NUDGE]`, job.id);
            console.log(`[Claude-Scheduler] Job #${job.id} balas teks saja -> auto-nudge terkirim.`);
          }
        }
      }
    }
    return false;
  } catch (err) {
    console.warn(`[Claude-Scheduler] Cek Job #${job.id} gagal:`, err?.message || err);
    return false;
  } finally {
    await browser?.close().catch(() => {});
  }
}

let running = false;

async function tick() {
  if (running) return;
  running = true;
  const timer = setTimeout(() => {
    console.warn('[Claude-Scheduler] Tick timeout (>6m), resetting lock.');
    running = false;
  }, 6 * 60 * 1000);
  try {
    await syncCompletedClaudeVideos().catch(() => {});

    const alive = await isCdpAlive();
    if (!alive) {
      console.log('[Claude-Scheduler] Chrome CDP 9222 tidak aktif; melewati siklus web-send.');
      return;
    }

    const inProgress = claudeVideoDb
      .prepare("SELECT * FROM cv_jobs WHERE status = 'SENT_TO_CLAUDE' ORDER BY id DESC LIMIT 1")
      .get();
    if (inProgress) {
      await tryCollectInProgressJob(inProgress);
      return;
    }

    const todayRow = claudeVideoDb
      .prepare(
        `SELECT COUNT(*) AS cnt FROM cv_jobs
         WHERE status IN ('READY_LOCAL', 'PUBLISHED', 'SENT_TO_CLAUDE')
           AND date(updated_at, '+8 hours') = date('now', '+8 hours')`
      )
      .get();
    const todayCount = Number(todayRow?.cnt || 0);
    if (todayCount >= MAX_PER_DAY) {
      console.log(`[Claude-Scheduler] Kuota harian tercapai (${todayCount}/${MAX_PER_DAY}).`);
      return;
    }

    const lastSent = claudeVideoDb
      .prepare(
        `SELECT (strftime('%s', 'now') - strftime('%s', updated_at)) / 60.0 AS mins_ago
         FROM cv_jobs WHERE status IN ('READY_LOCAL', 'PUBLISHED')
         ORDER BY id DESC LIMIT 1`
      )
      .get();
    if (lastSent && Number(lastSent.mins_ago) < MIN_GAP_MINUTES) {
      return;
    }

    let job = claudeVideoDb
      .prepare("SELECT * FROM cv_jobs WHERE status = 'PENDING' ORDER BY id ASC LIMIT 1")
      .get();
    if (!job) {
      const cycle = await runOneClaudeVideoAutoCycle({
        geminiApiKey: process.env.GEMINI_API_KEY || '',
      });
      job = cycle?.job || null;
    }

    if (!job) return;
    console.log(`[Claude-Scheduler] Mengirim Job #${job.id} (${job.title}) ke sesi 3D VIDEO...`);
    const res = await sendJobToClaudeWeb(job.id, {
      cdpUrl: CDP_URL,
      chatUrl: TARGET_CHAT_URL,
      maxFollowUps: 2,
    });
    console.log(`[Claude-Scheduler] Job #${job.id} hasil:`, res.ok ? 'SUCCESS' : res.error);
  } catch (err) {
    console.error('[Claude-Scheduler] Error tick:', err?.message || err);
  } finally {
    clearTimeout(timer);
    running = false;
  }
}

console.log(`[Claude-Scheduler] Aktif (maks ${MAX_PER_DAY}/hari, jeda ${MIN_GAP_MINUTES}m, cek tiap ${TICK_MS / 1000}s)`);
tick();
setInterval(tick, TICK_MS);
