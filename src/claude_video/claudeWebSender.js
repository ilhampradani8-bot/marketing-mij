import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { CLAUDE_OUTPUT_DIR, claudeVideoDb } from './claudeVideoDb.js';
import { completeClaudeVideoJob, handleClaudeResponse } from './claudeVideoWorker.js';

export const CLAUDE_SESSION_DIR = '/root/marketing-mij/data/claude_browser_session';
const CHROMIUM_BIN = '/root/.cache/ms-playwright/chromium-1260/chrome-linux64/chrome';

export function hasClaudeBrowserSession() {
  return fs.existsSync(path.join(CLAUDE_SESSION_DIR, 'Default', 'Cookies')) ||
    fs.existsSync(path.join(CLAUDE_SESSION_DIR, 'Default', 'Network', 'Cookies'));
}

async function isClaudeStreaming(page) {
  return page.evaluate(() => {
    const stopBtn = document.querySelector(
      'button[aria-label*="Stop" i], button[data-testid*="stop" i]'
    );
    return Boolean(stopBtn && stopBtn.offsetParent !== null);
  });
}

async function waitForClaudeTurnDone(page, timeoutMs = 900000) {
  const started = Date.now();
  await page.waitForTimeout(2500);

  while (Date.now() - started < timeoutMs) {
    if (!(await isClaudeStreaming(page))) {
      await page.waitForTimeout(2000);
      if (!(await isClaudeStreaming(page))) return true;
    }
    await page.waitForTimeout(3000);
  }
  return false;
}

async function sendPromptInPage(page, text) {
  const inputSel = 'div[contenteditable="true"].ProseMirror, div[contenteditable="true"], textarea';
  const box = page.locator(inputSel).first();
  await box.waitFor({ state: 'visible', timeout: 30000 });
  await box.click();
  await page.evaluate(
    ({ sel, val }) => {
      const el = document.querySelector(sel);
      if (!el) return;
      el.focus();
      if (el.tagName === 'TEXTAREA') {
        el.value = val;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      } else {
        document.execCommand('selectAll', false, null);
        document.execCommand('insertText', false, val);
      }
    },
    { sel: inputSel, val: text }
  );
  await page.waitForTimeout(500);
  const sendBtn = page.locator('button[aria-label*="Send" i], button[data-testid*="send" i]').first();
  if (await sendBtn.isVisible().catch(() => false)) {
    await sendBtn.click();
  } else {
    await page.keyboard.press('Enter');
  }
}

async function tryDownloadMp4FromPage(page, outPath, { isCdp = false } = {}) {
  const mp4Link = page
    .locator('button[aria-label="Download"], a[href*=".mp4"], a[download*=".mp4"], button:has-text("Download")')
    .last();

  if (await mp4Link.isVisible().catch(() => false)) {
    if (isCdp) {
      try {
        const winDownloads = '/mnt/c/Users/mij/Downloads';
        const before = new Set(fs.existsSync(winDownloads) ? fs.readdirSync(winDownloads) : []);
        const cdp = await page.context().newCDPSession(page);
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
          const candidate = nowFiles.find((f) => !before.has(f)) || nowFiles.find((f) => f === path.basename(outPath));
          if (candidate) {
            const src = path.join(winDownloads, candidate);
            if (fs.statSync(src).size > 10240) {
              fs.copyFileSync(src, outPath);
              fs.unlinkSync(src);
              return true;
            }
          }
        }
      } catch {}
    } else {
      try {
        const [download] = await Promise.all([
          page.waitForEvent('download', { timeout: 30000 }),
          mp4Link.click(),
        ]);
        await download.saveAs(outPath);
        if (fs.existsSync(outPath) && fs.statSync(outPath).size > 10240) {
          return true;
        }
      } catch {}
    }
  }

  // 2. Check <video src="...">
  const videoSrc = await page.evaluate(() => {
    const v = document.querySelector('video[src]');
    return v ? v.getAttribute('src') : '';
  });
  if (videoSrc && /^https?:/i.test(videoSrc)) {
    const res = await page.context().request.get(videoSrc);
    if (res.ok()) {
      const buf = await res.body();
      if (buf.length > 10240) {
        fs.writeFileSync(outPath, buf);
        return true;
      }
    }
  }
  return false;
}

/**
 * Sends a pending job to claude.ai Web via persistent Playwright session,
 * handles follow-up nudges if Claude asks questions, and saves the resulting MP4.
 */
const LOCK_FILE = '/tmp/claude_web_sender.lock';

function acquireSendLock(jobId) {
  if (fs.existsSync(LOCK_FILE)) {
    try {
      const info = JSON.parse(fs.readFileSync(LOCK_FILE, 'utf8'));
      const ageMs = Date.now() - Number(info.ts || 0);
      if (ageMs < 15 * 60 * 1000) {
        throw new Error(`Pengiriman sedang dikunci oleh Job #${info.jobId} (anti-double send).`);
      }
    } catch (e) {
      if (e.message.includes('anti-double')) throw e;
    }
  }
  fs.writeFileSync(LOCK_FILE, JSON.stringify({ jobId, ts: Date.now() }), 'utf8');
}

function releaseSendLock() {
  try {
    if (fs.existsSync(LOCK_FILE)) fs.unlinkSync(LOCK_FILE);
  } catch {}
}

export async function sendJobToClaudeWeb(jobId, { chatUrl = '', maxFollowUps = 2, cdpUrl = '' } = {}) {
  const job = claudeVideoDb.prepare('SELECT * FROM cv_jobs WHERE id = ?').get(Number(jobId));
  if (!job) throw new Error(`Job #${jobId} tidak ditemukan.`);

  const otherActive = claudeVideoDb
    .prepare("SELECT id, title FROM cv_jobs WHERE status = 'SENT_TO_CLAUDE' AND id != ? LIMIT 1")
    .get(job.id);
  if (otherActive) {
    throw new Error(`Job #${otherActive.id} (${otherActive.title}) masih dalam status SENT_TO_CLAUDE; tidak boleh kirim double.`);
  }

  acquireSendLock(job.id);

  fs.mkdirSync(CLAUDE_SESSION_DIR, { recursive: true });
  fs.mkdirSync(CLAUDE_OUTPUT_DIR, { recursive: true });

  const outPath = path.join(CLAUDE_OUTPUT_DIR, `job_${job.id}.mp4`);
  let browser = null;
  let context = null;
  if (cdpUrl) {
    browser = await chromium.connectOverCDP(cdpUrl);
    context = browser.contexts()[0] || (await browser.newContext({ acceptDownloads: true }));
  } else {
    context = await chromium.launchPersistentContext(CLAUDE_SESSION_DIR, {
      executablePath: CHROMIUM_BIN,
      headless: true,
      acceptDownloads: true,
      viewport: { width: 1280, height: 860 },
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-blink-features=AutomationControlled',
      ],
    });
  }

  try {
    const pages = context.pages();
    const existingClaudePage = pages.find((pg) => /claude\.ai/i.test(pg.url()));
    const page = existingClaudePage || pages[0] || (await context.newPage());
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
    });

    if (chatUrl) {
      if (page.url() !== chatUrl) {
        await page.goto(chatUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await page.waitForTimeout(2500);
      }
    } else if (!/claude\.ai\/(chat|project)/i.test(page.url())) {
      await page.goto('https://claude.ai/new', { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForTimeout(2500);
    }

    const urlNow = page.url();
    if (/\/login|\/onboarding/i.test(urlNow)) {
      throw new Error('Belum login di claude.ai. Jalankan: node /root/marketing-mij/src/claude_video/loginClaude.js');
    }

    if (await isClaudeStreaming(page)) {
      throw new Error('Claude di tab aktif sedang merender video; dibatalkan agar tidak double kirim.');
    }

    claudeVideoDb
      .prepare("UPDATE cv_jobs SET status = 'SENT_TO_CLAUDE', updated_at = datetime('now') WHERE id = ?")
      .run(job.id);

    await sendPromptInPage(page, job.prompt_text);
    const finished = await waitForClaudeTurnDone(page);
    if (!finished || (await isClaudeStreaming(page))) {
      return {
        ok: true,
        pendingRender: true,
        chatUrl: page.url(),
        message: 'Claude masih merender video; tidak mengirim follow-up.',
      };
    }

    for (let attempt = 0; attempt <= maxFollowUps; attempt++) {
      const downloaded = await tryDownloadMp4FromPage(page, outPath, { isCdp: Boolean(cdpUrl) });
      if (downloaded || (fs.existsSync(outPath) && fs.statSync(outPath).size > 10240)) {
        const completed = await completeClaudeVideoJob(job.id, outPath);
        return { ok: true, chatUrl: page.url(), job: completed };
      }

      if (await isClaudeStreaming(page)) {
        return { ok: true, pendingRender: true, chatUrl: page.url() };
      }

      const lastReply = await page.evaluate(() => {
        const msgs = document.querySelectorAll('[data-testid="assistant-message"], .font-claude-response');
        const last = msgs[msgs.length - 1];
        return last ? last.innerText.slice(0, 1000) : '';
      });

      const handled = await handleClaudeResponse({ jobId: job.id, claudeReply: lastReply });
      if (handled.action !== 'AUTO_REPLY' || attempt === maxFollowUps) {
        return {
          ok: false,
          chatUrl: page.url(),
          lastReply,
          status: handled.job?.status || 'NEEDS_FOLLOWUP',
          error: 'Claude belum menghasilkan file MP4 setelah follow-up.',
        };
      }

      await sendPromptInPage(page, handled.followUpPrompt);
      await waitForClaudeTurnDone(page);
    }

    return { ok: false, error: 'Batas follow-up tercapai tanpa MP4.' };
  } finally {
    releaseSendLock();
    if (cdpUrl) {
      await browser?.close().catch(() => {});
    } else {
      await context?.close().catch(() => {});
    }
  }
}
