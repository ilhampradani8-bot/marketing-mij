import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { publishToBuffer } from '../bufferClient.js';
import { CHANNELS } from '../config.js';
import { MEDIA_DIR } from '../db.js';
import { postProcessClaudeVideoOnUtm } from './claudeUtmPostProcess.js';
import {
  CLAUDE_INBOX_DIR,
  CLAUDE_OUTPUT_DIR,
  claudeVideoDb,
  initClaudeVideoDB,
} from './claudeVideoDb.js';
import {
  buildClaudeFollowUpPrompt,
  formatClaude3DPrompt,
  generateClaudeVideoIdeas,
} from './claudeVideoIdeaEngine.js';

const execFileAsync = promisify(execFile);
const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || 'https://marketing-mij.chainasiaconnect.co.id').replace(/\/$/, '');

initClaudeVideoDB();

async function probeVideo(filePath) {
  try {
    const { stdout } = await execFileAsync('ffprobe', [
      '-v', 'error',
      '-select_streams', 'v:0',
      '-show_entries', 'stream=width,height:format=duration',
      '-of', 'json',
      filePath,
    ]);
    const parsed = JSON.parse(stdout || '{}');
    const stream = parsed.streams?.[0] || {};
    const duration = Number(parsed.format?.duration || 0);
    return {
      width: Number(stream.width || 0),
      height: Number(stream.height || 0),
      duration_sec: Math.round(duration * 100) / 100,
    };
  } catch {
    return { width: 0, height: 0, duration_sec: 0 };
  }
}

/**
 * Creates a Claude 3D video job and writes the ready-to-send prompt to inbox/.
 */
export function createClaudeVideoJob({
  ideaId = 0,
  title,
  scenes = null,
  promptText = '',
  captionText = '',
  hashtags = [],
  targetChannels = 'reels,tiktok',
} = {}) {
  const ins = claudeVideoDb
    .prepare(
      `INSERT INTO cv_jobs (idea_id, title, prompt_text, caption_text, hashtags_json, target_channels, status)
       VALUES (?, ?, ?, ?, ?, ?, 'PENDING')`
    )
    .run(
      Number(ideaId || 0),
      String(title || 'Claude 3D Video'),
      '',
      String(captionText || title || ''),
      JSON.stringify(Array.isArray(hashtags) ? hashtags : []),
      String(targetChannels || 'reels,tiktok')
    );

  const jobId = Number(ins.lastInsertRowid);
  const outputPath = path.join(CLAUDE_OUTPUT_DIR, `job_${jobId}.mp4`);

  let finalPrompt = String(promptText || '').trim();
  if (!finalPrompt && Array.isArray(scenes) && scenes.length > 0) {
    finalPrompt = formatClaude3DPrompt({ title, scenes, outputPath });
  } else if (finalPrompt) {
    finalPrompt = finalPrompt.replace(/\/root\/marketing-mij\/data\/claude_video\/output\/job_\d+\.mp4/g, outputPath);
  }

  const inboxPromptFile = path.join(CLAUDE_INBOX_DIR, `job_${jobId}.prompt.txt`);
  const inboxMetaFile = path.join(CLAUDE_INBOX_DIR, `job_${jobId}.json`);
  fs.writeFileSync(inboxPromptFile, finalPrompt, 'utf8');
  fs.writeFileSync(
    inboxMetaFile,
    JSON.stringify(
      {
        job_id: jobId,
        idea_id: Number(ideaId || 0),
        title,
        output_mp4: outputPath,
        caption_text: captionText || title,
        hashtags,
        target_channels: targetChannels,
        created_at: new Date().toISOString(),
      },
      null,
      2
    ),
    'utf8'
  );

  claudeVideoDb
    .prepare(
      `UPDATE cv_jobs SET prompt_text = ?, inbox_file = ?, updated_at = datetime('now') WHERE id = ?`
    )
    .run(finalPrompt, inboxPromptFile, jobId);

  if (ideaId) {
    claudeVideoDb
      .prepare(`UPDATE cv_ideas SET status = 'QUEUED', updated_at = datetime('now') WHERE id = ?`)
      .run(Number(ideaId));
  }

  return claudeVideoDb.prepare('SELECT * FROM cv_jobs WHERE id = ?').get(jobId);
}

/**
 * Seeds the initial "Password Panjang Lebih Aman" job once if cv_jobs is empty.
 */
export function ensureDefaultSeedJob() {
  const row = claudeVideoDb.prepare('SELECT COUNT(*) AS cnt FROM cv_jobs').get();
  if (Number(row?.cnt || 0) > 0) return null;

  return createClaudeVideoJob({
    title: 'Password Panjang Lebih Aman',
    captionText: 'Jangan pakai password yang sama di mana-mana. Aktifkan verifikasi dua langkah sekarang!',
    hashtags: ['#KeamananDigital', '#PasswordAman', '#CyberSecurity', '#TipsTeknologi', '#MIJDigital'],
    scenes: [
      {
        narration: 'Password kamu mungkin terlalu mudah ditebak.',
        visual: 'gembok raksasa retak',
        camera: 'zoom cepat',
        text: 'MUDAH DITEBAK?',
      },
      {
        narration: 'Komputer bisa mencoba banyak sekali kombinasi.',
        visual: 'ribuan kunci beterbangan',
        camera: 'berputar',
        text: 'DICOBA TERUS',
      },
      {
        narration: 'Semakin panjang password, semakin banyak kemungkinannya.',
        visual: 'lapisan brankas bertambah',
        camera: 'mundur',
        text: 'MAKIN PANJANG',
      },
      {
        narration: 'Gabungan beberapa kata acak lebih mudah diingat.',
        visual: 'balok kata menyatu jadi kunci',
        camera: 'orbit',
        text: 'KATA ACAK',
      },
      {
        narration: 'Jangan pakai password yang sama di mana-mana.',
        visual: 'satu kunci membuka banyak pintu, alarm menyala',
        camera: 'geser cepat',
        text: 'JANGAN DIULANG',
      },
      {
        narration: 'Aktifkan verifikasi dua langkah sekarang.',
        visual: 'perisai menutup brankas',
        camera: 'maju pelan',
        text: 'AKTIFKAN SEKARANG',
      },
    ],
  });
}

export async function publishClaudeVideoJob(jobId) {
  const job = claudeVideoDb.prepare('SELECT * FROM cv_jobs WHERE id = ?').get(Number(jobId));
  if (!job) throw new Error(`Job #${jobId} tidak ditemukan.`);
  if (!job.video_url) throw new Error(`Job #${jobId} belum memiliki video_url.`);

  let tags = [];
  try {
    tags = JSON.parse(job.hashtags_json || '[]');
  } catch {}
  const tagLine = Array.isArray(tags) && tags.length ? `\n\n${tags.join(' ')}` : '';
  const fullCaption = `${job.caption_text || job.title}${tagLine}`.trim();

  const targets = [
    {
      role: 'tt_main',
      cfg: CHANNELS.tt_main,
      token: process.env[CHANNELS.tt_main.tokenEnv] || '',
      extra: { videoTitle: job.title, isAiGenerated: true },
    },
    {
      role: 'fb_main',
      cfg: CHANNELS.fb_main,
      token: process.env[CHANNELS.fb_main.tokenEnv] || '',
      extra: { facebookType: 'reel', isAiGenerated: true },
    },
    {
      role: 'ig_main',
      cfg: CHANNELS.ig_main,
      token: process.env[CHANNELS.ig_main.tokenEnv] || '',
      extra: { instagramType: 'reel', isAiGenerated: true },
    },
  ];

  const results = {};
  let anySuccess = false;
  for (const t of targets) {
    try {
      const out = await publishToBuffer({
        token: t.token,
        channelId: t.cfg.channelId,
        service: t.cfg.service,
        posts: [fullCaption],
        mediaUrl: job.video_url,
        ...t.extra,
      });
      results[t.role] = { ok: true, id: out?.id || out?.post?.id || 'sent', handle: t.cfg.handle };
      anySuccess = true;
    } catch (err) {
      results[t.role] = { ok: false, error: err?.message || String(err), handle: t.cfg.handle };
    }
  }

  if (anySuccess) {
    claudeVideoDb
      .prepare("UPDATE cv_jobs SET status = 'PUBLISHED', error_message = ?, updated_at = datetime('now') WHERE id = ?")
      .run(JSON.stringify(results), job.id);
  } else {
    claudeVideoDb
      .prepare("UPDATE cv_jobs SET error_message = ?, updated_at = datetime('now') WHERE id = ?")
      .run(JSON.stringify(results), job.id);
  }

  return { ok: anySuccess, results, job: claudeVideoDb.prepare('SELECT * FROM cv_jobs WHERE id = ?').get(job.id) };
}

/**
 * Registers a completed MP4 for a job, copies it into MEDIA_DIR, and marks READY_LOCAL.
 * When autoPublish is true (default), pushes the same video to 1 MIJ account each on TikTok, YouTube, and Instagram.
 */
export async function completeClaudeVideoJob(jobId, sourceMp4Path, { captionText, hashtags, autoPublish = false } = {}) {
  const job = claudeVideoDb.prepare('SELECT * FROM cv_jobs WHERE id = ?').get(Number(jobId));
  if (!job) throw new Error(`Job #${jobId} tidak ditemukan.`);
  if (!fs.existsSync(sourceMp4Path)) {
    throw new Error(`File MP4 tidak ditemukan: ${sourceMp4Path}`);
  }

  fs.mkdirSync(MEDIA_DIR, { recursive: true });
  const fileName = `claude_3d_${job.id}.mp4`;
  const destPath = path.join(MEDIA_DIR, fileName);
  try {
    await postProcessClaudeVideoOnUtm({ job, rawMp4Path: sourceMp4Path, destMp4Path: destPath });
  } catch (err) {
    console.error(`[Claude-PostProcess] Gagal post-process Job #${job.id}, fallback copy raw MP4:`, err?.message || err);
    fs.copyFileSync(sourceMp4Path, destPath);
  }

  const meta = await probeVideo(destPath);
  const videoUrl = `${PUBLIC_BASE_URL}/media/${fileName}`;

  const nextCaption = captionText !== undefined ? String(captionText) : job.caption_text;
  const nextTags = hashtags !== undefined ? JSON.stringify(hashtags) : job.hashtags_json;

  claudeVideoDb
    .prepare(
      `UPDATE cv_jobs
       SET status = 'READY_LOCAL',
           video_path = ?,
           video_url = ?,
           caption_text = ?,
           hashtags_json = ?,
           duration_sec = ?,
           width = ?,
           height = ?,
           updated_at = datetime('now')
       WHERE id = ?`
    )
    .run(destPath, videoUrl, nextCaption, nextTags, meta.duration_sec, meta.width, meta.height, job.id);

  if (job.idea_id) {
    claudeVideoDb
      .prepare(`UPDATE cv_ideas SET status = 'DONE', updated_at = datetime('now') WHERE id = ?`)
      .run(job.idea_id);
  }

  if (autoPublish) {
    const pub = await publishClaudeVideoJob(job.id).catch((e) => ({ ok: false, error: e?.message || String(e) }));
    return pub.job || claudeVideoDb.prepare('SELECT * FROM cv_jobs WHERE id = ?').get(job.id);
  }

  return claudeVideoDb.prepare('SELECT * FROM cv_jobs WHERE id = ?').get(job.id);
}

/**
 * Scans data/claude_video/output/ for job_<id>.mp4 and registers any new renders.
 */
export async function syncCompletedClaudeVideos() {
  if (!fs.existsSync(CLAUDE_OUTPUT_DIR)) return { synced: [] };
  const files = fs.readdirSync(CLAUDE_OUTPUT_DIR);
  const synced = [];

  for (const f of files) {
    const m = /^job_(\d+)\.mp4$/i.exec(f);
    if (!m) continue;
    const jobId = Number(m[1]);
    const job = claudeVideoDb.prepare('SELECT * FROM cv_jobs WHERE id = ?').get(jobId);
    if (!job || job.status === 'READY_LOCAL' || job.status === 'PUBLISHED') continue;
    const fullPath = path.join(CLAUDE_OUTPUT_DIR, f);
    const updated = await completeClaudeVideoJob(jobId, fullPath);
    synced.push(updated);
  }

  return { synced };
}

/**
 * End-to-end automated cycle: sync completed MP4s, then generate a new idea + inbox job.
 */
export async function runOneClaudeVideoAutoCycle({ topic = '', pillar = 'auto', geminiApiKey = '' } = {}) {
  const syncRes = await syncCompletedClaudeVideos();
  const ideaRes = await generateClaudeVideoIdeas({
    count: 1,
    topic,
    pillar,
    language: 'id',
    geminiApiKey,
  });

  if (!ideaRes.items.length) {
    return { ok: false, synced: syncRes.synced, error: 'Gagal membuat ide 3D baru.' };
  }

  const idea = ideaRes.items[0];
  const job = createClaudeVideoJob({
    ideaId: idea.id,
    title: idea.title,
    scenes: idea.scenes,
    captionText: idea.caption_text,
    hashtags: idea.hashtags,
  });

  return { ok: true, synced: syncRes.synced, idea, job };
}

/**
 * Downloads a generated MP4 from a URL into output/job_<id>.mp4 and marks READY_LOCAL.
 */
export async function downloadMp4ToOutput(jobId, downloadUrl, { captionText, hashtags } = {}) {
  const job = claudeVideoDb.prepare('SELECT * FROM cv_jobs WHERE id = ?').get(Number(jobId));
  if (!job) throw new Error(`Job #${jobId} tidak ditemukan.`);
  if (!downloadUrl || !/^https?:\/\//i.test(downloadUrl)) {
    throw new Error('downloadUrl tidak valid (harus http/https).');
  }

  fs.mkdirSync(CLAUDE_OUTPUT_DIR, { recursive: true });
  const outPath = path.join(CLAUDE_OUTPUT_DIR, `job_${job.id}.mp4`);
  await execFileAsync('curl', ['-fsSL', '--max-time', '120', '-o', outPath, downloadUrl]);

  const st = fs.statSync(outPath);
  if (st.size < 10240) {
    fs.unlinkSync(outPath);
    throw new Error(`File MP4 terlalu kecil (${st.size} bytes), kemungkinan gagal download.`);
  }

  return completeClaudeVideoJob(job.id, outPath, { captionText, hashtags });
}

/**
 * Evaluates Claude's response: completes/downloads MP4 if ready, or returns a firm follow-up prompt
 * if Claude asked a question or only replied with code/text.
 */
export async function handleClaudeResponse({
  jobId,
  claudeReply = '',
  downloadUrl = '',
  captionText,
  hashtags,
} = {}) {
  const job = claudeVideoDb.prepare('SELECT * FROM cv_jobs WHERE id = ?').get(Number(jobId));
  if (!job) throw new Error(`Job #${jobId} tidak ditemukan.`);

  const expectedOut = path.join(CLAUDE_OUTPUT_DIR, `job_${job.id}.mp4`);
  if (fs.existsSync(expectedOut) && fs.statSync(expectedOut).size > 10240) {
    const completed = await completeClaudeVideoJob(job.id, expectedOut, { captionText, hashtags });
    return { ok: true, action: 'COMPLETED_FROM_LOCAL_FILE', job: completed };
  }

  if (downloadUrl) {
    const completed = await downloadMp4ToOutput(job.id, downloadUrl, { captionText, hashtags });
    return { ok: true, action: 'DOWNLOADED_AND_COMPLETED', job: completed };
  }

  const followUpPrompt = buildClaudeFollowUpPrompt({
    jobId: job.id,
    claudeReply,
    outputPath: expectedOut,
  });

  claudeVideoDb
    .prepare(
      `UPDATE cv_jobs
       SET status = 'NEEDS_FOLLOWUP',
           error_message = ?,
           updated_at = datetime('now')
       WHERE id = ?`
    )
    .run(String(claudeReply || 'Claude belum menghasilkan MP4').slice(0, 500), job.id);

  return {
    ok: true,
    action: 'AUTO_REPLY',
    followUpPrompt,
    job: claudeVideoDb.prepare('SELECT * FROM cv_jobs WHERE id = ?').get(job.id),
  };
}
