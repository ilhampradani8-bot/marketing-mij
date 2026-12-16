import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { getBufferPostStatus, publishToBuffer } from '../bufferClient.js';
import { CHANNELS, getMYTParts } from '../config.js';
import { fetchPixabayBackground, renderInstagramSlides } from '../instagram/igRenderer.js';
import { callGeminiWithRotation } from '../video/geminiClient.js';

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

const JOURNAL_TOPICS_PATH = '/root/journal/scripts/published_topics.json';
const DB_PATH = '/root/marketing-mij/data/journal_ig.db';
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const jDb = new DatabaseSync(DB_PATH);

jDb.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 5000;
  CREATE TABLE IF NOT EXISTS journal_ig_posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    job_uid TEXT NOT NULL UNIQUE,
    slug TEXT NOT NULL,
    title TEXT NOT NULL,
    journal_url TEXT NOT NULL,
    doi_url TEXT DEFAULT '',
    angle_used TEXT NOT NULL DEFAULT '',
    hook_used TEXT NOT NULL DEFAULT '',
    pixabay_query TEXT DEFAULT '',
    slides_json TEXT NOT NULL DEFAULT '[]',
    media_urls_json TEXT NOT NULL DEFAULT '[]',
    caption TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'READY',
    buffer_post_id TEXT DEFAULT '',
    error_message TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_journal_ig_slug ON journal_ig_posts(slug);
  CREATE INDEX IF NOT EXISTS idx_journal_ig_status ON journal_ig_posts(status);
`);

const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || 'https://marketing-mij.chainasiaconnect.co.id').replace(/\/$/, '');
const BUFFER_IG_TOKEN = process.env.BUFFER_IG_TOKEN || '';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const MAX_POSTS_PER_DAY = 2;
const MIN_GAP_MINUTES = 240; // Jeda minimal 4 jam antar post jurnal
const DAILY_SLOTS_MINUTES = [14 * 60 + 30, 20 * 60 + 30]; // 14:30 MYT & 20:30 MYT (2x/hari)

let isRunning = false;

export function pickNextJournalFromTop10() {
  if (!fs.existsSync(JOURNAL_TOPICS_PATH)) return null;
  const all = JSON.parse(fs.readFileSync(JOURNAL_TOPICS_PATH, 'utf8'));
  const top10 = (Array.isArray(all) ? all : []).filter((x) => x?.slug && x?.title).slice(0, 10);
  if (top10.length === 0) return null;

  const statsRows = jDb
    .prepare(`
      SELECT slug, COUNT(*) AS cnt, MAX(created_at) AS last_at
      FROM journal_ig_posts
      WHERE status IN ('PUBLISHED', 'SCHEDULED')
      GROUP BY slug
    `)
    .all();
  const statMap = new Map(statsRows.map((r) => [r.slug, r]));

  const ranked = top10
    .map((item, idx) => {
      const st = statMap.get(item.slug);
      return {
        item,
        idx,
        cnt: Number(st?.cnt || 0),
        lastAt: st?.last_at || '',
      };
    })
    .sort((a, b) => {
      if (a.cnt !== b.cnt) return a.cnt - b.cnt;
      if (a.lastAt !== b.lastAt) return a.lastAt.localeCompare(b.lastAt);
      return a.idx - b.idx;
    });

  const chosen = ranked[0].item;
  const prevAngles = jDb
    .prepare('SELECT hook_used, angle_used FROM journal_ig_posts WHERE slug = ? ORDER BY id DESC LIMIT 10')
    .all(chosen.slug);

  return { chosen, prevAngles };
}

export async function generateJournalCarousel({ chosen, prevAngles = [], dryRun = false } = {}) {
  const journalUrl = `https://journal.chainasiaconnect.co.id/${chosen.slug}`;
  const doiUrl = chosen.doi ? `https://doi.org/${chosen.doi}` : '';
  const prevHistory = prevAngles.length > 0
    ? prevAngles.map((p, i) => `${i + 1}. Hook: "${p.hook_used}" | Angle: ${p.angle_used}`).join('\n')
    : 'Belum pernah dibahas sebelumnya.';

  const prompt = `Kamu adalah Content Creator & Edukator Bisnis untuk @chainasiaconnect.co.id.
Tugasmu membuat 1 Carousel Instagram 6-slide yang SANGAT MENARIK (hook tajam) dan MENDALAM (deep & praktis) dalam BAHASA INDONESIA UNTUK AUDIENS AWAM berdasarkan riset berikut:

JUDUL RISET: ${chosen.title}
TANGGAL TERBIT: ${chosen.date || '-'}
LINK JURNAL: ${journalUrl}
DOI: ${doiUrl || '-'}

RIWAYAT SUDUT PANDANG YANG SUDAH PERNAH DIBAHAS (WAJIB HINDARI & BUAT SUDUT PANDANG BARU YANG BERBEDA):
${prevHistory}

ATURAN WAJIB:
1. BAHASA UNTUK AWAM: Gunakan Bahasa Indonesia sehari-hari yang jelas, mengalir, dan mudah dipahami orang awam/pelaku usaha. Jika ada istilah teknis/hukum/akademik (seperti eksonerasi, SLA, rantai pasok, ekonomi sirkular), WAJIB diterjemahkan jadi contoh nyata yang gampang dicerna!
2. HOOK TAJAM: Slide 1 harus langsung menyentuh masalah/kerugian nyata yang bikin orang berhenti scroll.
3. PEMBAHASAN DEEP: Slides 2-5 jangan cuma mengulang judul! Kupas tuntas:
   - Slide 2: Akar masalah tersembunyi yang sering tidak disadari orang awam
   - Slide 3: Dampak nyatanya ke uang/operasional sehari-hari
   - Slide 4: Mekanisme solusi konkret dari riset ini (langkah/cara kerjanya)
   - Slide 5: Contoh penerapan nyata & keuntungan jangka panjangnya
4. PROMOSI LINK & CTA FOLLOW DI CAPTION: Di akhir caption, ajak pembaca membaca riset lengkapnya, cantumkan link: ${journalUrl}${doiUrl ? ` dan DOI: ${doiUrl}` : ''}, serta tutup dengan ajakan **Follow @chainasiaconnect.co.id** untuk info riset & teknologi terbaru lainnya sesuai topik ini!
5. PIXABAY KEYWORD: Berikan 2-4 kata kunci Bahasa Inggris sederhana untuk mencari foto background yang paling relevan di Pixabay.

Kembalikan STRICT JSON:
{
  "pixabay_query": "2-4 english keywords",
  "angle_summary": "1 kalimat ringkas sudut pandang baru yang dipakai",
  "slides": [
    { "kind": "hook", "tag": "@chainasiaconnect.co.id / riset", "titleMain": "maks 5 kata", "titleAccent": "maks 5 kata yang bikin penasaran" },
    { "kind": "point", "tag": "01 / akar masalah", "heading": "5-7 kata", "serifLine": "1 kalimat singkat bernas", "body": "2 kalimat padat mudah dipahami. <b>Frasa kunci penting.</b>" },
    { "kind": "point", "tag": "02 / dampak nyata", "heading": "5-7 kata", "serifLine": "1 kalimat singkat bernas", "body": "2 kalimat padat mudah dipahami. <b>Frasa kunci penting.</b>" },
    { "kind": "point", "tag": "03 / cara kerja solusi", "heading": "5-7 kata", "serifLine": "1 kalimat singkat bernas", "body": "2 kalimat padat mudah dipahami. <b>Frasa kunci penting.</b>" },
    { "kind": "point", "tag": "04 / hasil nyata", "heading": "5-7 kata", "serifLine": "1 kalimat singkat bernas", "body": "2 kalimat padat mudah dipahami. <b>Frasa kunci penting.</b>" },
    { "kind": "close", "tag": "@chainasiaconnect.co.id / baca penuh", "titleMain": "ringkasan penutup", "titleAccent": "cek link di caption.", "foot": "journal.chainasiaconnect.co.id" }
  ],
  "caption": "Caption Bahasa Indonesia mendalam (150-220 kata) + ajakan baca + link lengkap di bagian bawah + 5 hashtag relevan"
}`;

  const plan = await callGeminiWithRotation({ apiKey: GEMINI_API_KEY, prompt, json: true, temperature: 0.8 });
  if (!plan || !Array.isArray(plan.slides) || plan.slides.length === 0 || !plan.caption) {
    throw new Error('Gemini gagal menghasilkan struktur carousel jurnal.');
  }

  const pixabayQuery = String(plan.pixabay_query || 'business strategy workspace').trim();
  const bgImageUrl = await fetchPixabayBackground(pixabayQuery);
  const jobUid = `jrn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  const { mediaUrls } = await renderInstagramSlides({
    engine: 'carousel-factory',
    jobUid,
    slides: plan.slides.slice(0, 6),
    themeStyle: 'emerald-ink',
    publicBaseUrl: PUBLIC_BASE_URL,
    bgImageUrl,
  });

  const hookUsed = `${plan.slides[0]?.titleMain || ''} ${plan.slides[0]?.titleAccent || ''}`.trim();
  const angleUsed = String(plan.angle_summary || '').trim();

  if (dryRun) {
    return { jobUid, slug: chosen.slug, title: chosen.title, pixabayQuery, bgImageUrl, hookUsed, angleUsed, mediaUrls, caption: plan.caption };
  }

  const ins = jDb.prepare(`
    INSERT INTO journal_ig_posts (
      job_uid, slug, title, journal_url, doi_url, angle_used, hook_used,
      pixabay_query, slides_json, media_urls_json, caption, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'READY')
  `);
  const res = ins.run(
    jobUid,
    chosen.slug,
    chosen.title.slice(0, 200),
    journalUrl,
    doiUrl,
    angleUsed.slice(0, 300),
    hookUsed.slice(0, 200),
    pixabayQuery.slice(0, 120),
    JSON.stringify(plan.slides.slice(0, 6)),
    JSON.stringify(mediaUrls),
    String(plan.caption).trim().slice(0, 2100)
  );
  const id = Number(res.lastInsertRowid);

  if (BUFFER_IG_TOKEN && CHANNELS.ig_chainasia?.enabled) {
    try {
      const pub = await publishToBuffer({
        token: BUFFER_IG_TOKEN,
        channelId: CHANNELS.ig_chainasia.channelId,
        service: 'instagram',
        posts: [String(plan.caption).trim().slice(0, 2100)],
        mediaUrls,
      });
      const bStatus = String(pub.status || '').toLowerCase();
      const nextStatus = bStatus === 'sent' || bStatus === 'published' ? 'PUBLISHED' : 'SCHEDULED';
      jDb.prepare("UPDATE journal_ig_posts SET status = ?, buffer_post_id = ?, updated_at = datetime('now') WHERE id = ?")
        .run(nextStatus, pub.id || '', id);
    } catch (err) {
      jDb.prepare("UPDATE journal_ig_posts SET status = 'PUBLISH_FAILED', error_message = ?, updated_at = datetime('now') WHERE id = ?")
        .run(String(err.message || err).slice(0, 300), id);
      throw err;
    }
  }

  return { id, jobUid, slug: chosen.slug, title: chosen.title, mediaUrls };
}

function countTodayJournalPostsMYT() {
  const { dateStr } = getMYTParts();
  return Number(
    jDb.prepare(`
      SELECT COUNT(*) AS cnt FROM journal_ig_posts
      WHERE status IN ('PUBLISHED', 'SCHEDULED', 'PUBLISH_FAILED')
        AND substr(datetime(created_at, '+8 hours'), 1, 10) = ?
    `).get(dateStr)?.cnt || 0
  );
}

function minutesSinceLastJournalPost() {
  const row = jDb.prepare(`
    SELECT CAST((julianday('now') - julianday(created_at)) * 1440 AS INTEGER) AS diff_min
    FROM journal_ig_posts
    WHERE status IN ('PUBLISHED', 'SCHEDULED', 'PUBLISH_FAILED')
    ORDER BY id DESC LIMIT 1
  `).get();
  return row ? Number(row.diff_min) : 9999;
}

async function syncScheduled() {
  if (!BUFFER_IG_TOKEN) return;
  const rows = jDb.prepare("SELECT id, buffer_post_id FROM journal_ig_posts WHERE status = 'SCHEDULED' AND buffer_post_id != '' ORDER BY id DESC LIMIT 10").all();
  for (const r of rows) {
    try {
      const st = await getBufferPostStatus({ token: BUFFER_IG_TOKEN, postId: r.buffer_post_id });
      const b = String(st?.status || '').toLowerCase();
      if (b === 'sent' || b === 'published') {
        jDb.prepare("UPDATE journal_ig_posts SET status = 'PUBLISHED', updated_at = datetime('now') WHERE id = ?").run(r.id);
      } else if (b === 'error' || b === 'failed') {
        jDb.prepare("UPDATE journal_ig_posts SET status = 'PUBLISH_FAILED', error_message = ?, updated_at = datetime('now') WHERE id = ?")
          .run(st?.error?.message || 'Error', r.id);
      }
    } catch {}
  }
}

async function runCycle() {
  if (isRunning) return;
  isRunning = true;
  try {
    await syncScheduled();
    if (!BUFFER_IG_TOKEN || !GEMINI_API_KEY) return;
    const todayCount = countTodayJournalPostsMYT();
    if (todayCount >= MAX_POSTS_PER_DAY) return;
    const { minutesOfDay } = getMYTParts();
    const targetSlot = DAILY_SLOTS_MINUTES[todayCount] ?? DAILY_SLOTS_MINUTES[0];
    if (minutesOfDay < targetSlot) return;
    if (todayCount > 0 && minutesSinceLastJournalPost() < MIN_GAP_MINUTES) return;

    const picked = pickNextJournalFromTop10();
    if (!picked) return;
    console.log(`[marketing-mij-journal-ig] Memproses jurnal: ${picked.chosen.title}`);
    const out = await generateJournalCarousel({ chosen: picked.chosen, prevAngles: picked.prevAngles });
    console.log(`[marketing-mij-journal-ig] Sukses publish #${out.id} (${out.mediaUrls.length} slides)`);
  } catch (err) {
    console.error('[marketing-mij-journal-ig] Error:', err.message);
  } finally {
    isRunning = false;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log('[marketing-mij-journal-ig] Mesin Promosi Jurnal IG (Top 10 Terbaru, 2x/hari @ 14:30 & 20:30 MYT) aktif...');
  runCycle().catch((e) => console.error('[marketing-mij-journal-ig] Init error:', e));
  setInterval(() => {
    runCycle().catch((e) => console.error('[marketing-mij-journal-ig] Loop error:', e));
  }, 5 * 60 * 1000);
}
