import fs from 'node:fs';
import { chromium } from 'playwright-core';

export const CLAUDE_SESSION_DIR = '/root/marketing-mij/data/claude_browser_session';
export const CHROMIUM_BIN = '/root/.cache/ms-playwright/chromium-1260/chrome-linux64/chrome';

fs.mkdirSync(CLAUDE_SESSION_DIR, { recursive: true });

if (!process.env.DISPLAY) {
  process.env.DISPLAY = ':0';
}

console.log('[Claude-Login] Membuka Chromium di layar UTM (DISPLAY=' + process.env.DISPLAY + ')...');
console.log('[Claude-Login] Silakan login ke akun Claude Free di https://claude.ai, lalu tutup jendela browser setelah masuk ke chat.');

const context = await chromium.launchPersistentContext(CLAUDE_SESSION_DIR, {
  executablePath: CHROMIUM_BIN,
  headless: false,
  viewport: { width: 1280, height: 860 },
  args: [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--disable-gpu',
    '--ozone-platform=x11',
    '--disable-blink-features=AutomationControlled',
  ],
});

const page = context.pages()[0] || (await context.newPage());
await page.addInitScript(() => {
  Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
});
await page.goto('https://claude.ai', { waitUntil: 'domcontentloaded', timeout: 60000 });

context.on('close', () => {
  console.log('[Claude-Login] Browser ditutup. Session login claude.ai tersimpan di:', CLAUDE_SESSION_DIR);
  process.exit(0);
});
