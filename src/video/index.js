import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { callGeminiWithRotation } from './geminiClient.js';
import { generateVideoCaption } from './storyPlanner.js';
import { getStyle, listStyles, pickBestStyleForTopic } from './styles.js';

const execFileAsync = promisify(execFile);
const MPT_DIR = '/root/MoneyPrinterTurbo';
const MPT_PYTHON = path.join(MPT_DIR, '.venv', 'bin', 'python');

export { listStyles, getStyle, pickBestStyleForTopic };

const DEFAULT_B2B_TERMS = [
  'business meeting',
  'typing laptop',
  'using smartphone',
  'office team',
  'coffee shop',
  'online shopping',
  'entrepreneur working',
];

async function generateLiteralStockTerms({ topic, geminiApiKey }) {
  if (!geminiApiKey) return DEFAULT_B2B_TERMS.join(', ');
  try {
    const res = await callGeminiWithRotation({
      apiKey: geminiApiKey,
      prompt: `Given this business video topic: "${topic}"
Return 12 diverse, literal 2-word stock video search terms (for Pixabay) showing varied scenes of business owners, founders, offices, cafes, laptops, smartphones, and happy customers.
STRICT RULES:
- Use ONLY literal visual scenes that exist in stock libraries (examples: "typing laptop", "business meeting", "using smartphone", "coffee shop", "office team", "online shopping", "handshake office", "retail store", "barista serving", "founder smiling", "mobile payment", "modern office").
- NEVER use abstract tech words like "SEO", "CTA", "broken links", "digital experience", "conversion", "automation".
Return exact JSON: {"terms": ["term 1", "term 2", ...]}`,
      json: true,
      temperature: 0.5,
    });
    const list = Array.isArray(res?.terms)
      ? res.terms.map((t) => String(t).replace(/[,;\n]/g, ' ').trim()).filter(Boolean).slice(0, 12)
      : [];
    if (list.length >= 4) return list.join(', ');
  } catch {}
  return DEFAULT_B2B_TERMS.join(', ');
}

function pickDynamicPacing(topic = '', language = 'en', voiceGender = 'female') {
  if (language === 'id') return { voiceName: 'id-ID-GadisNeural-Female', voiceRate: '1.08', clipDur: '3' };
  if (language === 'ms') return { voiceName: 'ms-MY-YasminNeural-Female', voiceRate: '1.08', clipDur: '3' };

  const low = String(topic || '').toLowerCase();
  const isCalm = /\b(security|backup|protect|freedom|sleep|peace|calm|trust|subtle)\b/.test(low);
  const energeticVoices = ['en-US-AriaNeural-Female', 'en-US-AndrewMultilingualNeural-Male'];
  const calmVoices = ['en-US-EmmaMultilingualNeural-Female', 'en-US-BrianMultilingualNeural-Male'];
  const hash = [...low].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

  if (isCalm) {
    return {
      voiceName: calmVoices[hash % calmVoices.length],
      voiceRate: '1.06',
      clipDur: '3',
    };
  }
  return {
    voiceName: energeticVoices[hash % energeticVoices.length],
    voiceRate: '1.15',
    clipDur: '2',
  };
}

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
    const { voiceName, voiceRate, clipDur } = pickDynamicPacing(topic, language, voiceGender);

    const b2bScriptPrompt =
      'Write a high-energy, punchy 25-35 second spoken video script for business owners, founders, and growing companies. ' +
      'Tone: energetic, confident, upbeat, and like an authentic founder sharing free insights (NEVER sound like an ad, sales pitch, or commercial!), designed for organic reach, saves, and shares. ' +
      'Structure: (1) bold, fast 3-second hook that sparks instant curiosity, ' +
      '(2) crisp, actionable insight business owners love, (3) real example of how modern digital systems multiply speed & growth, ' +
      '(4) ultra-casual content-creator closing (e.g. "Save this for your next upgrade, or check out mijdigital.my for more." — NEVER say "buy now", "hit now", or pushy sales lines!). Use natural spoken English, short punchy sentences, concrete everyday business scenes (smiling founder on laptop, modern cafe, office collaboration, mobile payment), zero emojis.';

    const videoTermsStr = await generateLiteralStockTerms({ topic, geminiApiKey });

    const { stdout } = await execFileAsync(
      MPT_PYTHON,
      [
        'cli.py',
        '--video-subject', topic,
        '--video-terms', videoTermsStr,
        '--video-language', language === 'ms' ? 'ms' : language === 'id' ? 'id' : 'en',
        '--video-source', 'pixabay',
        '--video-aspect', mptAspect,
        '--match-materials-to-script',
        '--video-script-prompt', b2bScriptPrompt,
        '--voice-name', voiceName,
        '--voice-rate', voiceRate,
        '--bgm-type', 'random',
        '--subtitle-enabled',
        '--subtitle-display-mode', 'word_by_word',
        '--subtitle-animation', 'pop_spring',
        '--video-transition-mode', 'fade-in',
        '--video-clip-duration', clipDur,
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
