import fs from 'node:fs';
import path from 'node:path';
import { buildAudioTrack } from './audioEngine.js';
import { renderWithLemo, verifyStillWithLemo } from './renderer.js';
import { generateLemoFilmHtml, generateVideoCaption, generateVideoScript } from './storyPlanner.js';
import { getStyle, listStyles, pickBestStyleForTopic } from './styles.js';

export { listStyles, getStyle, pickBestStyleForTopic };

/**
 * Pipeline terpadu Lemo-Opuscar di UTM:
 * 1. Auto-pick style terbaik (jika styleId === 'auto') -> Gemini membaca STYLE.md -> script.json
 * 2. edge-tts + ffmpeg -> membuat out/mix.wav + timings.json + subtitles.srt
 * 3. Gemini membaca STYLE.md + script.json + audio (multimodal) -> menulis index.html
 * 4. Lemo-Opuscar core/render/video.mjs + core/render/mux.sh -> final .mp4 (-14 LUFS)
 */
export async function generateAutoVideo({
  topic,
  styleId = 'auto',
  language = 'en',
  voiceGender = 'female',
  aspect = 'vertical',
  fps = 24,
  grain = 0,
  sceneCount = 7,
  brand = 'MIJ Digital',
  geminiApiKey,
  mediaDir,
  publicBaseUrl = '',
  resumeJobId = '',
  onJobInit = null,
}) {
  const resolvedStyleId = !styleId || styleId === 'auto'
    ? await pickBestStyleForTopic({ topic, geminiApiKey })
    : styleId;
  const style = getStyle(resolvedStyleId);
  const jobId = resumeJobId || `vid-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const workDir = path.join(mediaDir, '_jobs', jobId);
  fs.mkdirSync(workDir, { recursive: true });
  if (typeof onJobInit === 'function') onJobInit(jobId);

  const width = aspect === 'horizontal' ? 1920 : 1080;
  const height = aspect === 'horizontal' ? 1080 : 1920;

  // Checkpoint 1: Script (skip jika script.json sudah ada & valid)
  const scriptPath = path.join(workDir, 'script.json');
  let script = null;
  if (fs.existsSync(scriptPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(scriptPath, 'utf8'));
      if (parsed?.scenes?.length) script = parsed;
    } catch {}
  }
  if (!script) {
    script = await generateVideoScript({
      topic,
      styleId: style.id,
      language,
      brand,
      sceneCount,
      geminiApiKey,
    });
    fs.writeFileSync(scriptPath, JSON.stringify(script, null, 2), 'utf8');
  }

  // Checkpoint 2: Audio & Timings (skip jika out/mix.wav & timings.json sudah ada)
  const mixWavPath = path.join(workDir, 'out', 'mix.wav');
  const timingsPath = path.join(workDir, 'timings.json');
  const srtPath = path.join(workDir, 'subtitles.srt');
  let timings = null;
  if (fs.existsSync(mixWavPath) && fs.statSync(mixWavPath).size > 10000 && fs.existsSync(timingsPath)) {
    try {
      const parsedT = JSON.parse(fs.readFileSync(timingsPath, 'utf8'));
      if (parsedT?.totalDurationSec > 0 && parsedT?.scenes?.length) timings = parsedT;
    } catch {}
  }
  if (!timings) {
    const audioOut = await buildAudioTrack({
      script,
      workDir,
      voiceGender,
      geminiApiKey,
    });
    timings = audioOut.timings;
  }

  // Checkpoint 3: HTML & Lemo Engine files (100% otonom dari API + Lemo STYLE.md/DEMO.md + still.mjs guard)
  const indexHtmlPath = path.join(workDir, 'index.html');
  for (let attempt = 0; attempt < 3; attempt++) {
    if (!fs.existsSync(indexHtmlPath)) {
      const html = await generateLemoFilmHtml({
        script,
        timings,
        style,
        width,
        height,
        geminiApiKey,
        audioPath: mixWavPath,
        showSubtitles: false,
      });
      fs.writeFileSync(indexHtmlPath, html, 'utf8');
    }
    try {
      await verifyStillWithLemo({ workDir, timings, width, height });
      break;
    } catch (err) {
      if (attempt === 2) throw err;
      try { fs.unlinkSync(indexHtmlPath); } catch {}
    }
  }

  // Checkpoint 4: Render MP4 (skip jika file final .mp4 sudah ada & valid)
  const mp4Key = `${jobId}.mp4`;
  const outputMp4Path = path.join(mediaDir, mp4Key);
  let renderInfo = { width, height, fps };
  if (!fs.existsSync(outputMp4Path) || fs.statSync(outputMp4Path).size < 100000) {
    renderInfo = await renderWithLemo({
      workDir,
      mixWavPath,
      outputMp4Path,
      fps,
      aspect,
      grain,
    });
  }

  // Checkpoint 5: Caption JSON
  const captionPath = path.join(workDir, 'caption.json');
  let caption = null;
  if (fs.existsSync(captionPath)) {
    try {
      caption = JSON.parse(fs.readFileSync(captionPath, 'utf8'));
    } catch {}
  }
  if (!caption) {
    caption = await generateVideoCaption({ topic, script, brand, geminiApiKey });
    fs.writeFileSync(captionPath, JSON.stringify(caption, null, 2), 'utf8');
  }

  const stat = fs.statSync(outputMp4Path);

  return {
    ok: true,
    jobId,
    key: mp4Key,
    videoUrl: publicBaseUrl ? `${publicBaseUrl}/media/${mp4Key}` : `/media/${mp4Key}`,
    watchUrl: publicBaseUrl ? `${publicBaseUrl}/watch/${mp4Key}` : `/watch/${mp4Key}`,
    sizeBytes: stat.size,
    durationSec: timings.totalDurationSec,
    width: renderInfo.width,
    height: renderInfo.height,
    fps: renderInfo.fps,
    style: { id: style.id, name: style.name, category: style.category },
    title: script.title,
    caption,
    script,
    srtPath,
  };
}
