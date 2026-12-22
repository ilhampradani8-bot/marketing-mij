import { execFile } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { Readable } from 'node:stream';

import { db, initDB, MEDIA_DIR } from './db.js';
import { CHANNELS, getMYTParts } from './config.js';
import { validatePostContent, checkPublishEligibility, computeJitterTimestamp } from './guardrails.js';
import { publishToBuffer, getBufferPostStatus, isBufferBlocked, getBufferBlockedUntil } from './bufferClient.js';
import { generateMainProjectDraft, generateMainAuthorityDraft, generateInstagramProjectDraft, generateTwitterAuthorityDraft, generateTwitterProjectDraft, generateXSystemBriefDraft, generateFacebookPageDraft, generateGoogleBusinessDraft, generateSecondTopicDraft, generateDesignTopicDraft, planDailyThemes } from './generator.js';
import { renderAdminHTML } from './ui.js';
import { getRealtimeSEOContext } from './seoRealtime.js';
import { generateAutoVideo, listStyles } from './video/index.js';
import { initVideoDB, videoDb } from './video/videoDb.js';
import { initFbReelsDB, fbReelsDb } from './fb_reels/fbReelsDb.js';
import { initIgReelsDB, igReelsDb } from './ig_reels/igReelsDb.js';
import { initTtQuotesDB, ttQuotesDb } from './tiktok_quotes/ttQuotesDb.js';
import { generateChalkboardImage } from './long_video/cfImageClient.js';
import { xReplyDb, initXReplyDB, getCircuitBreaker, setCircuitBreaker } from './x_reply/xReplyDb.js';
import { generateOrganicVideoIdeas } from './video/ideaEngine.js';
import { initInstagramDB, igDb } from './instagram/igDb.js';
import {
  getZernioConnectedRoles,
  getTopFbMainInsights,
  getZernioAccountSignals,
  getAllZernioDashboardCards,
  getAllAccountConnectionInfo,
  saveAccountCustomInfo,
  getZernioGscSignals,
} from './instagram/igAnalytics.js';
import { generateInstagramIdeas } from './instagram/igIdeaEngine.js';
import { generateInstagramPost, publishInstagramJob } from './instagram/index.js';
import { generateNewsCarouselPost } from './instagram/igNewsCarousel.js';
import { generateFacebookCardImage } from './fbImageGenerator.js';
import { initChainAsiaDB, caDb } from './chainasia/caDb.js';
import { initCaReelsDB, caReelsDb } from './chainasia_reels/caReelsDb.js';
import {
  CLAUDE_INBOX_DIR,
  CLAUDE_OUTPUT_DIR,
  claudeVideoDb,
  getClaudeVideoConfig,
  initClaudeVideoDB,
  saveClaudeVideoConfig,
} from './claude_video/claudeVideoDb.js';
import { generateClaudeVideoIdeas } from './claude_video/claudeVideoIdeaEngine.js';
import {
  completeClaudeVideoJob,
  createClaudeVideoJob,
  downloadMp4ToOutput,
  ensureDefaultSeedJob,
  handleClaudeResponse,
  publishClaudeVideoJob,
  runOneClaudeVideoAutoCycle,
  syncCompletedClaudeVideos,
} from './claude_video/claudeVideoWorker.js';
import {
  CLAUDE_SESSION_DIR,
  hasClaudeBrowserSession,
  sendJobToClaudeWeb,
} from './claude_video/claudeWebSender.js';
import { importClaudeSessionKey } from './claude_video/importClaudeCookie.js';
import {
  generateChainAsiaPost,
  generateChainAsiaResearchNews,
  publishChainAsiaJob,
} from './chainasia/caEngine.js';

function loadEnvFile(envPath = '/root/marketing-mij/.env') {
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!(key in process.env)) process.env[key] = val;
  }
}

loadEnvFile();
initDB();
initVideoDB();
initFbReelsDB();
initIgReelsDB();
initTtQuotesDB();
initInstagramDB();
initChainAsiaDB();
initCaReelsDB();
initClaudeVideoDB();
ensureDefaultSeedJob();
setInterval(() => {
  syncCompletedClaudeVideos().catch(() => {});
}, 30000);

const PORT = Number(process.env.PORT || 3060);
const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || 'https://marketing-mij.chainasiaconnect.co.id').replace(/\/$/, '');
const BUFFER_API_TOKEN = process.env.BUFFER_API_TOKEN || '';
const BUFFER_MAIN_SOCIAL_TOKEN = process.env.BUFFER_MAIN_SOCIAL_TOKEN || '';
const BUFFER_GBP_TOKEN = process.env.BUFFER_GBP_TOKEN || '';
const BUFFER_IG_TOKEN = process.env.BUFFER_IG_TOKEN || '';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const EDGE_SYNC_SECRET = process.env.EDGE_SYNC_SECRET || '';

function getBufferTokenForRole(role) {
  const cfg = CHANNELS[role];
  if (cfg?.tokenEnv === 'BUFFER_MAIN_SOCIAL_TOKEN') return BUFFER_MAIN_SOCIAL_TOKEN;
  if (cfg?.tokenEnv === 'BUFFER_GBP_TOKEN') return BUFFER_GBP_TOKEN;
  if (cfg?.tokenEnv === 'BUFFER_IG_TOKEN') return BUFFER_IG_TOKEN;
  return BUFFER_API_TOKEN;
}

function sendJson(res, data, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function signToken(secret) {
  return crypto.createHmac('sha256', secret).update('mij-admin-session-v1').digest('hex');
}

function isAuthorized(req, urlObj = null) {
  if (!ADMIN_PASSWORD) return true;
  const auth = req.headers.authorization || '';
  let token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token && urlObj) {
    token = urlObj.searchParams.get('token') || '';
  }
  if (!token) return false;
  return token === signToken(ADMIN_PASSWORD);
}

const sseClients = new Set();
let lastFingerprints = null;

function getDbFingerprints() {
  const proj = db
    .prepare("SELECT COUNT(*) c, COALESCE(MAX(id),0) m, COALESCE(SUM(is_pushed),0) p, COALESCE(MAX(pushed_at),'') pa FROM projects")
    .get();
  const cont = db
    .prepare("SELECT COUNT(*) c, COALESCE(MAX(id),0) m, COALESCE(MAX(updated_at),'') u FROM media_contents")
    .get();
  const que = db
    .prepare(
      "SELECT COUNT(*) c, COALESCE(MAX(id),0) m, COALESCE(MAX(updated_at),'') u, COALESCE(SUM(CASE WHEN status='PUBLISHED' THEN 1 ELSE 0 END),0) pub, COALESCE(SUM(CASE WHEN status='FAILED' THEN 1 ELSE 0 END),0) fld FROM queue"
    )
    .get();
  const logs = db.prepare('SELECT COUNT(*) c, COALESCE(MAX(id),0) m FROM audit_logs').get();
  const vj = videoDb
    .prepare(
      "SELECT COUNT(*) c, COALESCE(MAX(id),0) m, COALESCE(MAX(updated_at),'') u, COALESCE(GROUP_CONCAT(status),'') st FROM video_jobs"
    )
    .get();
  const vi = videoDb
    .prepare("SELECT COUNT(*) c, COALESCE(MAX(id),0) m, COALESCE(GROUP_CONCAT(status),'') st FROM video_ideas")
    .get();

  const fbRj = fbReelsDb.prepare("SELECT COUNT(*) c, COALESCE(MAX(updated_at),'') u FROM fb_reels_jobs").get();
  const igRj = igReelsDb.prepare("SELECT COUNT(*) c, COALESCE(MAX(updated_at),'') u FROM ig_reels_jobs").get();
  const igJ = igDb.prepare("SELECT COUNT(*) c, COALESCE(MAX(updated_at),'') u FROM ig_jobs").get();
  const caJ = caDb.prepare("SELECT COUNT(*) c, COALESCE(MAX(updated_at),'') u FROM ca_jobs").get();
  const caRj = caReelsDb.prepare("SELECT COUNT(*) c, COALESCE(MAX(updated_at),'') u FROM ca_reels_jobs").get();
  const ttQj = ttQuotesDb.prepare("SELECT COUNT(*) c, COALESCE(MAX(updated_at),'') u FROM tt_quotes_jobs").get();
  let seoMtime = 0;
  try { seoMtime = fs.statSync('/root/marketing-mij/data/seo_schedule_state.json').mtimeMs; } catch {}
  let bufGateKey = '';
  try {
    const rawGate = JSON.parse(fs.readFileSync('/root/marketing-mij/data/buffer_ratelimit.json', 'utf8'));
    const nowMs = Date.now();
    bufGateKey = Object.entries(rawGate)
      .map(([k, v]) => `${k}:${Number(v?.until || 0) > nowMs ? '1' : '0'}`)
      .sort()
      .join(',');
  } catch {}

  let cfGateKey = '';
  try {
    const rawCf = JSON.parse(fs.readFileSync('/root/marketing-mij/data/cf_ratelimit.json', 'utf8'));
    const nowMs = Date.now();
    cfGateKey = Object.entries(rawCf)
      .map(([k, v]) => `${k}:${Number(v?.until || 0) > nowMs ? '1' : '0'}`)
      .sort()
      .join(',');
  } catch {}

  return {
    projects: `${proj.c}:${proj.m}:${proj.p}:${proj.pa}`,
    contents: `${cont.c}:${cont.m}:${cont.u}`,
    jadwal: `${que.c}:${que.m}:${que.u}:${que.pub}:${que.fld}`,
    logs: `${logs.c}:${logs.m}`,
    youtube: `${vj.c}:${vj.m}:${vj.u}:${vj.st}|${vi.c}:${vi.m}:${vi.st}`,
    extra: `${fbRj.c}:${fbRj.u}|${igRj.c}:${igRj.u}|${igJ.c}:${igJ.u}|${caJ.c}:${caJ.u}|${caRj.c}:${caRj.u}|${ttQj.c}:${ttQj.u}|${seoMtime}|${bufGateKey}|${cfGateKey}`,
  };
}

function broadcastDataChangesIfAny() {
  if (sseClients.size === 0) return;
  try {
    const next = getDbFingerprints();
    if (!lastFingerprints) {
      lastFingerprints = next;
      return;
    }
    const changed = [];
    if (next.projects !== lastFingerprints.projects) changed.push('projects');
    if (next.contents !== lastFingerprints.contents) changed.push('contents');
    if (next.jadwal !== lastFingerprints.jadwal) {
      changed.push('jadwal');
      changed.push('analitik');
    }
    if (next.logs !== lastFingerprints.logs) changed.push('logs');
    if (next.youtube !== lastFingerprints.youtube) {
      changed.push('youtube');
      changed.push('tiktok');
      changed.push('analitik');
    }
    if (next.extra !== lastFingerprints.extra) {
      changed.push('analitik', 'fb_reels', 'instagram', 'chainasia', 'chainasia_reels');
    }
    lastFingerprints = next;

    if (changed.length > 0) {
      scheduleEdgeSync();
      const payload = `event: change\ndata: ${JSON.stringify({ changed, mytNow: getMYTParts().isoMYT })}\n\n`;
      for (const client of sseClients) {
        try {
          client.write(payload);
        } catch {
          sseClients.delete(client);
        }
      }
    }
  } catch {}
}

let edgeSyncTimer = null;
function scheduleEdgeSync() {
  if (!EDGE_SYNC_SECRET) return;
  if (edgeSyncTimer) clearTimeout(edgeSyncTimer);
  edgeSyncTimer = setTimeout(() => {
    pushSnapshotToEdgeWorker().catch(() => {});
  }, 2000);
}

async function pushSnapshotToEdgeWorker() {
  if (!EDGE_SYNC_SECRET || !PUBLIC_BASE_URL) return;
  const myt = getMYTParts();
  const projects = db.prepare('SELECT * FROM projects ORDER BY id DESC').all();
  const contents = db.prepare('SELECT * FROM media_contents ORDER BY id DESC').all();
  const calItems = db
    .prepare('SELECT id, account_role, status, scheduled_for, published_at, buffer_post_id, topic_tag, posts_json, created_at FROM queue ORDER BY id DESC LIMIT 120')
    .all();
  const videoIdeas = videoDb
    .prepare("SELECT *, datetime(created_at, '+8 hours') AS created_myt FROM video_ideas ORDER BY id DESC LIMIT 50")
    .all();
  const videoJobs = videoDb
    .prepare("SELECT *, datetime(created_at, '+8 hours') AS created_myt, datetime(updated_at, '+8 hours') AS updated_myt FROM video_jobs ORDER BY id DESC LIMIT 50")
    .all();
  const igIdeas = igDb
    .prepare("SELECT *, datetime(created_at, '+8 hours') AS created_myt FROM ig_ideas ORDER BY id DESC LIMIT 50")
    .all();
  const igJobs = igDb
    .prepare("SELECT *, datetime(created_at, '+8 hours') AS created_myt, datetime(updated_at, '+8 hours') AS updated_myt FROM ig_jobs ORDER BY id DESC LIMIT 50")
    .all();
  const rawLogs = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 60').all();
  const logs = rawLogs.map((r) => ({
    ...r,
    time_myt: getMYTParts(new Date(r.created_at.endsWith('Z') ? r.created_at : r.created_at + 'Z')).isoMYT,
  }));

  const payload = JSON.stringify({
    ui_html: renderAdminHTML(),
    snapshot: {
      syncedAt: myt.isoMYT,
      status: {
        ok: true,
        mytNow: myt.isoMYT,
        offlineMode: true,
        channels: CHANNELS,
      },
      projects,
      contents,
      calendar: { items: calItems, offlineMode: true },
      analytics: { accounts: {}, byDay: [], offlineMode: true, syncedAt: myt.isoMYT },
      video_ideas: videoIdeas,
      video_jobs: videoJobs,
      ig_ideas: igIdeas,
      ig_jobs: igJobs,
      logs,
    },
  });

  await new Promise((resolve) => {
    const p = execFile(
      'curl',
      [
        '-4', '-sS', '--max-time', '12',
        '-X', 'POST',
        '-H', 'Content-Type: application/json',
        '-H', `X-Edge-Sync-Secret: ${EDGE_SYNC_SECRET}`,
        '--data-binary', '@-',
        `${PUBLIC_BASE_URL}/edge/sync`,
      ],
      { maxBuffer: 2 * 1024 * 1024 },
      () => resolve()
    );
    p.stdin?.write(payload);
    p.stdin?.end();
  });
}

function addAuditLog(level, action, accountRole = '', detail = '') {
  db.prepare('INSERT INTO audit_logs (level, action, account_role, detail) VALUES (?, ?, ?, ?)').run(
    level,
    action,
    accountRole,
    String(detail).slice(0, 500)
  );
}

function computeAutoSlotISO(dateStr, slotIndex, now = new Date(), role = 'second') {
  // Sebar jam acak terpisah antar akun
  let windows = [
    [8 * 60 + 35, 10 * 60 + 45],   // @notabisnis_mij pagi
    [16 * 60, 18 * 60 + 15],       // @notabisnis_mij sore
  ];
  if (role === 'design') {
    windows = [
      [12 * 60, 14 * 60 + 30],       // @chainasiaconnect.co.id siang
      [19 * 60 + 30, 21 * 60 + 15],  // @chainasiaconnect.co.id malam
    ];
  } else if (role === 'fb_main') {
    windows = [
      [10 * 60 + 15, 12 * 60 + 30], // FB Page slot 1 (Sen/Rab/Jum)
      [17 * 60 + 30, 20 * 60 + 15], // FB Page slot 2 (Sen/Rab/Jum)
    ];
  } else if (role === 'x_main') {
    windows = [[15 * 60, 17 * 60 + 30]]; // X Utama sore (Sel/Jum)
  } else if (role === 'x_system') {
    windows = [[10 * 60 + 45, 12 * 60 + 15]]; // X System pagi/siang (Sen/Kam)
  } else if (role === 'gbp_main') {
    windows = [[11 * 60, 13 * 60]]; // Google Business Profile siang (Sel/Kam)
  } else if (role === 'main') {
    windows = [[14 * 60 + 45, 15 * 60 + 45]]; // Threads Utama
  }
  const [minM, maxM] = windows[slotIndex % windows.length];
  const randM = minM + Math.floor(Math.random() * (maxM - minM + 1));
  const hh = String(Math.floor(randM / 60)).padStart(2, '0');
  const mm = String(randM % 60).padStart(2, '0');
  const targetTs = Date.parse(`${dateStr}T${hh}:${mm}:00+08:00`);
  if (targetTs > now.getTime()) return new Date(targetTs).toISOString();
  return computeJitterTimestamp(now);
}

async function generateSocialVisualUrl({ title = '', theme = '', role = 'social' }) {
  try {
    const filename = `social_${role}_${Date.now()}.png`;
    const outPath = path.join(MEDIA_DIR, filename);
    const prompt = `Clean editorial comparison diagram or modern dark-chalkboard visual metaphor for: ${title}. ${theme}. Minimalist high-contrast B2B tech & business system concept, no cluttered text.`;
    await generateChalkboardImage({ prompt, outPath, steps: 6 });
    if (fs.existsSync(outPath) && fs.statSync(outPath).size > 5000) {
      return `${PUBLIC_BASE_URL}/media/${filename}`;
    }
  } catch (e) {
    console.warn(`[${role}] AI visual gen skipped:`, e?.message || e);
  }
  return '';
}

async function generateForSupportingAccount({ role, focusArea, pillar, now, myt }) {
  const recentPlans = db
    .prepare('SELECT planned_title FROM daily_plans WHERE account_role = ? ORDER BY id DESC LIMIT 20')
    .all(role)
    .map((r) => r.planned_title);
  const recentQueuePosts = db
    .prepare('SELECT posts_json FROM queue WHERE account_role = ? ORDER BY id DESC LIMIT 10')
    .all(role)
    .map((r) => {
      try {
        return JSON.parse(r.posts_json)[0]?.slice(0, 80) || '';
      } catch {
        return '';
      }
    })
    .filter(Boolean);
  const recentTitles = [...new Set([...recentPlans, ...recentQueuePosts])];

  const fallbackTopics = db
    .prepare('SELECT * FROM topics WHERE is_active = 1 AND pillar != ? ORDER BY used_count ASC, id ASC LIMIT 2')
    .all(role === 'design' ? 'business_system' : 'design');

  const seoContext = await getRealtimeSEOContext(pillar).catch(() => ({ keywords: [], trendsMY: [] }));
  const dailyPlans = await planDailyThemes(
    { recentTitles, seoContext, count: 2, fallbackTopics, focusArea },
    GEMINI_API_KEY
  );

  let created = 0;
  let slotIdx = 0;
  for (const plan of dailyPlans) {
    const planIns = db
      .prepare('INSERT INTO daily_plans (plan_date, account_role, planned_title, planned_theme, seo_keywords, mod_cta, status) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(myt.dateStr, role, plan.title, plan.theme, plan.seoKeywords || '', plan.modCta, 'PLANNED');
    const planId = Number(planIns.lastInsertRowid);

    const topicInput = { title: plan.title, angle: plan.theme, pillar };
    const { posts, topicTag } = role === 'design'
      ? await generateDesignTopicDraft(topicInput, GEMINI_API_KEY, plan.modCta)
      : await generateSecondTopicDraft(topicInput, GEMINI_API_KEY, plan.modCta);

    const mediaUrl = CHANNELS[role]?.allowMedia
      ? await generateSocialVisualUrl({ title: plan.title, theme: plan.theme, role })
      : '';
    const check = validatePostContent({
      accountRole: role,
      channelId: CHANNELS[role].channelId,
      posts,
      mediaUrl,
    });
    if (check.ok) {
      const scheduledFor = computeAutoSlotISO(myt.dateStr, slotIdx++, now, role);
      const qIns = db.prepare(
        'INSERT INTO queue (account_role, channel_id, source_type, source_id, posts_json, topic_tag, media_url, status, scheduled_for) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(role, CHANNELS[role].channelId, 'topic', plan.topicId || planId, JSON.stringify(posts), topicTag || '', mediaUrl, 'APPROVED', scheduledFor);
      db.prepare("UPDATE daily_plans SET status = 'QUEUED', queue_id = ? WHERE id = ?").run(Number(qIns.lastInsertRowid), planId);
      if (plan.topicId) {
        db.prepare("UPDATE topics SET used_count = used_count + 1, last_used_at = datetime('now') WHERE id = ?").run(plan.topicId);
      }
      created++;
    }
  }
  return created;
}

async function runDailyGenerate() {
  const now = new Date();
  const myt = getMYTParts(now);
  let created = 0;

  // 1. Akun Second #1 (@notabisnis_mij — Fokus Bisnis & Operasi)
  created += await generateForSupportingAccount({
    role: 'second',
    focusArea: 'business',
    pillar: 'business_system',
    now,
    myt,
  });

  // 2. Akun Second #2 (@chainasiaconnect.co.id — Fokus Website Design & UI/UX)
  created += await generateForSupportingAccount({
    role: 'design',
    focusArea: 'design',
    pillar: 'design',
    now,
    myt,
  });

  const seoArticleRefs = db
    .prepare("SELECT title, description, links_json FROM media_contents WHERE category = 'seo_article' ORDER BY id DESC LIMIT 4")
    .all()
    .map((r) => {
      let url = '';
      try { url = JSON.parse(r.links_json || '[]')[0]?.url || ''; } catch {}
      return { title: r.title, summary: String(r.description || '').slice(0, 140), url };
    });

  // 3. Akun Utama (@mijdigital.my): Senin/Rabu/Jumat
  // Prioritas 1: Project yang BELUM di-push (anti-dobel via is_pushed = 0)
  // Prioritas 2: Bank Content (tabel media_contents + Foto)
  // Prioritas 3: Jika tidak ada project/content, otomatis buat konten otoritas brand
  if (CHANNELS.main.allowedDaysMYT.includes(myt.dayOfWeek)) {
    const proj = db
      .prepare(`
        SELECT p.* FROM projects p
        WHERE p.status = 'active' AND p.is_pushed = 0
          AND NOT EXISTS (
            SELECT 1 FROM queue q
            WHERE q.account_role = 'main' AND q.source_type = 'project' AND q.source_id = p.id
              AND q.status IN ('DRAFT', 'APPROVED', 'SCHEDULED')
          )
        ORDER BY p.id ASC LIMIT 1
      `)
      .get();
    if (proj) {
      const { posts, topicTag } = await generateMainProjectDraft(proj, GEMINI_API_KEY);
      const check = validatePostContent({
        accountRole: 'main',
        channelId: CHANNELS.main.channelId,
        posts,
        mediaUrl: proj.image_url || '',
      });
      if (check.ok) {
        const scheduledFor = computeJitterTimestamp(now);
        db.prepare(
          'INSERT INTO queue (account_role, channel_id, source_type, source_id, posts_json, topic_tag, media_url, status, scheduled_for) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        ).run('main', CHANNELS.main.channelId, 'project', proj.id, JSON.stringify(posts), topicTag || '', proj.image_url || '', 'APPROVED', scheduledFor);
        db.prepare('UPDATE projects SET used_count = used_count + 1 WHERE id = ?').run(proj.id);
        created++;
      }
    } else {
      const hasPendingMain = db
        .prepare("SELECT id FROM queue WHERE account_role = 'main' AND status IN ('DRAFT', 'APPROVED', 'SCHEDULED') LIMIT 1")
        .get();
      if (!hasPendingMain) {
        const mainContent = db
          .prepare(`
            SELECT m.* FROM media_contents m
            WHERE NOT EXISTS (
              SELECT 1 FROM queue q
              WHERE q.account_role = 'main' AND q.source_type = 'content' AND q.source_id = m.id
                AND q.status IN ('DRAFT', 'APPROVED', 'SCHEDULED')
            )
            ORDER BY m.used_count ASC, m.id ASC LIMIT 1
          `)
          .get();

        if (mainContent) {
          const parsedLinks = (() => { try { return JSON.parse(mainContent.links_json || '[]'); } catch { return []; } })();
          const parsedMedia = (() => { try { return JSON.parse(mainContent.media_urls_json || '[]'); } catch { return []; } })();
          const extraLinksText = parsedLinks.length > 0 ? ' | ' + parsedLinks.map((l) => `${l.label || 'Link'}: ${l.url}`).join(' | ') : '';
          const primaryMedia = mainContent.image_url || parsedMedia[0]?.url || '';
          const { posts, topicTag } = await generateMainProjectDraft(
            {
              title: mainContent.title,
              description: `${mainContent.description}${extraLinksText}`,
              summary: `${mainContent.description}${extraLinksText}`,
              category: mainContent.category,
              links: parsedLinks,
              media_urls: parsedMedia,
              url: parsedLinks[0]?.url || 'https://mijdigital.my',
            },
            GEMINI_API_KEY
          );
          const check = validatePostContent({
            accountRole: 'main',
            channelId: CHANNELS.main.channelId,
            posts,
            mediaUrl: primaryMedia,
          });
          if (check.ok) {
            const scheduledFor = computeAutoSlotISO(myt.dateStr, 0, now, 'main');
            db.prepare(
              'INSERT INTO queue (account_role, channel_id, source_type, source_id, posts_json, topic_tag, media_url, status, scheduled_for) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
            ).run('main', CHANNELS.main.channelId, 'content', mainContent.id, JSON.stringify(posts), topicTag || '', primaryMedia, 'APPROVED', scheduledFor);
            db.prepare("UPDATE media_contents SET used_count = used_count + 1, last_used_at = datetime('now') WHERE id = ?").run(mainContent.id);
            created++;
          }
        } else {
          const recentMain = db
            .prepare("SELECT planned_title FROM daily_plans WHERE account_role = 'main' ORDER BY id DESC LIMIT 20")
            .all()
            .map((r) => r.planned_title);
          const seoMain = await getRealtimeSEOContext('corporate').catch(() => ({ keywords: [], trendsMY: [] }));
          const fallbackMain = [{
            id: null,
            title: 'Why Custom Code Websites Outperform Slow Templates for Malaysian Brands',
            angle: 'Explain speed, security, and B2B conversion advantages of custom-engineered web systems.',
          }];
          const mainPlans = await planDailyThemes(
            { recentTitles: recentMain, seoContext: seoMain, count: 1, fallbackTopics: fallbackMain, focusArea: 'design' },
            GEMINI_API_KEY
          );
          if (mainPlans[0]) {
            const threadsSig = await getZernioAccountSignals({
              apiKey: process.env.ZERNIO_SOCIAL_API_KEY || '',
              accountId: process.env.ZERNIO_THREADS_MAIN_ACCOUNT_ID || '',
              label: 'threads_main',
              limit: 3,
            }).catch((e) => {
              console.warn('[threads_main] Zernio fetch error:', e?.message || e);
              return { topPosts: [] };
            });
            const pIns = db
              .prepare('INSERT INTO daily_plans (plan_date, account_role, planned_title, planned_theme, seo_keywords, mod_cta, status) VALUES (?, ?, ?, ?, ?, ?, ?)')
              .run(myt.dateStr, 'main', mainPlans[0].title, mainPlans[0].theme, mainPlans[0].seoKeywords || '', 'RUJUKAN', 'PLANNED');
            const { posts, topicTag } = await generateMainAuthorityDraft({ ...mainPlans[0], winningRefs: threadsSig.topPosts, seoArticleRefs }, GEMINI_API_KEY);
            const mainMediaUrl = await generateSocialVisualUrl({ title: mainPlans[0].title, theme: mainPlans[0].theme, role: 'main' });
            const check = validatePostContent({
              accountRole: 'main',
              channelId: CHANNELS.main.channelId,
              posts,
              mediaUrl: mainMediaUrl,
            });
            if (check.ok) {
              const scheduledFor = computeAutoSlotISO(myt.dateStr, 0, now, 'main');
              const qIns = db.prepare(
                'INSERT INTO queue (account_role, channel_id, source_type, source_id, posts_json, topic_tag, media_url, status, scheduled_for) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
              ).run('main', CHANNELS.main.channelId, 'manual', Number(pIns.lastInsertRowid), JSON.stringify(posts), topicTag || '', mainMediaUrl, 'APPROVED', scheduledFor);
              db.prepare("UPDATE daily_plans SET status = 'QUEUED', queue_id = ? WHERE id = ?").run(Number(qIns.lastInsertRowid), Number(pIns.lastInsertRowid));
              created++;
            }
          }
        }
      }
    }
  }

  // 4. Facebook Page Utama (MIJ Digital): Senin/Rabu/Jumat, 2x/hari otomatis (Project+Foto atau Corporate Authority)
  if (CHANNELS.fb_main.enabled && CHANNELS.fb_main.allowedDaysMYT.includes(myt.dayOfWeek)) {
    const todayStartUTC = new Date(Date.parse(`${myt.dateStr}T00:00:00+08:00`)).toISOString();
    const existingFBCount = db
      .prepare("SELECT COUNT(*) AS c FROM queue WHERE account_role = 'fb_main' AND created_at >= ? AND status IN ('DRAFT', 'APPROVED', 'SCHEDULED', 'PUBLISHED')")
      .get(todayStartUTC).c;

    for (let fbSlot = existingFBCount; fbSlot < 2; fbSlot++) {
      const fbProj = db
        .prepare(`
          SELECT p.* FROM projects p
          WHERE p.status = 'active'
            AND NOT EXISTS (
              SELECT 1 FROM queue q
              WHERE q.account_role = 'fb_main' AND q.source_type = 'project' AND q.source_id = p.id
                AND q.status IN ('DRAFT', 'APPROVED', 'SCHEDULED', 'PUBLISHED')
            )
          ORDER BY p.id ASC LIMIT 1
        `)
        .get();
      if (fbProj) {
        let projLinks = [];
        let projMedia = [];
        try { projLinks = JSON.parse(fbProj.links_json || '[]'); } catch {}
        try { projMedia = JSON.parse(fbProj.media_urls_json || '[]'); } catch {}
        const primaryMedia = fbProj.image_url || projMedia[0]?.url || '';
        const { posts } = await generateFacebookPageDraft({ ...fbProj, links: projLinks, media_urls: projMedia }, GEMINI_API_KEY);
        const check = validatePostContent({
          accountRole: 'fb_main',
          channelId: CHANNELS.fb_main.channelId,
          posts,
          mediaUrl: primaryMedia,
        });
        if (check.ok) {
          const scheduledFor = computeAutoSlotISO(myt.dateStr, fbSlot, now, 'fb_main');
          db.prepare(
            'INSERT INTO queue (account_role, channel_id, source_type, source_id, posts_json, topic_tag, media_url, status, scheduled_for) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
          ).run('fb_main', CHANNELS.fb_main.channelId, 'project', fbProj.id, JSON.stringify(posts), '', primaryMedia, 'APPROVED', scheduledFor);
          created++;
        }
      } else {
        const fbContent = db
          .prepare(`
            SELECT m.* FROM media_contents m
            WHERE COALESCE(m.image_url, '') != ''
              AND NOT EXISTS (
                SELECT 1 FROM queue q
                WHERE q.account_role = 'fb_main' AND q.source_type = 'content' AND q.source_id = m.id
                  AND q.status IN ('DRAFT', 'APPROVED', 'SCHEDULED')
              )
            ORDER BY m.used_count ASC, m.id ASC LIMIT 1
          `)
          .get();

        if (fbContent) {
          const parsedLinks = (() => { try { return JSON.parse(fbContent.links_json || '[]'); } catch { return []; } })();
          const parsedMedia = (() => { try { return JSON.parse(fbContent.media_urls_json || '[]'); } catch { return []; } })();
          const primaryMedia = fbContent.image_url || parsedMedia[0]?.url || '';
          const { posts } = await generateFacebookPageDraft(
            {
              title: fbContent.title,
              theme: fbContent.description,
              summary: fbContent.description,
              category: fbContent.category,
              image_url: primaryMedia,
              media_urls: parsedMedia,
              links: parsedLinks,
              url: parsedLinks[0]?.url || 'https://mijdigital.my',
            },
            GEMINI_API_KEY
          );
          const check = validatePostContent({
            accountRole: 'fb_main',
            channelId: CHANNELS.fb_main.channelId,
            posts,
            mediaUrl: primaryMedia,
          });
          if (check.ok) {
            const scheduledFor = computeAutoSlotISO(myt.dateStr, fbSlot, now, 'fb_main');
            db.prepare(
              'INSERT INTO queue (account_role, channel_id, source_type, source_id, posts_json, topic_tag, media_url, status, scheduled_for) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
            ).run('fb_main', CHANNELS.fb_main.channelId, 'content', fbContent.id, JSON.stringify(posts), '', primaryMedia, 'APPROVED', scheduledFor);
            db.prepare("UPDATE media_contents SET used_count = used_count + 1, last_used_at = datetime('now') WHERE id = ?").run(fbContent.id);
            created++;
            continue;
          }
        }

        const recentFB = db
          .prepare("SELECT planned_title FROM daily_plans WHERE account_role IN ('fb_main', 'main', 'x_main') ORDER BY id DESC LIMIT 20")
          .all()
          .map((r) => r.planned_title);
        const seoFB = await getRealtimeSEOContext('corporate').catch(() => ({ keywords: [], trendsMY: [] }));
        const fbPlans = await planDailyThemes(
          {
            recentTitles: recentFB,
            seoContext: seoFB,
            count: 1,
            fallbackTopics: [{ id: null, title: 'Kenapa Laman Web Korporat Custom Lebih Menguntungkan Daripada Template', angle: 'Kepantasan, keselamatan data, dan keyakinan pelanggan B2B di Malaysia.' }],
            focusArea: 'business',
          },
          GEMINI_API_KEY
        );
        if (fbPlans[0]) {
          const winningFbRefs = await getTopFbMainInsights(db, 3).catch(() => []);
          const pIns = db
            .prepare('INSERT INTO daily_plans (plan_date, account_role, planned_title, planned_theme, seo_keywords, mod_cta, status) VALUES (?, ?, ?, ?, ?, ?, ?)')
            .run(myt.dateStr, 'fb_main', fbPlans[0].title, fbPlans[0].theme, fbPlans[0].seoKeywords || '', 'RUJUKAN', 'PLANNED');
          const { posts } = await generateFacebookPageDraft({ ...fbPlans[0], winningFbRefs, seoArticleRefs }, GEMINI_API_KEY);
          let fbMediaUrl = '';
          try {
            const imgRes = await generateFacebookCardImage({
              title: fbPlans[0].title,
              theme: fbPlans[0].theme,
              publicBaseUrl: PUBLIC_BASE_URL,
            });
            fbMediaUrl = imgRes.mediaUrl;
          } catch (fbImgErr) {
            console.warn('[fb_main] Gagal generate foto FB:', fbImgErr.message);
          }
          const check = validatePostContent({
            accountRole: 'fb_main',
            channelId: CHANNELS.fb_main.channelId,
            posts,
            mediaUrl: fbMediaUrl,
          });
          if (check.ok) {
            const scheduledFor = computeAutoSlotISO(myt.dateStr, fbSlot, now, 'fb_main');
            const qIns = db.prepare(
              'INSERT INTO queue (account_role, channel_id, source_type, source_id, posts_json, topic_tag, media_url, status, scheduled_for) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
            ).run('fb_main', CHANNELS.fb_main.channelId, 'manual', Number(pIns.lastInsertRowid), JSON.stringify(posts), '', fbMediaUrl, 'APPROVED', scheduledFor);
            db.prepare("UPDATE daily_plans SET status = 'QUEUED', queue_id = ? WHERE id = ?").run(Number(qIns.lastInsertRowid), Number(pIns.lastInsertRowid));
            created++;
          }
        }
      }
    }
  }

  // 5. X / Twitter (@ilhampradani_): Setiap hari, jumlah (1-3/hari) & jam tayang adaptif Zernio + AI
  if (CHANNELS.x_main.enabled && CHANNELS.x_main.allowedDaysMYT.includes(myt.dayOfWeek)) {
    const todayStartUTC = new Date(Date.parse(`${myt.dateStr}T00:00:00+08:00`)).toISOString();
    const xMainTodayCount = db
      .prepare("SELECT COUNT(*) AS c FROM queue WHERE account_role = 'x_main' AND created_at >= ? AND status IN ('DRAFT', 'APPROVED', 'SCHEDULED', 'PUBLISHED')")
      .get(todayStartUTC).c;

    const xMainSig = await getZernioAccountSignals({
      apiKey: process.env.ZERNIO_X_MAIN_API_KEY || '',
      accountId: process.env.ZERNIO_X_MAIN_ACCOUNT_ID || '',
      label: 'x_main',
      limit: 3,
      minPublishedAt: '2026-12-19T14:35:00.000Z',
    }).catch((e) => {
      console.warn('[x_main] Zernio fetch error:', e?.message || e);
      return { topPosts: [], bestHoursMYT: [] };
    });

    const topScore = xMainSig.bestHoursMYT?.[0]?.avgScore || 0;
    const xMainTargetToday = topScore >= 100 ? 3 : (topScore >= 25 ? 2 : (Math.random() < 0.5 ? 2 : 1));
    const pickXMainScheduleISO = (slotIdx) => {
      const bestHours = (xMainSig.bestHoursMYT || []).map((h) => Number(h.hour)).filter((h) => h >= 8 && h <= 21);
      if (bestHours.length > 0 && Math.random() < 0.75) {
        const chosenHour = bestHours[slotIdx % bestHours.length];
        const min = Math.floor(Math.random() * 45) + 5;
        const cand = new Date(Date.parse(`${myt.dateStr}T${String(chosenHour).padStart(2, '0')}:${String(min).padStart(2, '0')}:00+08:00`));
        if (cand.getTime() > now.getTime() + 2 * 60 * 1000) return cand.toISOString();
      }
      return computeAutoSlotISO(myt.dateStr, slotIdx, now, 'x_main');
    };

    for (let xSlot = xMainTodayCount; xSlot < xMainTargetToday; xSlot++) {
      const xProj = db
        .prepare(`
          SELECT p.* FROM projects p
          WHERE p.status = 'active'
            AND NOT EXISTS (
              SELECT 1 FROM queue q
              WHERE q.account_role = 'x_main' AND q.source_type = 'project' AND q.source_id = p.id
                AND q.status IN ('DRAFT', 'APPROVED', 'SCHEDULED', 'PUBLISHED')
            )
          ORDER BY p.id ASC LIMIT 1
        `)
        .get();
      if (xProj) {
        const { posts } = await generateTwitterProjectDraft(xProj, GEMINI_API_KEY);
        const check = validatePostContent({
          accountRole: 'x_main',
          channelId: CHANNELS.x_main.channelId,
          posts,
          mediaUrl: xProj.image_url || '',
        });
        if (check.ok) {
          const scheduledFor = pickXMainScheduleISO(xSlot);
          db.prepare(
            'INSERT INTO queue (account_role, channel_id, source_type, source_id, posts_json, topic_tag, media_url, status, scheduled_for) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
          ).run('x_main', CHANNELS.x_main.channelId, 'project', xProj.id, JSON.stringify(posts), '', xProj.image_url || '', 'APPROVED', scheduledFor);
          created++;
          continue;
        }
      }
      const recentX = db
        .prepare("SELECT planned_title FROM daily_plans WHERE account_role IN ('x_main', 'main', 'fb_main') ORDER BY id DESC LIMIT 20")
        .all()
        .map((r) => r.planned_title);
      const seoX = await getRealtimeSEOContext('corporate').catch(() => ({ keywords: [], trendsMY: [] }));
      const xPlans = await planDailyThemes(
        {
          recentTitles: recentX,
          seoContext: seoX,
          count: 1,
          fallbackTopics: [{ id: null, title: 'Custom Web Engineering vs Bloated Templates', angle: 'Speed and security matter for growing businesses.' }],
          focusArea: 'design',
        },
        GEMINI_API_KEY
      );
      if (xPlans[0]) {
        const pIns = db
          .prepare('INSERT INTO daily_plans (plan_date, account_role, planned_title, planned_theme, seo_keywords, mod_cta, status) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .run(myt.dateStr, 'x_main', xPlans[0].title, xPlans[0].theme, xPlans[0].seoKeywords || '', 'NONE', 'PLANNED');
        const { posts } = await generateTwitterAuthorityDraft({ ...xPlans[0], winningRefs: xMainSig.topPosts, seoArticleRefs }, GEMINI_API_KEY);
        const xMediaUrl = await generateSocialVisualUrl({ title: xPlans[0].title, theme: xPlans[0].theme, role: 'x_main' });
        const check = validatePostContent({
          accountRole: 'x_main',
          channelId: CHANNELS.x_main.channelId,
          posts,
          mediaUrl: xMediaUrl,
        });
        if (check.ok) {
          const scheduledFor = pickXMainScheduleISO(xSlot);
          const qIns = db.prepare(
            'INSERT INTO queue (account_role, channel_id, source_type, source_id, posts_json, topic_tag, media_url, status, scheduled_for) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
          ).run('x_main', CHANNELS.x_main.channelId, 'manual', Number(pIns.lastInsertRowid), JSON.stringify(posts), '', xMediaUrl, 'APPROVED', scheduledFor);
          db.prepare("UPDATE daily_plans SET status = 'QUEUED', queue_id = ? WHERE id = ?").run(Number(qIns.lastInsertRowid), Number(pIns.lastInsertRowid));
          created++;
        }
      }
    }
  }

  // 6. X / Twitter System (@systemmij): Senin & Kamis (2x/minggu warm-up, Business Systems, tanpa link/hashtag)
  if (CHANNELS.x_system.enabled && CHANNELS.x_system.allowedDaysMYT.includes(myt.dayOfWeek)) {
    const hasPendingXS = db
      .prepare("SELECT id FROM queue WHERE account_role = 'x_system' AND status IN ('DRAFT', 'APPROVED', 'SCHEDULED') LIMIT 1")
      .get();
    if (!hasPendingXS) {
      const recentXS = db
        .prepare("SELECT planned_title FROM daily_plans WHERE account_role IN ('x_system', 'x_main', 'main', 'fb_main') ORDER BY id DESC LIMIT 20")
        .all()
        .map((r) => r.planned_title);
      const seoXS = await getRealtimeSEOContext('business_system').catch(() => ({ keywords: [], trendsMY: [] }));
      const xsPlans = await planDailyThemes(
        {
          recentTitles: recentXS,
          seoContext: seoXS,
          count: 1,
          fallbackTopics: [{ id: null, title: 'Why Malaysian Clinics Outgrow Manual Booking Tools', angle: 'Automated scheduling cuts no-shows and staff workload.' }],
          focusArea: 'business',
        },
        GEMINI_API_KEY
      );
      if (xsPlans[0]) {
        const xsSig = await getZernioAccountSignals({
          apiKey: process.env.ZERNIO_SOCIAL_API_KEY || '',
          accountId: process.env.ZERNIO_X_SYSTEM_ACCOUNT_ID || '',
          label: 'x_system',
          limit: 3,
        }).catch((e) => {
          console.warn('[x_system] Zernio fetch error:', e?.message || e);
          return { topPosts: [] };
        });
        const xsCount = db.prepare("SELECT COUNT(*) AS c FROM daily_plans WHERE account_role = 'x_system'").get().c;
        const modCta = xsCount % 2 === 0 ? 'DISKUSI' : 'RUJUKAN';
        const pIns = db
          .prepare('INSERT INTO daily_plans (plan_date, account_role, planned_title, planned_theme, seo_keywords, mod_cta, status) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .run(myt.dateStr, 'x_system', xsPlans[0].title, xsPlans[0].theme, xsPlans[0].seoKeywords || '', modCta, 'PLANNED');
        const { posts } = await generateXSystemBriefDraft({ ...xsPlans[0], winningRefs: xsSig.topPosts, seoArticleRefs }, GEMINI_API_KEY, modCta);
        const xsMediaUrl = await generateSocialVisualUrl({ title: xsPlans[0].title, theme: xsPlans[0].theme, role: 'x_system' });
        const check = validatePostContent({
          accountRole: 'x_system',
          channelId: CHANNELS.x_system.channelId,
          posts,
          mediaUrl: xsMediaUrl,
        });
        if (check.ok) {
          const scheduledFor = computeAutoSlotISO(myt.dateStr, 0, now, 'x_system');
          const qIns = db.prepare(
            'INSERT INTO queue (account_role, channel_id, source_type, source_id, posts_json, topic_tag, media_url, status, scheduled_for) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
          ).run('x_system', CHANNELS.x_system.channelId, 'manual', Number(pIns.lastInsertRowid), JSON.stringify(posts), '', xsMediaUrl, 'APPROVED', scheduledFor);
          db.prepare("UPDATE daily_plans SET status = 'QUEUED', queue_id = ? WHERE id = ?").run(Number(qIns.lastInsertRowid), Number(pIns.lastInsertRowid));
          created++;
        }
      }
    }
  }

  // 7. Google Business Profile (MIJ Digital ENT): Selasa & Kamis (2x/minggu)
  // Prioritas 1: Project + Foto | Prioritas 2: Bank Content (media_contents + Foto) | Prioritas 3: Authority
  if (CHANNELS.gbp_main.enabled && CHANNELS.gbp_main.allowedDaysMYT.includes(myt.dayOfWeek)) {
    const hasPendingGBP = db
      .prepare("SELECT id FROM queue WHERE account_role = 'gbp_main' AND status IN ('DRAFT', 'APPROVED', 'SCHEDULED') LIMIT 1")
      .get();
    if (!hasPendingGBP) {
      const gbpProj = db
        .prepare(`
          SELECT p.* FROM projects p
          WHERE p.status = 'active'
            AND NOT EXISTS (
              SELECT 1 FROM queue q
              WHERE q.account_role = 'gbp_main' AND q.source_type = 'project' AND q.source_id = p.id
                AND q.status IN ('DRAFT', 'APPROVED', 'SCHEDULED', 'PUBLISHED')
            )
          ORDER BY p.id ASC LIMIT 1
        `)
        .get();

      if (gbpProj) {
        const { posts } = await generateGoogleBusinessDraft(gbpProj, GEMINI_API_KEY);
        const check = validatePostContent({
          accountRole: 'gbp_main',
          channelId: CHANNELS.gbp_main.channelId,
          posts,
          mediaUrl: gbpProj.image_url || '',
        });
        if (check.ok) {
          const scheduledFor = computeAutoSlotISO(myt.dateStr, 0, now, 'gbp_main');
          db.prepare(
            'INSERT INTO queue (account_role, channel_id, source_type, source_id, posts_json, topic_tag, media_url, status, scheduled_for) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
          ).run('gbp_main', CHANNELS.gbp_main.channelId, 'project', gbpProj.id, JSON.stringify(posts), '', gbpProj.image_url || '', 'APPROVED', scheduledFor);
          created++;
        }
      } else {
        const gbpContent = db
          .prepare('SELECT * FROM media_contents ORDER BY used_count ASC, id ASC LIMIT 1')
          .get();
        if (gbpContent) {
          const parsedLinks = (() => { try { return JSON.parse(gbpContent.links_json || '[]'); } catch { return []; } })();
          const parsedMedia = (() => { try { return JSON.parse(gbpContent.media_urls_json || '[]'); } catch { return []; } })();
          const primaryMedia = gbpContent.image_url || parsedMedia[0]?.url || '';
          const { posts } = await generateGoogleBusinessDraft({ ...gbpContent, links: parsedLinks, url: parsedLinks[0]?.url || '' }, GEMINI_API_KEY);
          const check = validatePostContent({
            accountRole: 'gbp_main',
            channelId: CHANNELS.gbp_main.channelId,
            posts,
            mediaUrl: primaryMedia,
          });
          if (check.ok) {
            const scheduledFor = computeAutoSlotISO(myt.dateStr, 0, now, 'gbp_main');
            db.prepare(
              'INSERT INTO queue (account_role, channel_id, source_type, source_id, posts_json, topic_tag, media_url, status, scheduled_for) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
            ).run('gbp_main', CHANNELS.gbp_main.channelId, 'content', gbpContent.id, JSON.stringify(posts), '', primaryMedia, 'APPROVED', scheduledFor);
            db.prepare("UPDATE media_contents SET used_count = used_count + 1, last_used_at = datetime('now') WHERE id = ?").run(gbpContent.id);
            created++;
          }
        } else {
          // Prioritas 3: Murni promosi paket resmi MIJ Digital ENT (bukan postingan bebas)
          const promoPackages = [
            {
              title: 'Personal Branding Website Package (RM999)',
              theme: 'Custom-coded personal branding website ready in 3–7 days, including free domain & cloud hosting (Year 1), 1-year free maintenance, and 50/50 milestone payment.',
            },
            {
              title: 'Corporate Branding Website Package (RM4,999)',
              theme: 'High-speed custom corporate website ready in 7–14 days—zero heavy WordPress templates, built for B2B credibility, security, and 1-year free maintenance.',
            },
            {
              title: 'Custom Business System Development (Booking, CRM & POS)',
              theme: 'Purpose-built custom business systems for clinics, property agencies, and rental operators with 1-year free maintenance and flexible 50/50 payment.',
            },
          ];
          const gbpCount = db.prepare("SELECT COUNT(*) AS c FROM queue WHERE account_role = 'gbp_main'").get().c;
          const pkg = promoPackages[gbpCount % promoPackages.length];
          const { posts } = await generateGoogleBusinessDraft({ ...pkg, seoArticleRefs }, GEMINI_API_KEY);
          const check = validatePostContent({
            accountRole: 'gbp_main',
            channelId: CHANNELS.gbp_main.channelId,
            posts,
            mediaUrl: '',
          });
          if (check.ok) {
            const scheduledFor = computeAutoSlotISO(myt.dateStr, 0, now, 'gbp_main');
            db.prepare(
              'INSERT INTO queue (account_role, channel_id, source_type, source_id, posts_json, topic_tag, media_url, status, scheduled_for) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
            ).run('gbp_main', CHANNELS.gbp_main.channelId, 'manual', null, JSON.stringify(posts), '', '', 'APPROVED', scheduledFor);
            created++;
          }
        }
      }
    }
  }

  addAuditLog('INFO', 'AUTO_GENERATE', '', `Generated ${created} item(s) pada ${myt.isoMYT}`);
  return created;
}

async function publishQueueItem(item, bypassSchedule = false) {
  const now = new Date();
  const checkItem = bypassSchedule ? { ...item, scheduled_for: null } : item;
  const elig = checkPublishEligibility(db, checkItem, now);
  if (!elig.eligible) return { ok: false, reason: elig.reason };

  const posts = JSON.parse(item.posts_json || '[]');
  const validation = validatePostContent({
    accountRole: item.account_role,
    channelId: item.channel_id,
    posts,
    mediaUrl: item.media_url,
  });
  if (!validation.ok) throw new Error(validation.errors.join('; '));

  const publishedPost = await publishToBuffer({
    token: getBufferTokenForRole(item.account_role),
    channelId: item.channel_id,
    service: CHANNELS[item.account_role]?.service || 'threads',
    posts,
    mediaUrl: item.media_url,
    topicTag: item.topic_tag || '',
  });

  const nowISO = now.toISOString();
  const bufStatus = publishedPost.status || 'sending';
  if (bufStatus === 'error' || bufStatus === 'failed' || publishedPost.error?.message) {
    const errMsg = publishedPost.error?.message || `Buffer status: ${bufStatus}`;
    db.prepare(
      "UPDATE queue SET status = 'FAILED', buffer_status = 'error', buffer_post_id = ?, error_message = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(publishedPost.id || '', errMsg, item.id);
    addAuditLog('ERROR', 'BUFFER_ERROR', item.account_role, `Queue #${item.id}: ${errMsg}`);
    return { ok: false, reason: errMsg };
  }

  const nextStatus = bufStatus === 'sent' ? 'PUBLISHED' : 'SCHEDULED';
  db.prepare(
    "UPDATE queue SET status = ?, buffer_status = ?, published_at = ?, buffer_post_id = ?, error_message = '', updated_at = datetime('now') WHERE id = ?"
  ).run(nextStatus, bufStatus, bufStatus === 'sent' ? nowISO : null, publishedPost.id || '', item.id);

  if (item.account_role === 'main' && item.source_type === 'project' && item.source_id && bufStatus === 'sent') {
    db.prepare('UPDATE projects SET is_pushed = 1, pushed_at = ? WHERE id = ?').run(nowISO, item.source_id);
  }

  addAuditLog('INFO', bufStatus === 'sent' ? 'PUBLISHED' : 'SENDING', item.account_role, `Queue #${item.id} -> Buffer ID ${publishedPost.id} (${bufStatus})`);
  return { ok: true, bufferPostId: publishedPost.id, bufferStatus: bufStatus };
}

async function syncBufferStatuses() {
  const pending = db
    .prepare("SELECT * FROM queue WHERE buffer_post_id != '' AND (buffer_status = '' OR buffer_status = 'sending') LIMIT 10")
    .all();

  for (const item of pending) {
    const info = await getBufferPostStatus({ token: getBufferTokenForRole(item.account_role), postId: item.buffer_post_id }).catch(() => null);
    if (!info) continue;

    if (info.error?.message || info.status === 'failed' || info.status === 'error') {
      const errMsg = info.error?.message || `Buffer status: ${info.status}`;
      db.prepare(
        "UPDATE queue SET status = 'FAILED', buffer_status = 'error', error_message = ?, updated_at = datetime('now') WHERE id = ?"
      ).run(errMsg, item.id);
      addAuditLog('ERROR', 'BUFFER_ERROR', item.account_role, `Queue #${item.id}: ${errMsg}`);
    } else if (info.status === 'sent' || info.sentAt) {
      const sentISO = info.sentAt || new Date().toISOString();
      db.prepare(
        "UPDATE queue SET status = 'PUBLISHED', buffer_status = 'sent', published_at = ?, error_message = '', updated_at = datetime('now') WHERE id = ?"
      ).run(sentISO, item.id);
      if (item.account_role === 'main' && item.source_type === 'project' && item.source_id) {
        db.prepare('UPDATE projects SET is_pushed = 1, pushed_at = ? WHERE id = ?').run(sentISO, item.source_id);
      }
      addAuditLog('INFO', 'BUFFER_SENT', item.account_role, `Queue #${item.id} terkirim ke Threads (Buffer ID ${item.buffer_post_id})`);
    }
  }
}

async function runWorkerTick() {
  const approved = db
    .prepare("SELECT * FROM queue WHERE status = 'APPROVED' ORDER BY scheduled_for ASC, id ASC LIMIT 10")
    .all();
  let published = 0;
  let skipped = 0;
  for (const item of approved) {
    try {
      const res = await publishQueueItem(item, false);
      if (res.ok) published++;
      else skipped++;
    } catch (err) {
      if (err?.isRateLimit) {
        // 429 Buffer: JANGAN tandai FAILED. Item tetap APPROVED & otomatis jalan lagi setelah jeda berakhir.
        db.prepare("UPDATE queue SET error_message = ?, updated_at = datetime('now') WHERE id = ?").run(String(err.message).slice(0, 200), item.id);
        skipped++;
        continue;
      }
      db.prepare("UPDATE queue SET status = 'FAILED', error_message = ?, updated_at = datetime('now') WHERE id = ?").run(
        err.message,
        item.id
      );
      addAuditLog('ERROR', 'PUBLISH_FAILED', item.account_role, `Queue #${item.id}: ${err.message}`);
    }
  }
  return { published, skipped };
}

let schedulerBusy = false;
async function daemonLoop() {
  if (schedulerBusy) return;
  schedulerBusy = true;
  try {
    const myt = getMYTParts(new Date());
    const lastGen = db.prepare("SELECT value FROM kv_state WHERE key = 'last_auto_gen_date'").get()?.value || '';
    if (myt.minutesOfDay >= 6 * 60 && lastGen !== myt.dateStr) {
      await runDailyGenerate();
      db.prepare("INSERT OR REPLACE INTO kv_state (key, value) VALUES ('last_auto_gen_date', ?)").run(myt.dateStr);
    }
    await runWorkerTick();
    await syncBufferStatuses();
  } catch (err) {
    addAuditLog('ERROR', 'DAEMON_LOOP', '', err.message);
  } finally {
    schedulerBusy = false;
  }
}

async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

const MIME_MAP = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  mp4: 'video/mp4',
  srt: 'text/plain; charset=utf-8',
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const { pathname } = url;

  try {
    if (pathname === '/health') {
      return sendJson(res, { ok: true, service: 'marketing-mij-utm', mytNow: getMYTParts().isoMYT });
    }

    if (pathname.startsWith('/generated-image/') && req.method === 'GET') {
      const rel = decodeURIComponent(pathname.slice('/generated-image/'.length)).replace(/\\/g, '/');
      const resolved = path.resolve(MEDIA_DIR, rel);
      if (!resolved.startsWith(path.resolve(MEDIA_DIR) + path.sep) || !fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
        res.writeHead(404);
        return res.end('Not Found');
      }
      const ext = path.extname(resolved).slice(1).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_MAP[ext] || 'image/jpeg',
        'Cache-Control': 'public, max-age=86400',
      });
      return fs.createReadStream(resolved).pipe(res);
    }

    if (pathname.startsWith('/media/') && (req.method === 'GET' || req.method === 'HEAD')) {
      const key = path.basename(pathname.slice('/media/'.length));
      const filePath = path.join(MEDIA_DIR, key);
      if (!fs.existsSync(filePath)) {
        res.writeHead(404);
        return res.end('Not Found');
      }
      const ext = path.extname(key).slice(1).toLowerCase();
      const contentType = MIME_MAP[ext] || 'application/octet-stream';
      const stat = fs.statSync(filePath);
      const corsHeaders = { 'Access-Control-Allow-Origin': '*' };
      if (req.method === 'HEAD') {
        res.writeHead(200, {
          ...corsHeaders,
          'Content-Type': contentType,
          'Content-Length': stat.size,
          'Accept-Ranges': 'bytes',
          'Cache-Control': 'public, max-age=31536000',
        });
        return res.end();
      }
      const range = req.headers.range;
      if (range) {
        const parts = range.replace(/bytes=/, '').split('-');
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
        const chunkSize = end - start + 1;
        res.writeHead(206, {
          ...corsHeaders,
          'Content-Range': `bytes ${start}-${end}/${stat.size}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': chunkSize,
          'Content-Type': contentType,
          'Cache-Control': 'public, max-age=31536000',
        });
        return fs.createReadStream(filePath, { start, end }).pipe(res);
      }
      res.writeHead(200, {
        ...corsHeaders,
        'Content-Type': contentType,
        'Content-Length': stat.size,
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'public, max-age=31536000',
      });
      return fs.createReadStream(filePath).pipe(res);
    }

    if (pathname.startsWith('/watch/') && req.method === 'GET') {
      const key = path.basename(pathname.slice('/watch/'.length));
      const filePath = path.join(MEDIA_DIR, key);
      if (!fs.existsSync(filePath)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Video not found');
      }
      const safeKey = key.replace(/[^a-zA-Z0-9._-]/g, '');
      const mediaUrl = `/media/${encodeURIComponent(safeKey)}`;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(`<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Preview Video — ${safeKey}</title>
<style>
  body { margin: 0; background: #090d16; color: #f8fafc; font-family: system-ui, sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 100vh; padding: 20px; }
  .card { max-width: 960px; width: 100%; background: #111827; border: 1px solid #1f2937; border-radius: 16px; padding: 16px; box-shadow: 0 20px 50px rgba(0,0,0,0.45); }
  video { width: 100%; max-height: 78vh; border-radius: 12px; background: #000; display: block; }
  .meta { margin-top: 12px; display: flex; align-items: center; justify-content: space-between; gap: 12px; font-size: 13px; color: #94a3b8; }
  a.btn { color: #38bdf8; text-decoration: none; font-weight: 600; }
</style>
</head>
<body>
  <div class="card">
    <video src="${mediaUrl}" controls autoplay playsinline></video>
    <div class="meta">
      <span>${safeKey}</span>
      <a class="btn" href="${mediaUrl}" download>Download MP4</a>
    </div>
  </div>
</body>
</html>`);
    }

    if (pathname === '/' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(renderAdminHTML());
    }

    if (pathname === '/api/login' && req.method === 'POST') {
      const body = await readJsonBody(req).catch(() => ({}));
      if (!ADMIN_PASSWORD || body.password === ADMIN_PASSWORD) {
        return sendJson(res, { ok: true, token: ADMIN_PASSWORD ? signToken(ADMIN_PASSWORD) : 'open' });
      }
      return sendJson(res, { error: 'Password salah' }, 401);
    }

    if (pathname.startsWith('/api/')) {
      if (!isAuthorized(req, url)) return sendJson(res, { error: 'Unauthorized' }, 401);
    }

    if (pathname === '/api/events' && req.method === 'GET') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      res.write('retry: 3000\n');
      res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, mytNow: getMYTParts().isoMYT })}\n\n`);
      if (!lastFingerprints) {
        try {
          lastFingerprints = getDbFingerprints();
        } catch {}
      }
      sseClients.add(res);
      req.on('close', () => {
        sseClients.delete(res);
      });
      return;
    }

    if (pathname === '/api/video/styles' && req.method === 'GET') {
      return sendJson(res, { styles: listStyles() });
    }

    if (pathname === '/api/video/ideas' && req.method === 'GET') {
      const items = videoDb
        .prepare("SELECT *, datetime(created_at, '+8 hours') AS created_myt FROM video_ideas ORDER BY id DESC LIMIT 50")
        .all();
      return sendJson(res, { items });
    }

    if (pathname === '/api/video/ideas/generate' && req.method === 'POST') {
      const body = await readJsonBody(req).catch(() => ({}));
      const out = await generateOrganicVideoIdeas({
        count: Number(body.count || 3),
        pillar: body.pillar || 'default',
        language: body.language || 'en',
        geminiApiKey: GEMINI_API_KEY,
      });
      return sendJson(res, out);
    }

    if (pathname === '/api/video/jobs' && req.method === 'GET') {
      const items = videoDb
        .prepare(
          "SELECT *, datetime(created_at, '+8 hours') AS created_myt, datetime(updated_at, '+8 hours') AS updated_myt FROM video_jobs ORDER BY id DESC LIMIT 50"
        )
        .all();
      const gbpTok = process.env.BUFFER_GBP_TOKEN || '';
      if (gbpTok) {
        await Promise.all(
          items
            .filter((j) => j.status === 'SCHEDULED' && j.youtube_post_id)
            .slice(0, 10)
            .map(async (j) => {
              const cKey = `buffer_due:${j.youtube_post_id}`;
              try {
                const cached = db.prepare('SELECT value FROM kv_state WHERE key = ?').get(cKey);
                if (cached?.value) {
                  j.scheduled_for = cached.value;
                  return;
                }
                if (isBufferBlocked(gbpTok)) return;
                const r = await fetch(process.env.BUFFER_API_URL || 'https://api.buffer.com', {
                  method: 'POST',
                  headers: { Authorization: `Bearer ${gbpTok}`, 'Content-Type': 'application/json' },
                  body: JSON.stringify({ query: `query { post(input: { id: "${j.youtube_post_id}" }) { dueAt } }` }),
                  signal: AbortSignal.timeout(4000),
                });
                const d = r.ok ? await r.json() : null;
                const dueAt = d?.data?.post?.dueAt;
                if (dueAt) {
                  const myt = getMYTParts(new Date(dueAt));
                  const label = `${myt.isoMYT} (Buffer)`;
                  j.scheduled_for = label;
                  db.prepare('INSERT OR REPLACE INTO kv_state (key, value) VALUES (?, ?)').run(cKey, label);
                }
              } catch {}
            })
        );
      }
      return sendJson(res, { items });
    }

    if (pathname === '/api/video/generated-images' && req.method === 'GET') {
      const results = [];
      const addFile = (fullPath, jobId, kind) => {
        try {
          const st = fs.statSync(fullPath);
          if (!st.isFile()) return;
          const name = path.basename(fullPath);
          if (!/\.(jpg|jpeg|png)$/i.test(name) || /\.(raw|169|tmp)\./i.test(name)) return;
          const relPath = path.relative(MEDIA_DIR, fullPath).replace(/\\/g, '/');
          const d = new Date(st.mtimeMs + 8 * 3600 * 1000);
          const dateMYT = d.toISOString().replace('T', ' ').slice(0, 19);
          results.push({
            filename: name,
            relPath,
            dateMYT,
            mtimeMs: st.mtimeMs,
            sizeKB: Math.round(st.size / 1024),
            jobId,
            kind,
            url: '/generated-image/' + relPath.split('/').map(encodeURIComponent).join('/'),
          });
        } catch {}
      };

      for (const [sub, kind] of [['_long_jobs', 'Long Video'], ['_jobs', 'Shorts']]) {
        const baseDir = path.join(MEDIA_DIR, sub);
        if (!fs.existsSync(baseDir)) continue;
        for (const jobId of fs.readdirSync(baseDir)) {
          const imgDir = path.join(baseDir, jobId, 'images');
          if (!fs.existsSync(imgDir)) continue;
          for (const f of fs.readdirSync(imgDir)) {
            addFile(path.join(imgDir, f), jobId, kind);
          }
        }
      }
      if (fs.existsSync(MEDIA_DIR)) {
        for (const f of fs.readdirSync(MEDIA_DIR)) {
          if (/^(_test_|long-.*_thumb)/i.test(f)) {
            addFile(path.join(MEDIA_DIR, f), '-', 'Thumbnail/Test');
          }
        }
      }

      results.sort((a, b) => b.mtimeMs - a.mtimeMs);
      return sendJson(res, { items: results.slice(0, 150) });
    }

    if (pathname === '/api/video/generate' && req.method === 'POST') {
      const body = await readJsonBody(req).catch(() => ({}));
      const topic = String(body.topic || '').trim();
      if (!topic) return sendJson(res, { error: 'Parameter topic wajib diisi' }, 400);
      const result = await generateAutoVideo({
        topic,
        styleId: body.styleId || 'auto',
        language: body.language || 'en',
        voiceGender: body.voiceGender || 'male',
        aspect: body.aspect || 'vertical',
        fps: Number(body.fps || 24),
        brand: body.brand || 'MIJ Digital',
        geminiApiKey: GEMINI_API_KEY,
        mediaDir: MEDIA_DIR,
        publicBaseUrl: PUBLIC_BASE_URL,
      });
      return sendJson(res, result);
    }

    if (pathname === '/api/video/publish-youtube' && req.method === 'POST') {
      const body = await readJsonBody(req).catch(() => ({}));
      const mediaUrl = String(body.mediaUrl || '').trim();
      const title = String(body.title || 'MIJ Digital #Shorts').trim();
      const caption = String(body.caption || title).trim();
      if (!mediaUrl) return sendJson(res, { error: 'mediaUrl wajib diisi' }, 400);
      const ytCfg = CHANNELS.yt_main;
      const out = await publishToBuffer({
        token: getBufferTokenForRole('yt_main'),
        channelId: ytCfg.channelId,
        service: 'youtube',
        posts: [caption],
        mediaUrl,
        videoTitle: title,
      });
      return sendJson(res, { ok: true, bufferPost: out });
    }

    if (pathname === '/api/claude-video/config' && req.method === 'GET') {
      return sendJson(res, { ok: true, config: getClaudeVideoConfig() });
    }

    if (pathname === '/api/claude-video/config' && req.method === 'POST') {
      const body = await readJsonBody(req).catch(() => ({}));
      const config = saveClaudeVideoConfig(body);
      return sendJson(res, { ok: true, config });
    }

    if (pathname === '/api/claude-video/status' && req.method === 'GET') {
      const ideasCount = claudeVideoDb.prepare('SELECT COUNT(*) AS cnt FROM cv_ideas').get()?.cnt || 0;
      const jobStats = claudeVideoDb
        .prepare('SELECT status, COUNT(*) AS cnt FROM cv_jobs GROUP BY status')
        .all();
      return sendJson(res, {
        ok: true,
        ideasCount,
        jobStats,
        inboxDir: CLAUDE_INBOX_DIR,
        outputDir: CLAUDE_OUTPUT_DIR,
      });
    }

    if (pathname === '/api/claude-video/ideas' && req.method === 'GET') {
      const items = claudeVideoDb
        .prepare("SELECT *, datetime(created_at, '+8 hours') AS created_myt FROM cv_ideas ORDER BY id DESC LIMIT 50")
        .all();
      return sendJson(res, { items });
    }

    if (pathname === '/api/claude-video/ideas/generate' && req.method === 'POST') {
      const body = await readJsonBody(req).catch(() => ({}));
      const out = await generateClaudeVideoIdeas({
        count: Number(body.count || 1),
        topic: String(body.topic || '').trim(),
        pillar: body.pillar || 'auto',
        language: body.language || 'id',
        geminiApiKey: GEMINI_API_KEY,
      });
      return sendJson(res, out);
    }

    if (pathname === '/api/claude-video/jobs' && req.method === 'GET') {
      const items = claudeVideoDb
        .prepare(
          "SELECT *, datetime(created_at, '+8 hours') AS created_myt, datetime(updated_at, '+8 hours') AS updated_myt FROM cv_jobs ORDER BY id DESC LIMIT 50"
        )
        .all();
      return sendJson(res, { items });
    }

    if (pathname === '/api/claude-video/jobs/create' && req.method === 'POST') {
      const body = await readJsonBody(req).catch(() => ({}));
      let job;
      if (body.ideaId) {
        const idea = claudeVideoDb.prepare('SELECT * FROM cv_ideas WHERE id = ?').get(Number(body.ideaId));
        if (!idea) return sendJson(res, { error: 'Ide tidak ditemukan' }, 404);
        const parsed = JSON.parse(idea.script_json || '{}');
        job = createClaudeVideoJob({
          ideaId: idea.id,
          title: idea.title,
          scenes: parsed.scenes || null,
          promptText: idea.full_prompt,
          captionText: idea.caption_text,
          hashtags: JSON.parse(idea.hashtags_json || '[]'),
          targetChannels: body.targetChannels || 'reels,tiktok',
        });
      } else {
        if (!body.title) return sendJson(res, { error: 'Parameter title atau ideaId wajib diisi' }, 400);
        job = createClaudeVideoJob({
          title: body.title,
          scenes: body.scenes || null,
          promptText: body.promptText || '',
          captionText: body.captionText || body.title,
          hashtags: body.hashtags || [],
          targetChannels: body.targetChannels || 'reels,tiktok',
        });
      }
      return sendJson(res, { ok: true, job });
    }

    if (pathname === '/api/claude-video/next-prompt' && req.method === 'GET') {
      const job = claudeVideoDb
        .prepare("SELECT * FROM cv_jobs WHERE status = 'PENDING' ORDER BY id ASC LIMIT 1")
        .get();
      if (!job) return sendJson(res, { ok: true, job: null });
      return sendJson(res, {
        ok: true,
        job,
        outputPath: path.join(CLAUDE_OUTPUT_DIR, `job_${job.id}.mp4`),
      });
    }

    if (pathname === '/api/claude-video/jobs/mark-sent' && req.method === 'POST') {
      const body = await readJsonBody(req).catch(() => ({}));
      const jobId = Number(body.jobId || 0);
      if (!jobId) return sendJson(res, { error: 'jobId wajib diisi' }, 400);
      claudeVideoDb
        .prepare("UPDATE cv_jobs SET status = 'SENT_TO_CLAUDE', updated_at = datetime('now') WHERE id = ?")
        .run(jobId);
      const job = claudeVideoDb.prepare('SELECT * FROM cv_jobs WHERE id = ?').get(jobId);
      return sendJson(res, { ok: true, job });
    }

    if (pathname === '/api/claude-video/jobs/complete' && req.method === 'POST') {
      const body = await readJsonBody(req).catch(() => ({}));
      const jobId = Number(body.jobId || 0);
      const mp4Path = String(body.mp4Path || path.join(CLAUDE_OUTPUT_DIR, `job_${jobId}.mp4`));
      if (!jobId) return sendJson(res, { error: 'jobId wajib diisi' }, 400);
      const job = await completeClaudeVideoJob(jobId, mp4Path, {
        captionText: body.captionText,
        hashtags: body.hashtags,
      });
      return sendJson(res, { ok: true, job });
    }

    if (pathname === '/api/claude-video/sync' && req.method === 'POST') {
      const out = await syncCompletedClaudeVideos();
      return sendJson(res, { ok: true, ...out });
    }

    if (pathname === '/api/claude-video/auto-cycle' && req.method === 'POST') {
      const body = await readJsonBody(req).catch(() => ({}));
      const out = await runOneClaudeVideoAutoCycle({
        topic: String(body.topic || '').trim(),
        pillar: body.pillar || 'auto',
        geminiApiKey: GEMINI_API_KEY,
      });
      return sendJson(res, out);
    }

    if (pathname === '/api/claude-video/jobs/download' && req.method === 'POST') {
      const body = await readJsonBody(req).catch(() => ({}));
      const jobId = Number(body.jobId || 0);
      const downloadUrl = String(body.downloadUrl || '').trim();
      if (!jobId || !downloadUrl) {
        return sendJson(res, { error: 'jobId dan downloadUrl wajib diisi' }, 400);
      }
      const job = await downloadMp4ToOutput(jobId, downloadUrl, {
        captionText: body.captionText,
        hashtags: body.hashtags,
      });
      return sendJson(res, { ok: true, job });
    }

    if (pathname === '/api/claude-video/jobs/handle-response' && req.method === 'POST') {
      const body = await readJsonBody(req).catch(() => ({}));
      const jobId = Number(body.jobId || 0);
      if (!jobId) return sendJson(res, { error: 'jobId wajib diisi' }, 400);
      const out = await handleClaudeResponse({
        jobId,
        claudeReply: body.claudeReply || '',
        downloadUrl: body.downloadUrl || '',
        captionText: body.captionText,
        hashtags: body.hashtags,
      });
      return sendJson(res, out);
    }

    if (pathname === '/api/claude-video/jobs/publish' && req.method === 'POST') {
      const body = await readJsonBody(req).catch(() => ({}));
      const jobId = Number(body.jobId || 0);
      if (!jobId) return sendJson(res, { error: 'jobId wajib diisi' }, 400);
      const out = await publishClaudeVideoJob(jobId);
      return sendJson(res, out);
    }

    if (pathname === '/api/claude-video/web-status' && req.method === 'GET') {
      return sendJson(res, {
        ok: true,
        loggedIn: hasClaudeBrowserSession(),
        sessionDir: CLAUDE_SESSION_DIR,
      });
    }

    if (pathname === '/api/claude-video/import-cookie' && req.method === 'POST') {
      const body = await readJsonBody(req).catch(() => ({}));
      const out = await importClaudeSessionKey(body.sessionKey || '');
      return sendJson(res, out);
    }

    if (pathname === '/api/claude-video/web-send' && req.method === 'POST') {
      const body = await readJsonBody(req).catch(() => ({}));
      let jobId = Number(body.jobId || 0);
      if (!jobId) {
        const next = claudeVideoDb
          .prepare("SELECT id FROM cv_jobs WHERE status = 'PENDING' ORDER BY id ASC LIMIT 1")
          .get();
        jobId = Number(next?.id || 0);
      }
      if (!jobId) return sendJson(res, { error: 'Tidak ada job PENDING untuk dikirim.' }, 404);
      const out = await sendJobToClaudeWeb(jobId, {
        chatUrl: String(body.chatUrl || '').trim(),
        maxFollowUps: Number(body.maxFollowUps ?? 2),
        cdpUrl: String(body.cdpUrl || '').trim(),
      });
      return sendJson(res, out);
    }

    if (pathname === '/api/ig/ideas' && req.method === 'GET') {
      const items = igDb
        .prepare("SELECT *, datetime(created_at, '+8 hours') AS created_myt FROM ig_ideas WHERE account_role = 'ig_main' ORDER BY id DESC LIMIT 50")
        .all();
      return sendJson(res, { items });
    }

    if (pathname === '/api/ig/ideas/generate' && req.method === 'POST') {
      const body = await readJsonBody(req).catch(() => ({}));
      const items = await generateInstagramIdeas({
        count: Number(body.count || 4),
        preferredType: body.postType || '',
        apiKey: GEMINI_API_KEY,
      });
      return sendJson(res, { ok: true, items });
    }

    if (pathname === '/api/ig/jobs' && req.method === 'GET') {
      const items = igDb
        .prepare("SELECT *, datetime(created_at, '+8 hours') AS created_myt, datetime(updated_at, '+8 hours') AS updated_myt FROM ig_jobs WHERE account_role = 'ig_main' ORDER BY id DESC LIMIT 50")
        .all();
      return sendJson(res, { items });
    }

    if (pathname === '/api/ig/generate' && req.method === 'POST') {
      const body = await readJsonBody(req).catch(() => ({}));
      const result = await generateInstagramPost({
        engine: body.engine || 'carousel-factory',
        postType: body.postType === 'photo' ? 'photo' : 'carousel',
        topic: String(body.topic || '').trim(),
        hook: String(body.hook || '').trim(),
        angle: String(body.angle || '').trim(),
        themeStyle: String(body.themeStyle || '').trim(),
        apiKey: GEMINI_API_KEY,
        publicBaseUrl: PUBLIC_BASE_URL,
        publishNow: Boolean(body.publishNow),
        dueAt: body.dueAt || null,
        bufferToken: BUFFER_IG_TOKEN,
      });
      return sendJson(res, { ok: true, ...result });
    }

    if (pathname === '/api/ig/publish' && req.method === 'POST') {
      const body = await readJsonBody(req).catch(() => ({}));
      const jobId = Number(body.jobId || 0);
      if (!jobId) return sendJson(res, { error: 'jobId wajib diisi' }, 400);
      const out = await publishInstagramJob({
        jobId,
        dueAt: body.dueAt || null,
        bufferToken: BUFFER_IG_TOKEN,
      });
      return sendJson(res, out);
    }

    if (pathname === '/api/ig/news/generate' && req.method === 'POST') {
      const body = await readJsonBody(req).catch(() => ({}));
      const resNews = await generateNewsCarouselPost({
        apiKey: GEMINI_API_KEY,
        publicBaseUrl: PUBLIC_BASE_URL,
        allowRssFallback: body.allowRssFallback !== false,
        skipDuplicateCheck: Boolean(body.skipDuplicateCheck),
      });
      if (!resNews.skipped && body.publishNow) {
        await publishInstagramJob({ jobId: resNews.jobId, bufferToken: BUFFER_IG_TOKEN });
      }
      return sendJson(res, { ok: true, ...resNews });
    }

    if (pathname === '/api/chainasia/jobs' && req.method === 'GET') {
      const items = caDb
        .prepare("SELECT *, datetime(created_at, '+8 hours') AS created_myt, datetime(updated_at, '+8 hours') AS updated_myt FROM ca_jobs ORDER BY id DESC LIMIT 50")
        .all();
      return sendJson(res, { items });
    }

    if (pathname === '/api/chainasia-reels/jobs' && req.method === 'GET') {
      const items = caReelsDb
        .prepare("SELECT *, datetime(created_at, '+8 hours') AS created_myt, datetime(updated_at, '+8 hours') AS updated_myt FROM ca_reels_jobs ORDER BY id DESC LIMIT 50")
        .all();
      return sendJson(res, { items });
    }

    if (pathname === '/api/chainasia/ideas' && req.method === 'GET') {
      const items = caDb
        .prepare("SELECT *, datetime(created_at, '+8 hours') AS created_myt FROM ca_ideas ORDER BY id DESC LIMIT 50")
        .all();
      return sendJson(res, { items });
    }

    if (pathname === '/api/chainasia/generate' && req.method === 'POST') {
      const body = await readJsonBody(req).catch(() => ({}));
      const result = await generateChainAsiaPost({
        engine: body.engine || 'carousel-factory',
        postType: body.postType === 'photo' ? 'photo' : 'carousel',
        topic: String(body.topic || '').trim(),
        themeStyle: String(body.themeStyle || 'emerald-ink').trim(),
        apiKey: GEMINI_API_KEY,
        publicBaseUrl: PUBLIC_BASE_URL,
        publishNow: Boolean(body.publishNow),
      });
      return sendJson(res, { ok: true, ...result });
    }

    if (pathname === '/api/chainasia/news/generate' && req.method === 'POST') {
      const body = await readJsonBody(req).catch(() => ({}));
      const resNews = await generateChainAsiaResearchNews({
        apiKey: GEMINI_API_KEY,
        publicBaseUrl: PUBLIC_BASE_URL,
        skipDuplicateCheck: Boolean(body.skipDuplicateCheck),
      });
      if (!resNews.skipped && body.publishNow) {
        await publishChainAsiaJob({ jobId: resNews.jobId, bufferToken: BUFFER_IG_TOKEN });
      }
      return sendJson(res, { ok: true, ...resNews });
    }

    if (pathname === '/api/chainasia/publish' && req.method === 'POST') {
      const body = await readJsonBody(req).catch(() => ({}));
      const jobId = Number(body.jobId || 0);
      if (!jobId) return sendJson(res, { error: 'jobId wajib diisi' }, 400);
      const out = await publishChainAsiaJob({ jobId, bufferToken: BUFFER_IG_TOKEN });
      return sendJson(res, out);
    }

    if (pathname === '/api/status' && req.method === 'GET') {
      const myt = getMYTParts(new Date());
      const todayStartUTC = new Date(Date.parse(`${myt.dateStr}T00:00:00+08:00`)).toISOString();
      const accounts = Object.keys(CHANNELS).map((role) => {
        const cfg = CHANNELS[role];
        let pub = 0;
        let draft = 0;
        let appr = 0;
        if (role === 'yt_main') {
          pub = videoDb.prepare("SELECT COUNT(*) AS c FROM video_jobs WHERE status = 'PUBLISHED' AND substr(datetime(created_at, '+8 hours'), 1, 10) = ?").get(myt.dateStr).c;
          appr = videoDb.prepare("SELECT COUNT(*) AS c FROM video_jobs WHERE status IN ('READY', 'SCHEDULED')").get().c;
        } else if (role === 'tt_main') {
          pub = videoDb.prepare("SELECT COUNT(*) AS c FROM video_jobs WHERE tiktok_status = 'PUBLISHED' AND substr(datetime(created_at, '+8 hours'), 1, 10) = ?").get(myt.dateStr).c;
          appr = videoDb.prepare("SELECT COUNT(*) AS c FROM video_jobs WHERE tiktok_status IN ('PENDING', 'SCHEDULED')").get().c;
        } else if (role === 'tt_mijsystem' || role === 'tt_mijdigital_web') {
          pub = ttQuotesDb.prepare("SELECT COUNT(*) AS c FROM tt_quotes_jobs WHERE target_role = ? AND status IN ('PUBLISHED', 'SCHEDULED') AND substr(datetime(updated_at, '+8 hours'), 1, 10) = ?").get(role, myt.dateStr).c;
          appr = ttQuotesDb.prepare("SELECT COUNT(*) AS c FROM tt_quotes_jobs WHERE target_role = ? AND status = 'READY'").get(role).c;
        } else if (role === 'substack_main') {
          try {
            if (fs.existsSync('/root/marketing-mij/data/substack.db')) {
              const sdb = new DatabaseSync('/root/marketing-mij/data/substack.db', { readOnly: true });
              pub = sdb.prepare("SELECT COUNT(*) AS c FROM substack_notes WHERE status IN ('PUBLISHED', 'SCHEDULED') AND substr(datetime(COALESCE(NULLIF(published_at,''), updated_at), '+8 hours'), 1, 10) = ?").get(myt.dateStr).c;
              appr = sdb.prepare("SELECT COUNT(*) AS c FROM substack_notes WHERE status = 'APPROVED'").get().c;
              sdb.close();
            }
          } catch {}
        } else if (role === 'ig_main') {
          pub = igDb.prepare("SELECT COUNT(*) AS c FROM ig_jobs WHERE account_role = 'ig_main' AND status = 'PUBLISHED' AND substr(datetime(created_at, '+8 hours'), 1, 10) = ?").get(myt.dateStr).c;
          appr = igDb.prepare("SELECT COUNT(*) AS c FROM ig_jobs WHERE account_role = 'ig_main' AND status = 'SCHEDULED'").get().c;
        } else if (role === 'ig_chainasia') {
          const igPub = igDb.prepare("SELECT COUNT(*) AS c FROM ig_jobs WHERE account_role = 'ig_chainasia' AND status = 'PUBLISHED' AND substr(datetime(created_at, '+8 hours'), 1, 10) = ?").get(myt.dateStr).c;
          const caPub = caDb.prepare("SELECT COUNT(*) AS c FROM ca_jobs WHERE status = 'PUBLISHED' AND substr(datetime(created_at, '+8 hours'), 1, 10) = ?").get(myt.dateStr).c;
          const igApp = igDb.prepare("SELECT COUNT(*) AS c FROM ig_jobs WHERE account_role = 'ig_chainasia' AND status = 'SCHEDULED'").get().c;
          const caApp = caDb.prepare("SELECT COUNT(*) AS c FROM ca_jobs WHERE status = 'SCHEDULED'").get().c;
          pub = igPub + caPub;
          appr = igApp + caApp;
        } else {
          pub = db
            .prepare("SELECT COUNT(*) AS c FROM queue WHERE account_role = ? AND status = 'PUBLISHED' AND published_at >= ?")
            .get(role, todayStartUTC).c;
          draft = db.prepare("SELECT COUNT(*) AS c FROM queue WHERE account_role = ? AND status = 'DRAFT'").get(role).c;
          appr = db.prepare("SELECT COUNT(*) AS c FROM queue WHERE account_role = ? AND status = 'APPROVED'").get(role).c;
        }
        const descMap = {
          main: 'Main Threads • Projects & Brand Authority (Mon/Wed/Fri)',
          second: 'Threads #2 • Business & Operations (2x/day)',
          design: 'Threads #3 • Website Design & UI/UX (1x/day warm-up)',
          x_main: 'Personal Founder X • AI-Adaptive (1-3/day)',
          x_system: 'X #2 • Business Systems Brief (Mon/Thu)',
          fb_main: 'Main FB Page • Feed Post + Photo (2x/day)',
          fb_reels: 'FB Reels • Faceless Viral Facts (8x/day, 95m–2h gap)',
          gbp_main: 'Google Business • Projects & Content + Photo (Tue/Thu)',
          ig_main: 'Instagram • Auto Photo & Slide Carousel (2x/day)',
          ig_chainasia: 'ChainAsia IG • Research & Web Engineering (2x/day + Alert)',
          substack_main: 'Substack Notes • SEO-Safe Article Teasers & Deep Notes (1-2x/day)',
        };
        return {
          role,
          handle: role === 'fb_main' ? 'MIJ Digital (FB Post)' : (role === 'ig_main' ? '@mijdigital2026 (IG Photo/Carousel)' : cfg.handle),
          maxPerDay: cfg.maxPerDay,
          publishedToday: pub,
          draftCount: draft,
          approvedCount: appr,
          enabled: cfg.enabled,
          description: descMap[role] || cfg.name,
        };
      });

      const fbReelsPubToday = fbReelsDb.prepare("SELECT COUNT(*) AS c FROM fb_reels_jobs WHERE status IN ('PUBLISHED','SCHEDULED') AND substr(datetime(updated_at, '+8 hours'), 1, 10) = ?").get(myt.dateStr).c;
      const fbReelsReady = fbReelsDb.prepare("SELECT COUNT(*) AS c FROM fb_reels_jobs WHERE status = 'READY'").get().c;
      const fbReelsIdeas = fbReelsDb.prepare("SELECT COUNT(*) AS c FROM fb_reels_ideas WHERE status = 'NEW'").get().c;
      accounts.push({
        role: 'fb_reels',
        handle: 'MIJ Digital (FB Reels)',
        maxPerDay: 8,
        publishedToday: fbReelsPubToday,
        draftCount: fbReelsIdeas,
        approvedCount: fbReelsReady,
        enabled: true,
        description: 'FB Reels • Faceless Viral Facts (8x/day, jeda 95m–2h)',
      });
      const igReelsPubToday = igReelsDb.prepare("SELECT COUNT(*) AS c FROM ig_reels_jobs WHERE status IN ('PUBLISHED','SCHEDULED') AND substr(datetime(updated_at, '+8 hours'), 1, 10) = ?").get(myt.dateStr).c;
      const igReelsReady = igReelsDb.prepare("SELECT COUNT(*) AS c FROM ig_reels_jobs WHERE status = 'READY'").get().c;
      accounts.push({
        role: 'ig_reels',
        handle: '@mijdigital2026 (IG Reels)',
        maxPerDay: 3,
        publishedToday: igReelsPubToday,
        draftCount: 0,
        approvedCount: igReelsReady,
        enabled: true,
        description: 'Instagram Reels • B2B Aesthetic Video (3x/day, jeda 210m)',
      });
      return sendJson(res, { mytNow: myt.isoMYT, accounts });
    }

    if (pathname === '/api/fb-reels' && req.method === 'GET') {
      const myt = getMYTParts(new Date());
      const ideas = fbReelsDb.prepare('SELECT * FROM fb_reels_ideas ORDER BY id DESC LIMIT 20').all();
      const jobs = fbReelsDb.prepare('SELECT * FROM fb_reels_jobs ORDER BY id DESC LIMIT 30').all();
      const todayCount = fbReelsDb.prepare("SELECT COUNT(*) AS c FROM fb_reels_jobs WHERE status IN ('PUBLISHED','SCHEDULED','PUBLISH_FAILED') AND substr(datetime(updated_at, '+8 hours'), 1, 10) = ?").get(myt.dateStr).c;
      const readyStock = fbReelsDb.prepare("SELECT COUNT(*) AS c FROM fb_reels_jobs WHERE status = 'READY'").get().c;
      const newIdeas = fbReelsDb.prepare("SELECT COUNT(*) AS c FROM fb_reels_ideas WHERE status = 'NEW'").get().c;
      return sendJson(res, { mytNow: myt.isoMYT, maxPerDay: 8, todayCount, readyStock, newIdeas, ideas, jobs });
    }

    if (pathname === '/api/upload' && req.method === 'POST') {
      const webReq = new Request(`http://localhost${req.url}`, {
        method: 'POST',
        headers: req.headers,
        body: Readable.toWeb(req),
        duplex: 'half',
      });
      const form = await webReq.formData();
      const file = form.get('file');
      if (!file || typeof file === 'string') return sendJson(res, { error: 'File tidak ditemukan' }, 400);
      const ext = (file.name.split('.').pop() || 'png').replace(/[^a-z0-9]/gi, '').toLowerCase();
      const key = `proj-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const buf = Buffer.from(await file.arrayBuffer());
      fs.writeFileSync(path.join(MEDIA_DIR, key), buf);
      return sendJson(res, { ok: true, key, url: `${PUBLIC_BASE_URL}/media/${key}` });
    }

    if (pathname === '/api/projects' && req.method === 'GET') {
      const onlyPushed = url.searchParams.get('pushed') === '1';
      const whereClause = onlyPushed ? 'WHERE is_pushed = 1' : '';
      const rows = db.prepare(`
        SELECT p.*,
          (SELECT q.status FROM queue q WHERE q.account_role = 'main' AND q.source_type = 'project' AND q.source_id = p.id ORDER BY q.id DESC LIMIT 1) AS queue_status
        FROM projects p ${whereClause}
        ORDER BY p.is_pushed ASC, p.pushed_at DESC, p.id DESC LIMIT 100
      `).all();
      const items = rows.map((r) => {
        let mediaUrls = [];
        let links = [];
        try { mediaUrls = JSON.parse(r.media_urls_json || '[]'); } catch {}
        try { links = JSON.parse(r.links_json || '[]'); } catch {}
        if (mediaUrls.length === 0 && r.image_url) {
          const isVid = /\.(mp4|mov|webm|m4v)(\?|$)/i.test(r.image_url);
          mediaUrls = [{ url: r.image_url, type: isVid ? 'video' : 'image', name: '' }];
        }
        return { ...r, media_urls: mediaUrls, links };
      });
      return sendJson(res, { items });
    }

    if (pathname === '/api/projects' && req.method === 'POST') {
      const b = await readJsonBody(req);
      if (!b.name || !b.client_type || !b.problem_solved || !b.solution_summary) {
        return sendJson(res, { error: 'Nama project, jenis klien, masalah, dan solusi wajib diisi' }, 400);
      }
      const dup = db.prepare('SELECT id FROM projects WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) LIMIT 1').get(b.name);
      if (dup) return sendJson(res, { error: `Project "${b.name}" sudah ada (#${dup.id}) — anti-dobel` }, 409);

      const rawMedia = Array.isArray(b.media_urls) ? b.media_urls : (b.image_url ? [{ url: b.image_url, type: /\.(mp4|mov|webm|m4v)(\?|$)/i.test(b.image_url) ? 'video' : 'image', name: '' }] : []);
      const mediaUrls = rawMedia.filter((m) => m && String(m.url || '').trim()).map((m) => ({
        url: String(m.url).trim(),
        type: (/\.(mp4|mov|webm|m4v)(\?|$)/i.test(m.url) || m.type === 'video') ? 'video' : 'image',
        name: String(m.name || '').trim(),
      }));
      const links = Array.isArray(b.links) ? b.links.filter((l) => l && String(l.url || '').trim()).map((l) => ({
        label: String(l.label || 'Link').trim() || 'Link',
        url: String(l.url).trim(),
      })) : [];
      const primaryImage = mediaUrls.find((m) => m.type === 'image')?.url || mediaUrls[0]?.url || (b.image_url || '').trim();

      const resIns = db
        .prepare(
          'INSERT INTO projects (name, client_type, problem_solved, solution_summary, result_metric, live_url, image_url, media_urls_json, links_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .run(
          b.name.trim(),
          b.client_type.trim(),
          b.problem_solved.trim(),
          b.solution_summary.trim(),
          b.result_metric || '',
          b.live_url || links[0]?.url || 'https://mijdigital.my',
          primaryImage,
          JSON.stringify(mediaUrls),
          JSON.stringify(links)
        );
      return sendJson(res, { ok: true, id: Number(resIns.lastInsertRowid) });
    }

    const projEditMatch = pathname.match(/^\/api\/projects\/(\d+)$/);
    if (projEditMatch && req.method === 'PATCH') {
      const id = Number(projEditMatch[1]);
      const existing = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
      if (!existing) return sendJson(res, { error: 'Project tidak ditemukan' }, 404);
      const b = await readJsonBody(req);
      if (!b.name || !b.client_type || !b.problem_solved || !b.solution_summary) {
        return sendJson(res, { error: 'Nama project, jenis klien, masalah, dan solusi wajib diisi' }, 400);
      }
      const rawMedia = Array.isArray(b.media_urls) ? b.media_urls : ((b.image_url !== undefined ? b.image_url : existing.image_url) ? [{ url: b.image_url !== undefined ? b.image_url : existing.image_url, type: 'image', name: '' }] : []);
      const mediaUrls = rawMedia.filter((m) => m && String(m.url || '').trim()).map((m) => ({
        url: String(m.url).trim(),
        type: (/\.(mp4|mov|webm|m4v)(\?|$)/i.test(m.url) || m.type === 'video') ? 'video' : 'image',
        name: String(m.name || '').trim(),
      }));
      const links = Array.isArray(b.links) ? b.links.filter((l) => l && String(l.url || '').trim()).map((l) => ({
        label: String(l.label || 'Link').trim() || 'Link',
        url: String(l.url).trim(),
      })) : (() => { try { return JSON.parse(existing.links_json || '[]'); } catch { return []; } })();
      const primaryImage = mediaUrls.find((m) => m.type === 'image')?.url || mediaUrls[0]?.url || '';

      db.prepare(
        'UPDATE projects SET name = ?, client_type = ?, problem_solved = ?, solution_summary = ?, result_metric = ?, live_url = ?, image_url = ?, media_urls_json = ?, links_json = ? WHERE id = ?'
      ).run(
        b.name.trim(),
        b.client_type.trim(),
        b.problem_solved.trim(),
        b.solution_summary.trim(),
        b.result_metric || '',
        b.live_url || links[0]?.url || 'https://mijdigital.my',
        primaryImage,
        JSON.stringify(mediaUrls),
        JSON.stringify(links),
        id
      );

      // Jika project belum tayang dan sedang ada di antrian APPROVED/DRAFT, perbarui draf & fotonya
      const pendingQ = db
        .prepare("SELECT * FROM queue WHERE account_role = 'main' AND source_type = 'project' AND source_id = ? AND status IN ('DRAFT', 'APPROVED') ORDER BY id DESC LIMIT 1")
        .get(id);
      if (pendingQ) {
        const updatedProj = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
        const { posts, topicTag } = await generateMainProjectDraft(updatedProj, GEMINI_API_KEY);
        db.prepare("UPDATE queue SET posts_json = ?, topic_tag = ?, media_url = ?, updated_at = datetime('now') WHERE id = ?")
          .run(JSON.stringify(posts), topicTag || '', updatedProj.image_url || '', pendingQ.id);
      }
      return sendJson(res, { ok: true, id });
    }

    const projDraftMatch = pathname.match(/^\/api\/projects\/(\d+)\/draft$/);
    if (projDraftMatch && req.method === 'POST') {
      const proj = db.prepare('SELECT * FROM projects WHERE id = ?').get(Number(projDraftMatch[1]));
      if (!proj) return sendJson(res, { error: 'Project tidak ditemukan' }, 404);
      if (proj.is_pushed) return sendJson(res, { error: `Project "${proj.name}" sudah di-push — terkunci anti-dobel.` }, 409);
      const activeQ = db
        .prepare("SELECT id, status FROM queue WHERE account_role = 'main' AND source_type = 'project' AND source_id = ? AND status IN ('DRAFT', 'APPROVED') LIMIT 1")
        .get(proj.id);
      if (activeQ) return sendJson(res, { error: `Project "${proj.name}" sudah dijadwalkan (#${activeQ.id}).` }, 409);

      const { posts, topicTag } = await generateMainProjectDraft(proj, GEMINI_API_KEY);
      const check = validatePostContent({
        accountRole: 'main',
        channelId: CHANNELS.main.channelId,
        posts,
        mediaUrl: proj.image_url || '',
      });
      if (!check.ok) return sendJson(res, { error: check.errors.join('; ') }, 400);

      const scheduledFor = computeJitterTimestamp(new Date());
      const ins = db
        .prepare(
          'INSERT INTO queue (account_role, channel_id, source_type, source_id, posts_json, topic_tag, media_url, status, scheduled_for) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .run('main', CHANNELS.main.channelId, 'project', proj.id, JSON.stringify(posts), topicTag || '', proj.image_url || '', 'APPROVED', scheduledFor);
      db.prepare('UPDATE projects SET used_count = used_count + 1 WHERE id = ?').run(proj.id);
      return sendJson(res, { ok: true, queueId: Number(ins.lastInsertRowid), scheduledFor });
    }

    if (pathname === '/api/topics' && req.method === 'POST') {
      const b = await readJsonBody(req);
      if (!b.title || !b.angle) return sendJson(res, { error: 'Judul dan sudut pandang wajib diisi' }, 400);
      const resIns = db
        .prepare('INSERT INTO topics (pillar, title, angle, cta_path, cta_keyword) VALUES (?, ?, ?, ?, ?)')
        .run(b.pillar || 'business_system', b.title, b.angle, 'mijdigital.my', b.cta_keyword || 'RUJUKAN');
      return sendJson(res, { ok: true, id: Number(resIns.lastInsertRowid) });
    }

    // Media Content Bank endpoints (/api/contents)
    const normalizeMediaList = (rawMedia, fallbackImageUrl = '') => {
      const list = Array.isArray(rawMedia) ? rawMedia : [];
      const out = [];
      for (const item of list) {
        const u = typeof item === 'string' ? item.trim() : String(item?.url || '').trim();
        if (!u) continue;
        const isVid = /\.(mp4|mov|webm|m4v)(\?|$)/i.test(u) || item?.type === 'video';
        out.push({
          url: u,
          type: isVid ? 'video' : 'image',
          name: typeof item === 'object' ? String(item.name || '').trim() : '',
        });
      }
      if (out.length === 0 && fallbackImageUrl) {
        const u = String(fallbackImageUrl).trim();
        const isVid = /\.(mp4|mov|webm|m4v)(\?|$)/i.test(u);
        out.push({ url: u, type: isVid ? 'video' : 'image', name: '' });
      }
      return out;
    };
    const normalizeLinksList = (rawLinks) => {
      if (!Array.isArray(rawLinks)) return [];
      return rawLinks
        .map((l) => ({
          label: String(l?.label || 'Link').trim() || 'Link',
          url: String(l?.url || '').trim(),
        }))
        .filter((l) => l.url);
    };

    if (pathname === '/api/contents' && req.method === 'GET') {
      const rows = db.prepare('SELECT * FROM media_contents ORDER BY id DESC LIMIT 100').all();
      const items = rows.map((r) => {
        let mediaUrls = [];
        let links = [];
        try { mediaUrls = JSON.parse(r.media_urls_json || '[]'); } catch {}
        try { links = JSON.parse(r.links_json || '[]'); } catch {}
        if (mediaUrls.length === 0 && r.image_url) {
          const isVid = /\.(mp4|mov|webm|m4v)(\?|$)/i.test(r.image_url);
          mediaUrls = [{ url: r.image_url, type: isVid ? 'video' : 'image', name: '' }];
        }
        return { ...r, media_urls: mediaUrls, links };
      });
      return sendJson(res, { items });
    }
    if (pathname === '/api/contents' && req.method === 'POST') {
      const b = await readJsonBody(req);
      const mediaUrls = normalizeMediaList(b.media_urls, b.image_url);
      const links = normalizeLinksList(b.links);
      const primaryImage = (mediaUrls.find((m) => m.type === 'image')?.url || mediaUrls[0]?.url || (b.image_url || '').trim());
      if (!b.title || !b.description || (mediaUrls.length === 0 && links.length === 0)) {
        return sendJson(res, { error: 'Title, description, and at least 1 media file or link are required' }, 400);
      }
      const resIns = db
        .prepare('INSERT INTO media_contents (title, description, category, image_url, media_urls_json, links_json) VALUES (?, ?, ?, ?, ?, ?)')
        .run(b.title.trim(), b.description.trim(), (b.category || 'general').trim(), primaryImage, JSON.stringify(mediaUrls), JSON.stringify(links));
      return sendJson(res, { ok: true, id: Number(resIns.lastInsertRowid) });
    }
    const contentMatch = pathname.match(/^\/api\/contents\/(\d+)$/);
    if (contentMatch) {
      const id = Number(contentMatch[1]);
      if (req.method === 'PATCH') {
        const b = await readJsonBody(req);
        if (!b.title || !b.description) return sendJson(res, { error: 'Title and description are required' }, 400);
        const mediaUrls = normalizeMediaList(b.media_urls, b.image_url);
        const links = normalizeLinksList(b.links);
        const primaryImage = (mediaUrls.find((m) => m.type === 'image')?.url || mediaUrls[0]?.url || (b.image_url || '').trim());
        db.prepare('UPDATE media_contents SET title = ?, description = ?, category = ?, image_url = ?, media_urls_json = ?, links_json = ? WHERE id = ?')
          .run(b.title.trim(), b.description.trim(), (b.category || 'general').trim(), primaryImage, JSON.stringify(mediaUrls), JSON.stringify(links), id);
        return sendJson(res, { ok: true, id });
      }
      if (req.method === 'DELETE') {
        db.prepare('DELETE FROM media_contents WHERE id = ?').run(id);
        return sendJson(res, { ok: true });
      }
    }

    if (pathname === '/api/x-reply/status' && req.method === 'GET') {
      initXReplyDB();
      const cb = getCircuitBreaker();
      const sessDir = '/root/marketing-mij/data/x_puppeteer_session';
      const hasSession = fs.existsSync(sessDir) && fs.readdirSync(sessDir).length > 0;
      const myt = getMYTParts(new Date());
      const todayCount = xReplyDb
        .prepare("SELECT COUNT(*) AS cnt FROM x_reply_logs WHERE mode = 'inbox_radar' AND status = 'PUBLISHED' AND substr(datetime(created_at, '+8 hours'), 1, 10) = ?")
        .get(myt.dateStr).cnt;
      const logs = xReplyDb.prepare('SELECT id, mode, target_author, target_url, reply_style, reply_text, typing_delay_ms, status, error_message, created_at FROM x_reply_logs ORDER BY id DESC LIMIT 15').all();
      return sendJson(res, { hasSession, circuitBreaker: cb, todayCount, maxPerDay: 3, logs });
    }

    if (pathname === '/api/x-reply/reset-cb' && req.method === 'POST') {
      initXReplyDB();
      setCircuitBreaker(false, '');
      return sendJson(res, { ok: true });
    }

    if (pathname === '/api/x-reply/login-cookies' && req.method === 'POST') {
      const b = await readJsonBody(req);
      const authToken = String(b.authToken || '').trim();
      const ct0 = String(b.ct0 || '').trim();
      if (!authToken || !ct0) return sendJson(res, { error: 'auth_token dan ct0 wajib diisi.' }, 400);
      try {
        const { createRequire } = await import('node:module');
        const reqMod = createRequire(import.meta.url);
        const puppeteer = reqMod('/root/wa-gateway/node_modules/puppeteer');
        const sessDir = '/root/marketing-mij/data/x_puppeteer_session';
        fs.mkdirSync(sessDir, { recursive: true });
        const browser = await puppeteer.launch({
          headless: true,
          userDataDir: sessDir,
          args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-blink-features=AutomationControlled'],
        });
        try {
          const page = await browser.newPage();
          await page.setCookie(
            { name: 'auth_token', value: authToken, domain: '.x.com', path: '/', httpOnly: true, secure: true },
            { name: 'ct0', value: ct0, domain: '.x.com', path: '/', secure: true }
          );
          await page.goto('https://x.com/home', { waitUntil: 'domcontentloaded', timeout: 30000 });
          await new Promise((r) => setTimeout(r, 4000));
          const urlNow = page.url();
          if (urlNow.includes('/login') || urlNow.includes('/i/flow/login')) {
            return sendJson(res, { error: 'Cookie tidak valid atau sudah expired (diarahkan ke /login).' }, 400);
          }
          initXReplyDB();
          setCircuitBreaker(false, '');
          return sendJson(res, { ok: true, url: urlNow });
        } finally {
          await browser.close().catch(() => {});
        }
      } catch (e) {
        return sendJson(res, { error: e?.message || 'Gagal inject cookie X' }, 500);
      }
    }

    if (pathname === '/api/reply-assistant' && req.method === 'POST') {
      const b = await readJsonBody(req);
      const targetPost = String(b.targetPost || '').trim();
      const platform = String(b.platform || 'threads').trim();
      const persona = String(b.persona || '@mijdigital.my').trim();
      if (!targetPost) return sendJson(res, { error: 'Paste isi postingan viral yang ingin dibalas.' }, 400);

      const prompt = `You are a sharp, human-sounding founder/strategist replying from "${persona}" on ${platform === 'twitter' ? 'X (Twitter)' : 'Threads'} to a viral post from a big account.
TARGET VIRAL POST:
"""
${targetPost.slice(0, 1500)}
"""

GOAL: Win profile visits, likes, and follows from readers of this big account WITHOUT sounding spammy, promotional, or robotic. Never drop URLs or pitch services directly. Connect naturally to real-world insights (Personal Branding, Business Systems, Client Psychology, or Execution) only if relevant.

Generate 3 distinct reply options (each 18-45 words, conversational English, zero hashtags):
1. "Sharp Insight" (adds a non-obvious psychological or operational angle)
2. "Relatable Reality" (short grounded observation founders immediately nod to)
3. "Smart Follow-Up" (a punchy observation + 1 thought-provoking question)

OUTPUT STRICT JSON ONLY:
{
  "replies": [
    { "style": "Sharp Insight", "text": "..." },
    { "style": "Relatable Reality", "text": "..." },
    { "style": "Smart Follow-Up", "text": "..." }
  ]
}`;
      try {
        const keys = [...new Set([
          ...(process.env.GEMINI_API_KEYS || '').split(',').map((s) => s.trim()).filter(Boolean),
          GEMINI_API_KEY,
        ].filter(Boolean))];
        let parsed = null;
        let lastErr = '';
        for (const k of keys) {
          const r = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${k}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: { responseMimeType: 'application/json', temperature: 0.85 },
              }),
              signal: AbortSignal.timeout(20000),
            }
          );
          const data = await r.json().catch(() => ({}));
          if (!r.ok) {
            lastErr = data?.error?.message || `HTTP ${r.status}`;
            continue;
          }
          const raw = String(data?.candidates?.[0]?.content?.parts?.[0]?.text || '')
            .replace(/^```json\s*/i, '')
            .replace(/```\s*$/i, '')
            .trim();
          if (raw) {
            parsed = JSON.parse(raw);
            break;
          }
          lastErr = 'Empty Gemini response';
        }
        if (!parsed?.replies) return sendJson(res, { error: lastErr || 'Gagal generate balasan AI' }, 502);
        return sendJson(res, { ok: true, replies: parsed.replies });
      } catch (e) {
        return sendJson(res, { error: e?.message || 'Gagal generate balasan AI' }, 500);
      }
    }

    if (pathname === '/api/seo/realtime' && req.method === 'GET') {
      const pillar = url.searchParams.get('pillar') || 'business_system';
      const q = url.searchParams.get('q');
      const seo = await getRealtimeSEOContext(pillar, q ? [q] : null);
      return sendJson(res, { ok: true, pillar, ...seo });
    }

    if (pathname === '/api/analytics' && req.method === 'GET') {
      const month = url.searchParams.get('month') || getMYTParts().dateStr.slice(0, 7);
      const monthStartUTC = new Date(Date.parse(`${month}-01T00:00:00+08:00`)).toISOString();

      // Fetch live Buffer connection status for both tokens
      globalThis.__bufChanCache = globalThis.__bufChanCache || new Map();
      const fetchOrgChannels = async (token, orgId) => {
        if (!token) return [];
        const cached = globalThis.__bufChanCache.get(orgId);
        if (cached && Date.now() - cached.ts < 15 * 60 * 1000) return cached.data;
        if (isBufferBlocked(token)) return cached?.data || [];
        try {
          const r = await fetch('https://api.buffer.com', {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              query: `query { channels(input: { organizationId: "${orgId}" }) { id isDisconnected isLocked } }`,
            }),
            signal: AbortSignal.timeout(4000),
          });
          const d = await r.json();
          const list = d?.data?.channels || [];
          if (list.length > 0) globalThis.__bufChanCache.set(orgId, { ts: Date.now(), data: list });
          return list;
        } catch {
          return cached?.data || [];
        }
      };

      const [ch1, ch2, ch3, ch4] = await Promise.all([
        fetchOrgChannels(BUFFER_API_TOKEN, '69ec806c98da3108b896ca74'),
        fetchOrgChannels(BUFFER_MAIN_SOCIAL_TOKEN, '69e9e0969b3176a8f53ad458'),
        fetchOrgChannels(BUFFER_GBP_TOKEN, '6b16a1374aa6fd36d04a6e6c'),
        fetchOrgChannels(process.env.BUFFER_TIKTOK_TOKEN || '', '6b2173c33215defaf7806985'),
      ]);
      const bufMap = new Map([...ch1, ...ch2, ...ch3, ...ch4].map((c) => [c.id, c]));

      const perAccount = Object.keys(CHANNELS).map((role) => {
        const cfg = CHANNELS[role];
        let pub = 0;
        let app = 0;
        let fail = 0;
        if (role === 'yt_main') {
          pub = videoDb.prepare("SELECT COUNT(*) AS c FROM video_jobs WHERE status = 'PUBLISHED'").get().c;
          app = videoDb.prepare("SELECT COUNT(*) AS c FROM video_jobs WHERE status IN ('READY', 'SCHEDULED')").get().c;
          fail = videoDb.prepare("SELECT COUNT(*) AS c FROM video_jobs WHERE status = 'PUBLISH_FAILED'").get().c;
        } else if (role === 'tt_main') {
          pub = videoDb.prepare("SELECT COUNT(*) AS c FROM video_jobs WHERE tiktok_status = 'PUBLISHED'").get().c;
          app = videoDb.prepare("SELECT COUNT(*) AS c FROM video_jobs WHERE tiktok_status IN ('PENDING', 'SCHEDULED')").get().c;
          fail = videoDb.prepare("SELECT COUNT(*) AS c FROM video_jobs WHERE tiktok_status = 'PUBLISH_FAILED'").get().c;
        } else if (role === 'tt_mijsystem' || role === 'tt_mijdigital_web') {
          pub = ttQuotesDb.prepare("SELECT COUNT(*) AS c FROM tt_quotes_jobs WHERE target_role = ? AND status = 'PUBLISHED'").get(role).c;
          app = ttQuotesDb.prepare("SELECT COUNT(*) AS c FROM tt_quotes_jobs WHERE target_role = ? AND status IN ('READY', 'SCHEDULED')").get(role).c;
          fail = ttQuotesDb.prepare("SELECT COUNT(*) AS c FROM tt_quotes_jobs WHERE target_role = ? AND status IN ('PUBLISH_FAILED', 'FAILED')").get(role).c;
        } else if (role === 'substack_main') {
          try {
            if (fs.existsSync('/root/marketing-mij/data/substack.db')) {
              const sdb = new DatabaseSync('/root/marketing-mij/data/substack.db', { readOnly: true });
              pub = sdb.prepare("SELECT COUNT(*) AS c FROM substack_notes WHERE status = 'PUBLISHED'").get().c;
              app = sdb.prepare("SELECT COUNT(*) AS c FROM substack_notes WHERE status IN ('APPROVED', 'SCHEDULED')").get().c;
              fail = sdb.prepare("SELECT COUNT(*) AS c FROM substack_notes WHERE status = 'PUBLISH_FAILED'").get().c;
              sdb.close();
            }
          } catch {}
        } else if (role === 'ig_main') {
          pub = igDb.prepare("SELECT COUNT(*) AS c FROM ig_jobs WHERE account_role = 'ig_main' AND status = 'PUBLISHED'").get().c;
          app = igDb.prepare("SELECT COUNT(*) AS c FROM ig_jobs WHERE account_role = 'ig_main' AND status = 'SCHEDULED'").get().c;
          fail = igDb.prepare("SELECT COUNT(*) AS c FROM ig_jobs WHERE account_role = 'ig_main' AND status IN ('PUBLISH_FAILED', 'FAILED')").get().c;
        } else if (role === 'ig_chainasia') {
          const igPub = igDb.prepare("SELECT COUNT(*) AS c FROM ig_jobs WHERE account_role = 'ig_chainasia' AND status = 'PUBLISHED'").get().c;
          const caPub = caDb.prepare("SELECT COUNT(*) AS c FROM ca_jobs WHERE status = 'PUBLISHED'").get().c;
          const igApp = igDb.prepare("SELECT COUNT(*) AS c FROM ig_jobs WHERE account_role = 'ig_chainasia' AND status = 'SCHEDULED'").get().c;
          const caApp = caDb.prepare("SELECT COUNT(*) AS c FROM ca_jobs WHERE status = 'SCHEDULED'").get().c;
          const igFail = igDb.prepare("SELECT COUNT(*) AS c FROM ig_jobs WHERE account_role = 'ig_chainasia' AND status IN ('PUBLISH_FAILED', 'FAILED')").get().c;
          const caFail = caDb.prepare("SELECT COUNT(*) AS c FROM ca_jobs WHERE status IN ('PUBLISH_FAILED', 'FAILED')").get().c;
          // ig_jobs sudah tersinkron dari Zernio (jumlah post asli IG); pakai igPub jika > 0 agar tidak dobel dengan ca_jobs
          pub = igPub > 0 ? igPub : caPub;
          app = igApp + caApp;
          fail = igFail + caFail;
        } else {
          pub = db.prepare("SELECT COUNT(*) AS c FROM queue WHERE account_role = ? AND status = 'PUBLISHED'").get(role).c;
          app = db.prepare("SELECT COUNT(*) AS c FROM queue WHERE account_role = ? AND status IN ('APPROVED', 'SCHEDULED')").get(role).c;
          fail = db.prepare("SELECT COUNT(*) AS c FROM queue WHERE account_role = ? AND status = 'FAILED'").get(role).c;
        }
        const buf = bufMap.get(cfg.channelId);
        return {
          role,
          handle: role === 'fb_main' ? 'MIJ Digital (FB Post)' : (role === 'ig_main' ? '@mijdigital2026 (IG Photo/Carousel)' : cfg.handle),
          published: pub,
          scheduled: app,
          failed: fail,
          isDisconnected: buf ? Boolean(buf.isDisconnected) : null,
        };
      });

      const fbReelsPub = fbReelsDb.prepare("SELECT COUNT(*) AS c FROM fb_reels_jobs WHERE status = 'PUBLISHED'").get().c;
      const fbReelsSch = fbReelsDb.prepare("SELECT COUNT(*) AS c FROM fb_reels_jobs WHERE status IN ('READY', 'SCHEDULED')").get().c;
      const fbReelsFail = fbReelsDb.prepare("SELECT COUNT(*) AS c FROM fb_reels_jobs WHERE status = 'PUBLISH_FAILED'").get().c;
      const fbBuf = bufMap.get(CHANNELS.fb_main.channelId);
      perAccount.push({
        role: 'fb_reels',
        handle: 'MIJ Digital (FB Reels)',
        published: fbReelsPub,
        scheduled: fbReelsSch,
        failed: fbReelsFail,
        isDisconnected: fbBuf ? Boolean(fbBuf.isDisconnected) : null,
      });

      const igReelsPub = igReelsDb.prepare("SELECT COUNT(*) AS c FROM ig_reels_jobs WHERE status = 'PUBLISHED'").get().c;
      const igReelsSch = igReelsDb.prepare("SELECT COUNT(*) AS c FROM ig_reels_jobs WHERE status IN ('READY', 'SCHEDULED')").get().c;
      const igReelsFail = igReelsDb.prepare("SELECT COUNT(*) AS c FROM ig_reels_jobs WHERE status = 'PUBLISH_FAILED'").get().c;
      const igBuf = bufMap.get(CHANNELS.ig_main.channelId);
      perAccount.push({
        role: 'ig_reels',
        handle: '@mijdigital2026 (IG Reels)',
        published: igReelsPub,
        scheduled: igReelsSch,
        failed: igReelsFail,
        isDisconnected: igBuf ? Boolean(igBuf.isDisconnected) : null,
      });

      const caReelsPub = caReelsDb.prepare("SELECT COUNT(*) AS c FROM ca_reels_jobs WHERE status = 'PUBLISHED'").get().c;
      const caReelsSch = caReelsDb.prepare("SELECT COUNT(*) AS c FROM ca_reels_jobs WHERE status IN ('READY', 'SCHEDULED')").get().c;
      const caReelsFail = caReelsDb.prepare("SELECT COUNT(*) AS c FROM ca_reels_jobs WHERE status = 'PUBLISH_FAILED'").get().c;
      const caBuf = bufMap.get(CHANNELS.ig_chainasia.channelId);
      perAccount.push({
        role: 'ig_chainasia_reels',
        handle: '@chainasiaconnect.co.id (IG Reels)',
        published: caReelsPub,
        scheduled: caReelsSch,
        failed: caReelsFail,
        isDisconnected: caBuf ? Boolean(caBuf.isDisconnected) : null,
      });

      const rows = db
        .prepare("SELECT status, COALESCE(published_at, scheduled_for, created_at) AS ts FROM queue WHERE COALESCE(published_at, scheduled_for, created_at) >= ?")
        .all(monthStartUTC);
      const vRows = videoDb
        .prepare("SELECT status, tiktok_status, created_at AS ts FROM video_jobs WHERE created_at >= ?")
        .all(monthStartUTC);
      const igRows = igDb
        .prepare("SELECT status, created_at AS ts FROM ig_jobs WHERE created_at >= ?")
        .all(monthStartUTC);
      const caRows = caDb
        .prepare("SELECT status, created_at AS ts FROM ca_jobs WHERE created_at >= ?")
        .all(monthStartUTC);
      const caReelsRows = caReelsDb
        .prepare("SELECT status, updated_at AS ts FROM ca_reels_jobs WHERE updated_at >= ?")
        .all(monthStartUTC);
      const fbPostRows = db
        .prepare("SELECT status, COALESCE(published_at, scheduled_for, created_at) AS ts FROM queue WHERE account_role = 'fb_main' AND COALESCE(published_at, scheduled_for, created_at) >= ?")
        .all(monthStartUTC);
      const fbReelsRows = fbReelsDb
        .prepare("SELECT status, updated_at AS ts FROM fb_reels_jobs WHERE updated_at >= ?")
        .all(monthStartUTC);
      const fbSplitMap = {};
      const byDayMap = {};
      for (const fp of fbPostRows) {
        const d = new Date(fp.ts.endsWith('Z') || fp.ts.includes('+') ? fp.ts : fp.ts + 'Z');
        if (Number.isNaN(d.getTime())) continue;
        const myt = getMYTParts(d);
        if (!myt.dateStr.startsWith(month)) continue;
        if (!fbSplitMap[myt.dateStr]) fbSplitMap[myt.dateStr] = { date: myt.dateStr, postCount: 0, reelsCount: 0 };
        if (['PUBLISHED', 'SCHEDULED', 'APPROVED'].includes(fp.status)) fbSplitMap[myt.dateStr].postCount++;
      }
      for (const fr of fbReelsRows) {
        const d = new Date(fr.ts.endsWith('Z') || fr.ts.includes('+') ? fr.ts : fr.ts + 'Z');
        if (Number.isNaN(d.getTime())) continue;
        const myt = getMYTParts(d);
        if (!myt.dateStr.startsWith(month)) continue;
        if (!fbSplitMap[myt.dateStr]) fbSplitMap[myt.dateStr] = { date: myt.dateStr, postCount: 0, reelsCount: 0 };
        if (['PUBLISHED', 'SCHEDULED'].includes(fr.status)) fbSplitMap[myt.dateStr].reelsCount++;
        if (!byDayMap[myt.dateStr]) byDayMap[myt.dateStr] = { date: myt.dateStr, published: 0, scheduled: 0, failed: 0 };
        if (fr.status === 'PUBLISHED') byDayMap[myt.dateStr].published++;
        else if (fr.status === 'PUBLISH_FAILED') byDayMap[myt.dateStr].failed++;
        else if (fr.status === 'SCHEDULED') byDayMap[myt.dateStr].scheduled++;
      }
      const fbPostVsReels = Object.values(fbSplitMap).sort((a, b) => a.date.localeCompare(b.date));

      const igMainPostRows = igDb
        .prepare("SELECT status, created_at AS ts FROM ig_jobs WHERE account_role = 'ig_main' AND created_at >= ?")
        .all(monthStartUTC);
      const igReelsRows = igReelsDb
        .prepare("SELECT status, updated_at AS ts FROM ig_reels_jobs WHERE updated_at >= ?")
        .all(monthStartUTC);
      const igSplitMap = {};
      for (const ip of igMainPostRows) {
        const d = new Date(ip.ts.endsWith('Z') || ip.ts.includes('+') ? ip.ts : ip.ts + 'Z');
        if (Number.isNaN(d.getTime())) continue;
        const myt = getMYTParts(d);
        if (!myt.dateStr.startsWith(month)) continue;
        if (!igSplitMap[myt.dateStr]) igSplitMap[myt.dateStr] = { date: myt.dateStr, postCount: 0, reelsCount: 0 };
        if (['PUBLISHED', 'SCHEDULED'].includes(ip.status)) igSplitMap[myt.dateStr].postCount++;
      }
      for (const irr of igReelsRows) {
        const d = new Date(irr.ts.endsWith('Z') || irr.ts.includes('+') ? irr.ts : irr.ts + 'Z');
        if (Number.isNaN(d.getTime())) continue;
        const myt = getMYTParts(d);
        if (!myt.dateStr.startsWith(month)) continue;
        if (!igSplitMap[myt.dateStr]) igSplitMap[myt.dateStr] = { date: myt.dateStr, postCount: 0, reelsCount: 0 };
        if (['PUBLISHED', 'SCHEDULED'].includes(irr.status)) igSplitMap[myt.dateStr].reelsCount++;
        if (!byDayMap[myt.dateStr]) byDayMap[myt.dateStr] = { date: myt.dateStr, published: 0, scheduled: 0, failed: 0 };
        if (irr.status === 'PUBLISHED') byDayMap[myt.dateStr].published++;
        else if (irr.status === 'PUBLISH_FAILED') byDayMap[myt.dateStr].failed++;
        else if (irr.status === 'SCHEDULED') byDayMap[myt.dateStr].scheduled++;
      }
      const igPostVsReels = Object.values(igSplitMap).sort((a, b) => a.date.localeCompare(b.date));
      for (const r of rows) {
        const d = new Date(r.ts.endsWith('Z') || r.ts.includes('+') ? r.ts : r.ts + 'Z');
        if (Number.isNaN(d.getTime())) continue;
        const myt = getMYTParts(d);
        if (!myt.dateStr.startsWith(month)) continue;
        if (!byDayMap[myt.dateStr]) byDayMap[myt.dateStr] = { date: myt.dateStr, published: 0, scheduled: 0, failed: 0 };
        if (r.status === 'PUBLISHED') byDayMap[myt.dateStr].published++;
        else if (r.status === 'FAILED') byDayMap[myt.dateStr].failed++;
        else if (r.status === 'APPROVED' || r.status === 'SCHEDULED') byDayMap[myt.dateStr].scheduled++;
      }
      for (const vr of vRows) {
        const d = new Date(vr.ts.endsWith('Z') || vr.ts.includes('+') ? vr.ts : vr.ts + 'Z');
        if (Number.isNaN(d.getTime())) continue;
        const myt = getMYTParts(d);
        if (!myt.dateStr.startsWith(month)) continue;
        if (!byDayMap[myt.dateStr]) byDayMap[myt.dateStr] = { date: myt.dateStr, published: 0, scheduled: 0, failed: 0 };
        if (vr.status === 'PUBLISHED') byDayMap[myt.dateStr].published++;
        else if (vr.status === 'PUBLISH_FAILED') byDayMap[myt.dateStr].failed++;
        if (vr.tiktok_status === 'PUBLISHED') byDayMap[myt.dateStr].published++;
        else if (vr.tiktok_status === 'PUBLISH_FAILED') byDayMap[myt.dateStr].failed++;
      }
      for (const ir of [...igRows, ...caRows, ...caReelsRows]) {
        const d = new Date(ir.ts.endsWith('Z') || ir.ts.includes('+') ? ir.ts : ir.ts + 'Z');
        if (Number.isNaN(d.getTime())) continue;
        const myt = getMYTParts(d);
        if (!myt.dateStr.startsWith(month)) continue;
        if (!byDayMap[myt.dateStr]) byDayMap[myt.dateStr] = { date: myt.dateStr, published: 0, scheduled: 0, failed: 0 };
        if (ir.status === 'PUBLISHED') byDayMap[myt.dateStr].published++;
        else if (ir.status === 'PUBLISH_FAILED' || ir.status === 'FAILED') byDayMap[myt.dateStr].failed++;
        else if (ir.status === 'SCHEDULED') byDayMap[myt.dateStr].scheduled++;
      }
      const byDay = Object.values(byDayMap).sort((a, b) => a.date.localeCompare(b.date));

      const igSummary = igDb
        .prepare(`
          SELECT account_role,
                 COUNT(*) AS posts,
                 COALESCE(SUM(impressions), 0) AS impressions,
                 COALESCE(SUM(reach), 0) AS reach,
                 COALESCE(SUM(views), 0) AS views,
                 COALESCE(SUM(likes), 0) AS likes,
                 COALESCE(SUM(comments), 0) AS comments,
                 COALESCE(SUM(shares), 0) AS shares,
                 COALESCE(SUM(saves), 0) AS saves,
                 COALESCE(SUM(follows), 0) AS follows
          FROM ig_jobs
          WHERE status = 'PUBLISHED'
          GROUP BY account_role
        `)
        .all();
      const igTopPosts = igDb
        .prepare(`
          SELECT id, account_role, post_type, title, impressions, reach, views,
                 likes, comments, shares, saves, follows, traffic_score, analytics_synced_at
          FROM ig_jobs
          WHERE status = 'PUBLISHED'
          ORDER BY traffic_score DESC, id DESC
          LIMIT 10
        `)
        .all();

      const totalProj = db.prepare('SELECT COUNT(*) AS c FROM projects').get().c;
      const pushedProj = db.prepare('SELECT COUNT(*) AS c FROM projects WHERE is_pushed = 1').get().c;
      const syncedSeoCount = db.prepare("SELECT COUNT(*) AS c FROM media_contents WHERE category = 'seo_article'").get().c;

      let seoArticlesList = [];
      try {
        const rawArt = fs.readFileSync('/root/web-mij/articles.json', 'utf8');
        const parsedArt = JSON.parse(rawArt);
        if (Array.isArray(parsedArt)) {
          seoArticlesList = parsedArt.filter((a) => !a.hidden && a.slug).map((a) => ({
            title: a.title,
            slug: a.slug,
            category: a.category || 'SEO',
            primary_keyword: a.primary_keyword || '',
            published_at: a.published_at || '',
            read_time: a.read_time || '',
            audited_by_groq: !!a.audited_by_groq,
            audit_score: a.audit_score || null,
            url: `https://mijdigital.my/articles/${a.slug}`,
          }));
        }
      } catch {}

      let seoSchedule = {};
      try {
        seoSchedule = JSON.parse(fs.readFileSync('/root/marketing-mij/data/seo_schedule_state.json', 'utf8'));
      } catch {}

      let waChannelStats = {
        channelId: process.env.WA_CHANNEL_ID || '120363426462795384@newsletter',
        subscriberCount: 0,
        totalReactions: 0,
        totalForwards: 0,
        published: 0,
        scheduled: 0,
        failed: 0,
        todayPublished: 0,
        todayTarget: 2,
        items: [],
      };
      try {
        const waDbPath = '/root/marketing-mij/data/wa_channel.db';
        if (fs.existsSync(waDbPath)) {
          const waDb = new DatabaseSync(waDbPath, { readOnly: true });
          const counts = waDb.prepare('SELECT status, COUNT(*) AS cnt FROM wa_channel_posts GROUP BY status').all();
          for (const c of counts) {
            if (c.status === 'PUBLISHED') waChannelStats.published = Number(c.cnt || 0);
            else if (c.status === 'APPROVED') waChannelStats.scheduled = Number(c.cnt || 0);
            else if (c.status === 'PUBLISH_FAILED') waChannelStats.failed = Number(c.cnt || 0);
          }
          try {
            const subRow = waDb.prepare("SELECT value FROM wa_channel_meta WHERE key = 'subscriber_count'").get();
            if (subRow?.value) waChannelStats.subscriberCount = Number(subRow.value || 0);
            const sumRow = waDb.prepare('SELECT COALESCE(SUM(reactions_count),0) AS rx, COALESCE(SUM(forwards_count),0) AS fw FROM wa_channel_posts').get();
            waChannelStats.totalReactions = Number(sumRow?.rx || 0);
            waChannelStats.totalForwards = Number(sumRow?.fw || 0);
          } catch {}
          const nowMYTStr = getMYTParts(new Date()).dateStr;
          const todayPubRow = waDb
            .prepare("SELECT COUNT(*) AS cnt FROM wa_channel_posts WHERE status = 'PUBLISHED' AND substr(datetime(published_at, '+8 hours'), 1, 10) = ?")
            .get(nowMYTStr);
          waChannelStats.todayPublished = Number(todayPubRow?.cnt || 0);
          const dailyRow = waDb.prepare('SELECT target_count FROM wa_channel_daily WHERE date_str = ?').get(nowMYTStr);
          if (dailyRow?.target_count) waChannelStats.todayTarget = Number(dailyRow.target_count);
          waChannelStats.items = waDb
            .prepare('SELECT id, source_type, planned_title, topic_tag, status, scheduled_for, published_at, wa_message_id, error_message, media_url, reactions_count, forwards_count, substr(text_content, 1, 220) AS preview FROM wa_channel_posts ORDER BY id DESC LIMIT 12')
            .all();
          waDb.close();
        }
      } catch {}

      const forceRefresh = url.searchParams.get('refresh') === '1';
      const [zernioCards, accountConnections, gscAnalytics] = await Promise.all([
        getAllZernioDashboardCards({ force: true }).catch((e) => {
          console.warn('[analytics] Gagal load zernioCards:', e?.message || e);
          return [];
        }),
        getAllAccountConnectionInfo({ force: forceRefresh }).catch((e) => {
          console.warn('[analytics] Gagal load accountConnections:', e?.message || e);
          return {};
        }),
        getZernioGscSignals({ force: true }).catch((e) => {
          console.warn('[analytics] Gagal load gscAnalytics:', e?.message || e);
          return null;
        }),
      ]);

      let substackStats = {
        channelId: CHANNELS.substack_main?.channelId || '6b26c054b77058c0402760ad',
        published: 0,
        scheduled: 0,
        failed: 0,
        todayPublished: 0,
        todayTarget: 2,
        items: [],
      };
      try {
        const subDbPath = '/root/marketing-mij/data/substack.db';
        if (fs.existsSync(subDbPath)) {
          const sdb = new DatabaseSync(subDbPath, { readOnly: true });
          const counts = sdb.prepare('SELECT status, COUNT(*) AS cnt FROM substack_notes GROUP BY status').all();
          for (const c of counts) {
            if (c.status === 'PUBLISHED') substackStats.published = Number(c.cnt || 0);
            else if (c.status === 'APPROVED' || c.status === 'SCHEDULED') substackStats.scheduled += Number(c.cnt || 0);
            else if (c.status === 'PUBLISH_FAILED') substackStats.failed = Number(c.cnt || 0);
          }
          const nowMYTStr = getMYTParts(new Date()).dateStr;
          const todayPubRow = sdb
            .prepare("SELECT COUNT(*) AS cnt FROM substack_notes WHERE status IN ('PUBLISHED','SCHEDULED') AND substr(datetime(COALESCE(NULLIF(published_at,''), updated_at), '+8 hours'), 1, 10) = ?")
            .get(nowMYTStr);
          substackStats.todayPublished = Number(todayPubRow?.cnt || 0);
          const dailyRow = sdb.prepare('SELECT target_count FROM substack_daily WHERE date_str = ?').get(nowMYTStr);
          if (dailyRow?.target_count) substackStats.todayTarget = Number(dailyRow.target_count);
          substackStats.items = sdb
            .prepare('SELECT id, source_type, title, topic_tag, status, scheduled_for, published_at, buffer_post_id, error_message, substr(note_text, 1, 240) AS preview FROM substack_notes ORDER BY id DESC LIMIT 15')
            .all();
          sdb.close();
        }
      } catch {}

      let rednoteStats = {
        published: 0,
        failed: 0,
        todayPublished: 0,
        todayTarget: 2,
        items: [],
      };
      try {
        const xhsDbPath = '/root/marketing-mij/data/xhs.db';
        if (fs.existsSync(xhsDbPath)) {
          const xdb = new DatabaseSync(xhsDbPath, { readOnly: true });
          const counts = xdb.prepare('SELECT status, COUNT(*) AS cnt FROM xhs_jobs GROUP BY status').all();
          for (const c of counts) {
            if (c.status === 'PUBLISHED') rednoteStats.published = Number(c.cnt || 0);
            else rednoteStats.failed += Number(c.cnt || 0);
          }
          const nowMYTStr = getMYTParts(new Date()).dateStr;
          rednoteStats.todayPublished = Number(
            xdb.prepare("SELECT COUNT(*) AS cnt FROM xhs_jobs WHERE status = 'PUBLISHED' AND substr(datetime(created_at, '+8 hours'), 1, 10) = ?").get(nowMYTStr)?.cnt || 0
          );
          rednoteStats.items = xdb
            .prepare('SELECT id, source_db, source_id, title, caption_text, status, error_message, created_at FROM xhs_jobs ORDER BY id DESC LIMIT 15')
            .all();
          xdb.close();
        }
      } catch {}

      return sendJson(res, {
        month,
        perAccount,
        byDay,
        fbPostVsReels,
        igPostVsReels,
        igAnalytics: { summary: igSummary, topPosts: igTopPosts },
        zernioCards,
        accountConnections,
        cfAccounts: accountConnections?.__cfAccounts || [],
        gscAnalytics,
        zernioConnectedRoles: getZernioConnectedRoles(),
        waChannel: waChannelStats,
        substack: substackStats,
        rednote: rednoteStats,
        seoArticles: {
          total: seoArticlesList.length,
          syncedToContent: syncedSeoCount,
          lastPublishedDate: seoSchedule.last_published_date || '-',
          lastPublishedAtMyt: seoSchedule.last_published_at_myt || '-',
          lastSlug: seoSchedule.last_slug || '',
          nextOptimalHourMyt: Number.isInteger(seoSchedule.next_optimal_hour_myt) ? seoSchedule.next_optimal_hour_myt : 10,
          items: seoArticlesList.slice(0, 8),
        },
        totals: {
          published: perAccount.reduce((s, a) => s + a.published, 0),
          scheduled: perAccount.reduce((s, a) => s + a.scheduled, 0),
          failed: perAccount.reduce((s, a) => s + a.failed, 0),
          projects: totalProj,
          pushedProjects: pushedProj,
        },
      });
    }

    if (pathname === '/api/account-info' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const role = String(body?.role || '').trim();
      if (!role) return sendJson(res, { ok: false, error: 'Role wajib diisi' }, 400);
      const saved = saveAccountCustomInfo(role, body);
      return sendJson(res, { ok: true, role, customInfo: saved });
    }

    if (pathname === '/api/calendar' && req.method === 'GET') {
      const month = url.searchParams.get('month') || getMYTParts().dateStr.slice(0, 7);
      const rows = db
        .prepare(`
          SELECT q.id, q.account_role, q.source_type, q.posts_json, q.topic_tag, q.status,
                 q.scheduled_for, q.published_at, q.created_at,
                 dp.planned_title, p.name AS project_name
          FROM queue q
          LEFT JOIN daily_plans dp ON dp.queue_id = q.id
          LEFT JOIN projects p ON q.source_type = 'project' AND q.source_id = p.id
          ORDER BY COALESCE(q.published_at, q.scheduled_for, q.created_at) ASC
        `)
        .all();

      const items = [];
      for (const r of rows) {
        const refIso = r.published_at || r.scheduled_for || r.created_at;
        const refDate = new Date(refIso.endsWith('Z') || refIso.includes('+') ? refIso : refIso + 'Z');
        if (Number.isNaN(refDate.getTime())) continue;
        const myt = getMYTParts(refDate);
        if (!myt.dateStr.startsWith(month)) continue;
        let preview = '';
        try {
          preview = JSON.parse(r.posts_json || '[]')[0] || '';
        } catch {}
        items.push({
          id: r.id,
          date: myt.dateStr,
          time: myt.isoMYT.slice(11, 16),
          account_role: r.account_role,
          status: r.status,
          title: r.planned_title || r.project_name || preview.slice(0, 48),
          topic_tag: r.topic_tag,
        });
      }
      return sendJson(res, { month, items });
    }

    if (pathname === '/api/platform-posts' && req.method === 'GET') {
      const roles = (url.searchParams.get('roles') || '')
        .split(',')
        .map((r) => r.trim())
        .filter((r) => /^[a-z0-9_]+$/.test(r));
      if (roles.length === 0) return sendJson(res, { items: [] });
      const limit = Math.min(Number(url.searchParams.get('limit') || 40), 100);
      const placeholders = roles.map(() => '?').join(',');
      const items = db
        .prepare(`
          SELECT id, account_role, source_type, posts_json, topic_tag, status, scheduled_for, published_at, buffer_post_id, error_message, created_at
          FROM queue
          WHERE account_role IN (${placeholders})
          ORDER BY id DESC LIMIT ?
        `)
        .all(...roles, limit);
      return sendJson(res, { items });
    }

    if (pathname === '/api/plans' && req.method === 'GET') {
      const items = db.prepare('SELECT * FROM daily_plans ORDER BY id DESC LIMIT 30').all();
      return sendJson(res, { items });
    }

    if (pathname === '/api/logs' && req.method === 'GET') {
      const rows = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 60').all();
      const items = rows.map((r) => {
        const m = String(r.detail || '').match(/Queue #(\d+)/);
        let queueId = m ? Number(m[1]) : null;
        if (!queueId && r.detail && r.detail.includes('Buffer ID ')) {
          const bid = r.detail.split('Buffer ID ').pop().trim();
          const q = db.prepare('SELECT id FROM queue WHERE buffer_post_id = ? LIMIT 1').get(bid);
          if (q) queueId = q.id;
        }
        let qInfo = null;
        if (queueId) {
          qInfo = db
            .prepare('SELECT status, buffer_status, published_at, error_message FROM queue WHERE id = ?')
            .get(queueId);
        }
        const rawDate = new Date(r.created_at.endsWith('Z') ? r.created_at : r.created_at + 'Z');
        const timeMYT = Number.isNaN(rawDate.getTime()) ? r.created_at : getMYTParts(rawDate).isoMYT;
        return {
          ...r,
          time_myt: timeMYT,
          queue_id: queueId,
          buffer_status: qInfo?.buffer_status || (qInfo?.status === 'PUBLISHED' ? 'sent' : ''),
          queue_error: qInfo?.error_message || '',
        };
      });
      return sendJson(res, { items });
    }

    const qDetailMatch = pathname.match(/^\/api\/queue\/(\d+)$/);
    if (qDetailMatch && req.method === 'GET') {
      const item = db.prepare('SELECT * FROM queue WHERE id = ?').get(Number(qDetailMatch[1]));
      if (!item) return sendJson(res, { error: 'Item tidak ditemukan' }, 404);
      return sendJson(res, { item });
    }

    return sendJson(res, { error: 'Not Found' }, 404);
  } catch (err) {
    return sendJson(res, { error: err.message || 'Internal Error' }, 500);
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`MIJ Digital Threads Engine running on http://127.0.0.1:${PORT}`);
  setTimeout(daemonLoop, 4000);
  setInterval(daemonLoop, 60 * 1000);
  setInterval(broadcastDataChangesIfAny, 2000);
  setTimeout(() => pushSnapshotToEdgeWorker().catch(() => {}), 8000);
  setInterval(() => pushSnapshotToEdgeWorker().catch(() => {}), 5 * 60 * 1000);
  setInterval(() => {
    for (const client of sseClients) {
      try {
        client.write(`: ping ${Date.now()}\n\n`);
      } catch {
        sseClients.delete(client);
      }
    }
  }, 25000);
});
