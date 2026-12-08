import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/**
 * Mengambil sinyal tren bisnis & SEO untuk TikTok/Shorts:
 * 1. Jika TIKTOK_MS_TOKEN ada di .env, coba tarik hashtag & views live via TikTokApi (Playwright).
 * 2. Selalu gabungkan/fallback dengan YouTube & Google Autocomplete B2B + Google Trends RSS (US/MY)
 *    agar tetap 100% jalan walau TikTok memblokir headless browser.
 */
export async function getRealtimeTikTokTrends({ seeds = ['small business tips', 'business owner', 'website design'] } = {}) {
  const msToken = (process.env.TIKTOK_MS_TOKEN || '').trim();
  const tiktokHashtags = [];
  const tiktokHooks = [];
  let source = 'google_youtube_trends';

  if (msToken) {
    try {
      const pyScript = `
import asyncio, json, os
from TikTokApi import TikTokApi
async def run():
    tok = os.environ.get("TIKTOK_MS_TOKEN", "")
    out = []
    async with TikTokApi() as api:
        await api.create_sessions(
            ms_tokens=[tok], num_sessions=1, sleep_after=2, browser="chromium", headless=True,
            executable_path="/root/.cache/puppeteer/chrome/linux-146.0.7680.31/chrome-linux64/chrome"
        )
        async for v in api.hashtag(name="smallbusiness").videos(count=6):
            d = v.as_dict
            out.append({
                "desc": str(d.get("desc", ""))[:120],
                "plays": d.get("stats", {}).get("playCount", 0),
                "tags": [c.get("hashtagName") for c in (d.get("textExtra") or []) if c.get("hashtagName")][:4],
            })
    print(json.dumps(out))
asyncio.run(run())
`;
      const { stdout } = await execFileAsync(
        '/root/MoneyPrinterTurbo/.venv/bin/python',
        ['-c', pyScript],
        { timeout: 18000, maxBuffer: 2 * 1024 * 1024 }
      );
      const parsed = JSON.parse(stdout.trim() || '[]');
      if (Array.isArray(parsed) && parsed.length > 0) {
        source = 'tiktok_live+seo';
        for (const item of parsed) {
          if (item.desc) tiktokHooks.push(item.desc);
          for (const t of item.tags || []) tiktokHashtags.push(`#${t}`);
        }
      }
    } catch {
      // Fallback mulus ke Google/YouTube Trends jika msToken kedaluwarsa/terblokir
    }
  }

  // Ambil suggest kata kunci bisnis populer via curl -4 (aman dari hang undici IPv6)
  const suggestResults = [];
  for (const q of seeds.slice(0, 3)) {
    try {
      const { stdout } = await execFileAsync(
        'curl',
        ['-4', '-sS', '--max-time', '6', `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q=${encodeURIComponent(q)}`],
        { maxBuffer: 512 * 1024 }
      );
      const arr = JSON.parse(stdout || '[]');
      if (Array.isArray(arr?.[1])) {
        suggestResults.push(...arr[1].slice(0, 4));
      }
    } catch {}
  }

  // Ambil topik tren harian US & MY dari Google Trends RSS
  const dailyTrends = [];
  for (const geo of ['US', 'MY']) {
    try {
      const { stdout } = await execFileAsync(
        'curl',
        ['-4', '-sS', '--max-time', '6', `https://trends.google.com/trending/rss?geo=${geo}`],
        { maxBuffer: 512 * 1024 }
      );
      const matches = [...stdout.matchAll(/<title>([^<]+)<\/title>/g)]
        .map((m) => m[1].trim())
        .filter((t) => t && t !== 'Daily Search Trends');
      dailyTrends.push(...matches.slice(0, 5));
    } catch {}
  }

  return {
    source,
    trendingHooks: [...new Set([...tiktokHooks, ...suggestResults])].slice(0, 10),
    trendingHashtags: [...new Set(tiktokHashtags)].slice(0, 8),
    dailyTrends: [...new Set(dailyTrends)].slice(0, 8),
  };
}
