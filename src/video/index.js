import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { generateVideoCaption } from './storyPlanner.js';
import { getStyle, listStyles, pickBestStyleForTopic } from './styles.js';

const execFileAsync = promisify(execFile);
const MPT_DIR = '/root/MoneyPrinterTurbo';
const MPT_PYTHON = path.join(MPT_DIR, '.venv', 'bin', 'python');

export { listStyles, getStyle, pickBestStyleForTopic };

/**
 * Mesin Utama Video: MoneyPrinterTurbo (Groq + Pixabay HD + Edge-TTS + word_by_word pop_spring)
 * + Optimasi web streaming (+faststart) ke /root/marketing-mij/data/media/<jobId>.mp4.
 */
export async function generateAutoVideo({
  topic,
  styleId = 'moneyprinter-pixabay',
  language = 'en',
  voiceGender = 'female',
  aspect = 'vertical',
  fps = 24,
  brand = 'MIJ Digital',
  geminiApiKey = '',
  mediaDir,
  publicBaseUrl = '',
  resumeJobId = '',
  onJobInit = null,
}) {
  const jobId = resumeJobId || `vid-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const workDir = path.join(mediaDir, '_jobs', jobId);
  fs.mkdirSync(workDir, { recursive: true });
  if (typeof onJobInit === 'function') onJobInit(jobId);

  const mp4Key = `${jobId}.mp4`;
  const outputMp4Path = path.join(mediaDir, mp4Key);
  const metaPath = path.join(workDir, 'mpt_result.json');

  let mptData = null;
  if (fs.existsSync(metaPath)) {
    try {
      mptData = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    } catch {}
  }

  // Checkpoint 1: Render via MoneyPrinterTurbo CLI jika .mp4 belum ada
  if (!fs.existsSync(outputMp4Path) || fs.statSync(outputMp4Path).size < 100000) {
    const mptAspect = aspect === 'horizontal' ? '16:9' : '9:16';
    const voiceName =
      language === 'id'
        ? 'id-ID-GadisNeural-Female'
        : language === 'ms'
          ? 'ms-MY-YasminNeural-Female'
          : voiceGender === 'male'
            ? 'en-US-AndrewMultilingualNeural-Male'
            : 'en-US-EmmaMultilingualNeural-Female';

    const b2bScriptPrompt =
      'Write a punchy 25-35 second spoken video script for business owners, founders, and company directors (B2B decision makers). ' +
      'Structure: (1) 3-second hook about a costly business bottleneck (lost leads, slow checkout, manual admin chaos), ' +
      '(2) real revenue/time impact for the company, (3) how a custom digital system solves it cleanly, ' +
      '(4) clear CTA to mijdigital.my. Use natural spoken English, short sentences, concrete visual scenes (office meeting, founder on laptop, retail shop, analytics dashboard), zero emojis.';

    const { stdout } = await execFileAsync(
      MPT_PYTHON,
      [
        'cli.py',
        '--video-subject', topic,
        '--video-language', language === 'ms' ? 'ms' : language === 'id' ? 'id' : 'en',
        '--video-source', 'pixabay',
        '--video-aspect', mptAspect,
        '--match-materials-to-script',
        '--video-script-prompt', b2bScriptPrompt,
        '--voice-name', voiceName,
        '--bgm-type', 'random',
        '--subtitle-enabled',
        '--subtitle-display-mode', 'word_by_word',
        '--subtitle-animation', 'pop_spring',
        '--video-transition-mode', 'shuffle',
        '--video-clip-duration', '3.5',
      ],
      { cwd: MPT_DIR, maxBuffer: 20 * 1024 * 1024 }
    );

    const jsonLine = stdout
      .split(/\r?\n/)
      .reverse()
      .find((line) => line.trim().startsWith('{') && line.includes('"task_id"'));
    if (!jsonLine) {
      throw new Error('Output JSON dari MoneyPrinterTurbo tidak ditemukan.');
    }
    mptData = JSON.parse(jsonLine);
    fs.writeFileSync(metaPath, JSON.stringify(mptData, null, 2), 'utf8');

    const rawFinalMp4 = mptData?.result?.videos?.[0];
    if (!rawFinalMp4 || !fs.existsSync(rawFinalMp4)) {
      throw new Error('File final-1.mp4 dari MoneyPrinterTurbo tidak ditemukan.');
    }

    // Optimasi streaming cepat (+faststart, maxrate 1600k)
    await execFileAsync(
      'ffmpeg',
      [
        '-y', '-loglevel', 'error', '-i', rawFinalMp4,
        '-c:v', 'libx264', '-preset', 'fast', '-crf', '23', '-maxrate', '1600k', '-bufsize', '3200k', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart',
        outputMp4Path,
      ],
      { maxBuffer: 5 * 1024 * 1024 }
    );
  }

  // Hitung durasi sebenarnya via ffprobe
  let durationSec = Number(mptData?.result?.audio_duration || 35);
  try {
    const { stdout: durOut } = await execFileAsync('ffprobe', [
      '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', outputMp4Path,
    ]);
    const parsedDur = parseFloat(durOut.trim());
    if (Number.isFinite(parsedDur) && parsedDur > 0) durationSec = parsedDur;
  } catch {}

  const scriptText = String(mptData?.result?.script || topic);
  const titleShort = topic.split('.')[0].trim().slice(0, 90);

  // Checkpoint 2: Caption SEO YouTube & TikTok
  const captionPath = path.join(workDir, 'caption.json');
  let caption = null;
  if (fs.existsSync(captionPath)) {
    try {
      caption = JSON.parse(fs.readFileSync(captionPath, 'utf8'));
    } catch {}
  }
  if (!caption) {
    try {
      caption = await generateVideoCaption({
        topic,
        script: { title: titleShort, language, scenes: [{ narration: scriptText }] },
        brand,
        geminiApiKey,
      });
    } catch {
      caption = {
        title: `${titleShort} #Shorts`,
        caption: `${scriptText.slice(0, 220)} Visit mijdigital.my!`,
        hashtags: ['#MIJDigital', '#WebDesign', '#BusinessAutomation', '#Shorts', '#TikTokBusiness'],
      };
    }
    fs.writeFileSync(captionPath, JSON.stringify(caption, null, 2), 'utf8');
  }

  const stat = fs.statSync(outputMp4Path);
  const width = aspect === 'horizontal' ? 1920 : 1080;
  const height = aspect === 'horizontal' ? 1080 : 1920;

  return {
    ok: true,
    jobId,
    key: mp4Key,
    videoUrl: publicBaseUrl ? `${publicBaseUrl}/media/${mp4Key}` : `/media/${mp4Key}`,
    watchUrl: publicBaseUrl ? `${publicBaseUrl}/watch/${mp4Key}` : `/watch/${mp4Key}`,
    sizeBytes: stat.size,
    durationSec,
    width,
    height,
    fps,
    style: { id: 'moneyprinter-pixabay', name: 'MoneyPrinterTurbo (Pixabay HD)', category: 'Stock Video' },
    title: titleShort,
    caption,
    script: { title: titleShort, text: scriptText },
  };
}
