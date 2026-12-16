import { publishToBuffer } from '../bufferClient.js';
import { CHANNELS } from '../config.js';
import { planInstagramContent } from './igContentPlanner.js';
import { igDb, initInstagramDB } from './igDb.js';
import { renderInstagramSlides } from './igRenderer.js';

initInstagramDB();

/**
 * Membuat postingan Instagram lengkap (Single Photo atau Multi-Slide Carousel):
 * 1. Merancang copywriting + struktur slide via Gemini
 * 2. Merender PNG 1080x1350 via Playwright Chromium
 * 3. Menyimpan job ke data/ig_engine.db
 * 4. Opsional langsung publish/jadwalkan ke Buffer Instagram (@mijdigital2026)
 */
export async function generateInstagramPost({
  ideaId = null,
  accountRole = 'ig_main',
  engine = 'carousel-factory',
  postType = 'carousel',
  topic = '',
  hook = '',
  angle = '',
  pillar = 'Business Operations',
  themeStyle = '',
  apiKey = '',
  publicBaseUrl = 'https://marketing-mij.chainasiaconnect.co.id',
  publishNow = false,
  dueAt = null,
  bufferToken = '',
} = {}) {
  const role = CHANNELS[accountRole] ? accountRole : 'ig_main';
  const jobUid = `ig_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const plan = await planInstagramContent({
    engine,
    postType,
    topic,
    hook,
    angle,
    pillar,
    themeStyle,
    apiKey,
    accountRole: role,
  });

  const { mediaUrls, filePaths } = await renderInstagramSlides({
    engine: plan.engine,
    jobUid,
    slides: plan.slides,
    themeStyle: plan.themeStyle,
    publicBaseUrl,
  });

  const ins = igDb.prepare(`
    INSERT INTO ig_jobs (
      job_uid, account_role, idea_id, post_type, theme_style, title, caption,
      first_comment, slides_json, media_urls_json, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'READY')
  `);
  const res = ins.run(
    jobUid,
    role,
    ideaId,
    plan.postType,
    `${plan.engine}:${plan.themeStyle}`,
    plan.title,
    plan.caption,
    plan.firstComment,
    JSON.stringify(plan.slides),
    JSON.stringify(mediaUrls)
  );
  const jobId = Number(res.lastInsertRowid);

  let publishResult = null;
  if (publishNow) {
    publishResult = await publishInstagramJob({ jobId, dueAt, bufferToken, accountRole: role });
  }

  return {
    jobId,
    jobUid,
    accountRole: role,
    postType: plan.postType,
    themeStyle: plan.themeStyle,
    title: plan.title,
    caption: plan.caption,
    firstComment: plan.firstComment,
    slideCount: mediaUrls.length,
    mediaUrls,
    filePaths,
    publishResult,
  };
}

/**
 * Mengirim job dari ig_jobs ke Buffer Instagram (mendukung Photo & Carousel untuk ig_main & ig_chainasia).
 */
export async function publishInstagramJob({ jobId, dueAt = null, bufferToken = '', accountRole = '' } = {}) {
  const job = igDb.prepare('SELECT * FROM ig_jobs WHERE id = ?').get(jobId);
  if (!job) throw new Error(`IG Job #${jobId} tidak ditemukan.`);

  const mediaUrls = JSON.parse(job.media_urls_json || '[]');
  if (!Array.isArray(mediaUrls) || mediaUrls.length === 0) {
    throw new Error(`IG Job #${jobId} tidak memiliki media URL.`);
  }

  const role = accountRole || job.account_role || 'ig_main';
  const token = bufferToken || process.env.BUFFER_IG_TOKEN || '';
  const cfg = CHANNELS[role];
  if (!cfg || !cfg.enabled) {
    throw new Error(`Channel ${role} belum diaktifkan di config.`);
  }

  const fullCaption = job.first_comment && String(job.first_comment).trim()
    ? `${job.caption.trim()}\n\n${String(job.first_comment).trim()}`.slice(0, 2100)
    : job.caption;

  const res = await publishToBuffer({
    token,
    channelId: cfg.channelId,
    service: 'instagram',
    posts: [fullCaption],
    mediaUrls,
    dueAt,
  });

  const nextStatus = dueAt ? 'SCHEDULED' : 'PUBLISHED';
  igDb
    .prepare(`
      UPDATE ig_jobs
      SET status = ?, buffer_post_id = ?, scheduled_for = ?, error_message = '', updated_at = datetime('now')
      WHERE id = ?
    `)
    .run(nextStatus, String(res.id || ''), dueAt || '', jobId);

  return {
    ok: true,
    jobId,
    bufferPostId: res.id,
    status: nextStatus,
    bufferStatus: res.status,
    postType: job.post_type,
    slideCount: mediaUrls.length,
  };
}
