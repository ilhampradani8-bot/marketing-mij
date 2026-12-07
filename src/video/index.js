import fs from 'node:fs';
import path from 'node:path';
import { buildAudioTrack } from './audioEngine.js';
import { writeLemoAssemblyLineProject } from './assemblyLineTemplate.js';
import { writeLemoMidcenturyProject } from './midcenturyTemplate.js';
import { renderWithLemo } from './renderer.js';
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
}) {
  const resolvedStyleId = !styleId || styleId === 'auto'
    ? 'midcentury-toon'
    : styleId;
  const style = getStyle(resolvedStyleId);
  const jobId = `vid-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const workDir = path.join(mediaDir, '_jobs', jobId);
  fs.mkdirSync(workDir, { recursive: true });

  const width = aspect === 'horizontal' ? 1920 : 1080;
  const height = aspect === 'horizontal' ? 1080 : 1920;

  // 1. Alur cerita & storyboard berdasarkan STYLE.md asli
  const script = await generateVideoScript({
    topic,
    styleId: style.id,
    language,
    brand,
    sceneCount,
    geminiApiKey,
  });
  fs.writeFileSync(path.join(workDir, 'script.json'), JSON.stringify(script, null, 2), 'utf8');

  // 2. Audio voiceover + BGM + timestamp sinkron -> out/mix.wav
  const { mixWavPath, srtPath, timings } = await buildAudioTrack({
    script,
    workDir,
    voiceGender,
    geminiApiKey,
  });

  // 3. Gunakan engine asli Lemo (midcentury-toon atau assembly-line-diagram) — tidak ada lagi kotak statis
  if (style.id === 'assembly-line-diagram') {
    writeLemoAssemblyLineProject({ workDir, script, timings, width, height });
  } else {
    writeLemoMidcenturyProject({ workDir, script, timings, width, height });
  }

  // 4. Render & Mux menggunakan core/render/video.mjs + core/render/mux.sh milik Lemo-Opuscar
  const mp4Key = `${jobId}.mp4`;
  const outputMp4Path = path.join(mediaDir, mp4Key);
  const [renderInfo, caption] = await Promise.all([
    renderWithLemo({
      workDir,
      mixWavPath,
      outputMp4Path,
      fps,
      aspect,
      grain,
    }),
    generateVideoCaption({ topic, script, brand, geminiApiKey }),
  ]);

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
