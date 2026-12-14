import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { callGeminiWithRotation } from './geminiClient.js';
import { generateVideoCaption } from './storyPlanner.js';
import { getStyle, listStyles, pickBestStyleForTopic } from './styles.js';

const execFileAsync = promisify(execFile);
const B9_PYTHON = '/root/marketing-mij/manim_demo/.venv/bin/python';
const B9_ENGINE = '/root/marketing-mij/src/video/b9_engine.py';
const EDGE_TTS = '/root/MoneyPrinterTurbo/.venv/bin/edge-tts';

export { listStyles, getStyle, pickBestStyleForTopic };

const VALID_TEMPLATES = [
  'hook_manual',
  'leak_money',
  'tangled_data',
  'marketing_funnel',
  'three_pillars',
  'growth_chart',
  'cta_brand',
];

function pickEnergeticVoice(language = 'en', voiceGender = 'female') {
  if (language === 'id') {
    return voiceGender === 'male'
      ? { voice: 'id-ID-ArdiNeural', rate: '+2%', pitch: '+0Hz' }
      : { voice: 'en-US-AvaMultilingualNeural', rate: '+2%', pitch: '+0Hz' };
  }
  if (language === 'ms') {
    return voiceGender === 'male'
      ? { voice: 'ms-MY-OsmanNeural', rate: '+2%', pitch: '+0Hz' }
      : { voice: 'en-US-EmmaMultilingualNeural', rate: '+2%', pitch: '+0Hz' };
  }
  return voiceGender === 'male'
    ? { voice: 'en-US-AndrewMultilingualNeural', rate: '+2%', pitch: '+0Hz' }
    : { voice: 'en-US-AvaMultilingualNeural', rate: '+2%', pitch: '+0Hz' };
}

async function planWhiteboardStory({ topic, language = 'en', geminiApiKey = '' }) {
  const fallback = {
    narration:
      language === 'id'
        ? `Masih kelola ${topic} secara manual? Hati-hati, waktu tim habis dan peluang bisnis bocor setiap hari. Saatnya beralih ke sistem otomatis yang rapi dan cepat bersama MIJ Digital.`
        : `Still handling ${topic} manually? Every slow reply and scattered spreadsheet leaks real revenue every single day. Switch to a fast, automated custom business system with MIJ Digital.`,
    scenes: [
      { template: 'hook_manual', keyword: 'Manual?', weight: 1.0 },
      { template: 'leak_money', keyword: 'Leaking!', weight: 1.1 },
      { template: 'three_pillars', keyword: 'System', weight: 1.1 },
      { template: 'growth_chart', keyword: 'Automated', weight: 1.1 },
      { template: 'cta_brand', keyword: 'MIJ', weight: 0.9 },
    ],
  };

  if (!geminiApiKey) return fallback;

  try {
    const langLabel = language === 'id' ? 'Indonesian' : language === 'ms' ? 'Malay' : 'English';
    const res = await callGeminiWithRotation({
      apiKey: geminiApiKey,
      prompt: `Create a high-energy, punchy 25-32 second spoken whiteboard video script in ${langLabel} about: "${topic}".
Tone: energetic, engaging creator sharing practical business & marketing insights (never sound like a pushy ad), with a strong 3-second hook and a casual closing mentioning mijdigital.my.
Also compose 5 UNIQUE visual scenes using custom whiteboard "elements" (stickman, diagram, icon, arrow, box, chart_up) so EVERY video has fresh, never-repeated visuals!
Available stickman moods: stressed, happy, scratch, neutral, walk_away, wave, think, point_right, cheer.
Available diagrams (use {"type": "diagram", "name": "...", "x": 0.60, "y": 0.54, "scale": 1.1, "color": "red"}):
- network_web (radial reach / network / distribution / virality)
- funnel_flow (conversion funnel / leads to sales)
- leak_hole (leaking money / wasted budget / missed leads)
- compare_bars (before vs after / ROI / growth)
- timeline_steps (3-step process / workflow / roadmap)
Available Lucide icons (pick ones that match the sentence!): megaphone, shopping-cart, calendar-check, clock-alert, mail, smartphone, laptop, server, database, shield-check, trending-up, trending-down, target, rocket, users, credit-card, file-text, search, settings, zap, award, lightbulb, lock, filter, dollar-sign, building-2, globe, bot, bar-chart-2, check-circle, message-circle-warning, folder-x, workflow, layout-dashboard.
Each scene MUST have a concise 2-word "keyword" (max 20 chars) and 2 to 4 elements with normalized x,y in 0.18..0.82.
Return exact JSON:
{
  "narration": "spoken text only, no stage directions, no emojis",
  "scenes": [
    {
      "keyword": "Manual Chaos",
      "weight": 1.0,
      "elements": [
        {"type": "stickman", "mood": "stressed", "x": 0.28, "y": 0.62, "scale": 1.25},
        {"type": "icon", "name": "message-circle-warning", "x": 0.62, "y": 0.45, "scale": 4.8, "color": "red"},
        {"type": "icon", "name": "smartphone", "x": 0.76, "y": 0.62, "scale": 4.4, "color": "ink"}
      ]
    }
  ]
}`,
      json: true,
      temperature: 0.7,
    });

    const narration = String(res?.narration || '').trim();
    const scenes = Array.isArray(res?.scenes)
      ? res.scenes
          .filter((s) => Array.isArray(s?.elements) && s.elements.length > 0 || VALID_TEMPLATES.includes(s?.template))
          .map((s) => ({
            template: VALID_TEMPLATES.includes(s?.template) ? s.template : 'growth_chart',
            keyword: String(s.keyword || 'Custom System').trim().split(/\s+/).slice(0, 2).join(' ').slice(0, 22),
            weight: Number(s.weight) > 0 ? Number(s.weight) : 1.0,
            elements: Array.isArray(s?.elements) ? s.elements : undefined,
          }))
          .slice(0, 7)
      : [];

    if (narration.length >= 40 && scenes.length >= 3) {
      return { narration, scenes };
    }
  } catch {}
  return fallback;
}

/**
 * Mesin Utama Video: B9 Whiteboard Stickman Engine + Edge-TTS Energetic Voice
 * + Optimasi web streaming (+faststart) ke /root/marketing-mij/data/media/<jobId>.mp4.
 */
export async function generateAutoVideo({
  topic,
  styleId = 'b9-whiteboard-stickman',
  language = 'en',
  voiceGender = 'female',
  aspect = 'vertical',
  fps = 30,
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
  const planPath = path.join(workDir, 'b9_plan.json');
  const audioPath = path.join(workDir, 'voiceover.mp3');

  let planData = null;
  if (fs.existsSync(planPath)) {
    try {
      planData = JSON.parse(fs.readFileSync(planPath, 'utf8'));
    } catch {}
  }

  if (!fs.existsSync(outputMp4Path) || fs.statSync(outputMp4Path).size < 50000) {
    if (!planData) {
      planData = await planWhiteboardStory({ topic, language, geminiApiKey });
      fs.writeFileSync(planPath, JSON.stringify(planData, null, 2), 'utf8');
    }

    const { voice, rate, pitch } = pickEnergeticVoice(language, voiceGender);
    if (!fs.existsSync(audioPath) || fs.statSync(audioPath).size < 5000) {
      await execFileAsync(
        EDGE_TTS,
        ['--voice', voice, '--rate', rate, '--pitch', pitch, '--text', planData.narration, '--write-media', audioPath],
        { maxBuffer: 5 * 1024 * 1024 }
      );
    }

    const b9Aspect = aspect === 'horizontal' ? '16:9' : '9:16';
    await execFileAsync(
      B9_PYTHON,
      [B9_ENGINE, '--plan', planPath, '--audio', audioPath, '--out', outputMp4Path, '--aspect', b9Aspect, '--fps', String(fps)],
      { maxBuffer: 10 * 1024 * 1024 }
    );

    if (!fs.existsSync(outputMp4Path)) {
      throw new Error('File MP4 gagal dibuat oleh B9 Whiteboard Engine.');
    }
  }

  let durationSec = 30;
  try {
    const { stdout: durOut } = await execFileAsync('ffprobe', [
      '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', outputMp4Path,
    ]);
    const parsedDur = parseFloat(durOut.trim());
    if (Number.isFinite(parsedDur) && parsedDur > 0) durationSec = parsedDur;
  } catch {}

  const scriptText = String(planData?.narration || topic);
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
  const width = aspect === 'horizontal' ? 1280 : 720;
  const height = aspect === 'horizontal' ? 720 : 1280;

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
    style: { id: 'b9-whiteboard-stickman', name: 'B9 Whiteboard Stickman (Live-Sketch)', category: 'Whiteboard' },
    title: titleShort,
    caption,
    script: { title: titleShort, text: scriptText },
  };
}
