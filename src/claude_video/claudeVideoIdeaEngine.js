import { callGeminiWithRotation } from '../video/geminiClient.js';
import { claudeVideoDb, getClaudeVideoConfig } from './claudeVideoDb.js';

function tokenizeTitle(str) {
  return new Set(
    String(str || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2)
  );
}

function isDuplicateTitle(candidate, existingTitles) {
  const norm = String(candidate || '').toLowerCase().trim();
  if (!norm) return true;
  const candSet = tokenizeTitle(norm);
  for (const prev of existingTitles) {
    const pNorm = String(prev || '').toLowerCase().trim();
    if (!pNorm) continue;
    if (norm === pNorm) return true;
    const prevSet = tokenizeTitle(pNorm);
    if (candSet.size === 0 || prevSet.size === 0) continue;
    let inter = 0;
    for (const w of candSet) if (prevSet.has(w)) inter++;
    const union = candSet.size + prevSet.size - inter;
    if (union > 0 && inter / union >= 0.65) return true;
  }
  return false;
}

/**
 * Formats a structured script dynamically using cv_settings / overrides.
 */
export function formatClaude3DPrompt({
  title,
  scenes = [],
  outputPath = '/root/marketing-mij/data/claude_video/output/job_1.mp4',
  config = null,
} = {}) {
  const cfg = { ...getClaudeVideoConfig(), ...(config || {}) };
  const sceneLines = scenes
    .map((s, idx) => {
      const tag = `S${String(idx + 1).padStart(2, '0')}`;
      return `${tag}|${s.narration}\n   Visual: ${s.visual} | Kamera: ${s.camera}`;
    })
    .join('\n');

  return `${cfg.skillTag}
${cfg.extraDirectives}
${cfg.continuityRule}
Simpan hasil MP4 ke ${outputPath} (atau kirim file MP4 yang bisa diunduh), beserta caption singkat & 5 hashtag.

Judul: ${title}
${sceneLines}`;
}

/**
 * Generates a firm follow-up prompt when Claude asks questions or outputs text/code instead of MP4.
 */
export function buildClaudeFollowUpPrompt({
  jobId,
  claudeReply = '',
  outputPath = `/root/marketing-mij/data/claude_video/output/job_${jobId}.mp4`,
  config = null,
} = {}) {
  const cfg = { ...getClaudeVideoConfig(), ...(config || {}) };
  const replyLower = String(claudeReply || '').toLowerCase();
  const isQuestion = /\?|apakah|pilih|konfirmasi|mana yang|would you like|which|prefer/.test(replyLower);

  if (isQuestion) {
    return `Jangan bertanya atau meminta konfirmasi apa pun. ${cfg.extraDirectives} Simpan ke ${outputPath}.`;
  }

  return `Kamu baru memberikan teks/kode, belum file MP4. ${cfg.extraDirectives} Simpan ke ${outputPath} (atau berikan tombol Download MP4 hasilnya).`;
}

/**
 * Dynamically generates N fresh 3D Reels/TikTok ideas & prompts from cv_settings (zero static topic lists).
 */
export async function generateClaudeVideoIdeas({
  count = 1,
  topic = '',
  language = 'id',
  geminiApiKey = '',
  configOverrides = {},
} = {}) {
  const cfg = { ...getClaudeVideoConfig(), ...(configOverrides || {}) };
  const sceneCount = Math.max(3, Math.min(10, Number(cfg.sceneCount) || 7));
  const recentRows = claudeVideoDb
    .prepare('SELECT title FROM cv_ideas ORDER BY id DESC LIMIT 40')
    .all();
  const existingTitles = recentRows.map((r) => r.title);

  const created = [];
  const targetCount = Math.max(1, Math.min(5, Number(count) || 1));

  const sceneTemplate = Array.from({ length: sceneCount }, () =>
    '    { "narration": "...", "visual": "...", "camera": "...", "text": "..." }'
  ).join(',\n');

  for (let i = 0; i < targetCount; i++) {
    const prompt = `Kamu adalah sutradara & penulis naskah video 3D viral vertikal (9:16, 45-60 detik, gaya 3D realistis, cinematic, satisfying, storytelling).
Konsep utama: ${cfg.concept}
${topic ? `Topik wajib: "${topic}"` : 'Buat 1 IDE BARU YANG SEGAR, UNIK, & BIKIN PENASARAN (bukan topik lama yang sudah pernah dibuat).'}
Bahasa: ${language === 'id' ? 'Bahasa Indonesia yang seru, penasaran, cinematic, dan mengalir' : 'English'}.
Hindari judul yang mirip dengan: ${existingTitles.join(' | ') || '(belum ada)'}.

Aturan struktur (${sceneCount} scene berurutan dengan KONTINUITAS VISUAL):
- ${cfg.continuityRule}
- Scene 1: Hook ("Kalau kamu..." / "Bagaimana jika...").
- Scene 2 sampai ${sceneCount - 2}: Tahap pengerjaan bertahap di mana masalah teknis muncul lalu langsung diselesaikan satu per satu.
- Scene ${sceneCount - 1}: Final Reveal hasil akhir spektakuler di lokasi yang sama.
- Scene ${sceneCount}: Ending satisfying + pertanyaan pancing komentar.

Aturan tiap scene:
- narration: 1-2 kalimat padat (10-18 kata). SEMUA angka wajib ditulis sebagai kata (misal "sepuluh meter", bukan "10") agar cocok dengan word-timing.
- visual: perubahan bertahap pada lokasi & objek yang sama.
- camera: gerakan kamera halus (mendekat, orbit, cutaway, aerial).
- text: 2-4 kata HURUF KAPITAL singkat untuk caption layar.

Balas JSON valid SAJA:
{
  "title": "Judul What If singkat yang bikin penasaran",
  "caption_text": "Caption singkat 1-2 kalimat untuk Reels & TikTok",
  "hashtags": ["#WhatIf", "#3DAnimation", "#Satisfying", "#Arsitektur3D", "#MIJDigital"],
  "scenes": [
${sceneTemplate}
  ]
}`;

    const data = await callGeminiWithRotation({
      apiKey: geminiApiKey,
      prompt,
      json: true,
      temperature: 0.8,
    });

    if (!data?.title || !Array.isArray(data?.scenes) || data.scenes.length < 3) {
      continue;
    }
    if (!topic && isDuplicateTitle(data.title, existingTitles)) {
      continue;
    }

    existingTitles.push(data.title);
    const fullPrompt = formatClaude3DPrompt({
      title: data.title,
      scenes: data.scenes,
      config: cfg,
    });

    const hashtags = Array.isArray(data.hashtags) ? data.hashtags.slice(0, 5) : [];
    const ins = claudeVideoDb
      .prepare(
        `INSERT INTO cv_ideas (title, pillar, language, script_json, full_prompt, caption_text, hashtags_json, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'NEW')`
      )
      .run(
        data.title,
        'dynamic',
        language,
        JSON.stringify(data),
        fullPrompt,
        data.caption_text || data.title,
        JSON.stringify(hashtags)
      );

    created.push({
      id: Number(ins.lastInsertRowid),
      title: data.title,
      caption_text: data.caption_text || data.title,
      hashtags,
      scenes: data.scenes,
      full_prompt: fullPrompt,
    });
  }

  return { ok: true, count: created.length, items: created };
}
