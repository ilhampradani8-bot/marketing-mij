import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { CLAUDE_SESSION_DIR } from './claudeWebSender.js';

const CHROMIUM_BIN = '/root/.cache/ms-playwright/chromium-1260/chrome-linux64/chrome';

/**
 * Injects a claude.ai sessionKey cookie into the persistent Playwright session
 * so headless automation works without opening a GUI browser.
 */
export async function importClaudeSessionKey(sessionKey) {
  const cleanKey = String(sessionKey || '').trim();
  if (!cleanKey) throw new Error('sessionKey wajib diisi.');

  fs.mkdirSync(CLAUDE_SESSION_DIR, { recursive: true });
  const context = await chromium.launchPersistentContext(CLAUDE_SESSION_DIR, {
    executablePath: CHROMIUM_BIN,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });

  try {
    await context.addCookies([
      {
        name: 'sessionKey',
        value: cleanKey,
        domain: '.claude.ai',
        path: '/',
        httpOnly: true,
        secure: true,
        sameSite: 'Lax',
      },
    ]);

    const page = context.pages()[0] || (await context.newPage());
    await page.goto('https://claude.ai/new', { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(2500);
    const urlNow = page.url();
    const loggedIn = !/\/login|\/onboarding/i.test(urlNow);
    return { ok: loggedIn, url: urlNow };
  } finally {
    await context.close().catch(() => {});
  }
}
