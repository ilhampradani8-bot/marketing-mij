import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { buildEnergeticVoiceTrack } from '../shorts3d/energeticTts.js';
import { claudeVideoDb } from './claudeVideoDb.js';

const execFileAsync = promisify(execFile);
const BGM_PATH = '/root/.cache/huashu-motion/music/tracks/forward-drive.mp3';
const WORK_BASE = '/root/marketing-mij/data/claude_video/work';

function formatAssTime(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  const whole = Math.floor(rem);
  const cs = Math.floor((rem - whole) * 100);
  return `${h}:${String(m).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

async function getMediaDuration(filePath) {
  const { stdout } = await execFileAsync('ffprobe', [
    '-v', 'error',
    '-show_entries', 'format=duration',
    '-of', 'default=noprint_wrappers=1:nokey=1',
    filePath,
  ]);
  return Math.max(0, parseFloat(String(stdout).trim()) || 0);
}

/**
 * Clean 3D-engineering style captions: bold crisp white text with yellow keyword highlight,
 * strong black outline, NO gradient boxes, NO purple pills, NO top banner.
 */
function buildCleanAssSubtitles(timedPhrases) {
  const header = `[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Clean3D,DejaVu Sans,76,&H00FFFFFF,&H0000D7FF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,7,2,2,80,100,320,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;
  const lines = timedPhrases.map((p) => {
    const words = String(p.text || '')
      .replace(/[\r\n]+/g, ' ')
      .replace(/[{}]/g, '')
      .trim()
      .toUpperCase()
      .split(/\s+/)
      .filter(Boolean);
    if (words.length > 1) {
      const last = words.pop();
      words.push(`{\\c&H0000D7FF&}${last}{\\c&H00FFFFFF&}`);
    }
    return `Dialogue: 0,${formatAssTime(p.start)},${formatAssTime(p.end)},Clean3D,,0,0,0,,{\\fad(100,80)\\fscx92\\fscy92\\t(0,140,\\fscx103\\fscy103)\\t(140,240,\\fscx100\\fscy100)}${words.join(' ')}`;
  });
  return header + lines.join('\n') + '\n';
}

/**
 * Adds energetic TTS narration (Gemini TTS / edge-tts), ducked BGM, and clean 3D-engineering captions
 * onto Claude's raw silent 3D MP4 without any gradient overlays or UI clutter.
 */
export async function postProcessClaudeVideoOnUtm({ job, rawMp4Path, destMp4Path }) {
  const workDir = path.join(WORK_BASE, `job_${job.id}`);
  fs.mkdirSync(workDir, { recursive: true });
  fs.mkdirSync(path.dirname(destMp4Path), { recursive: true });

  let rawScenes = [];
  if (job.idea_id) {
    const idea = claudeVideoDb.prepare('SELECT script_json FROM cv_ideas WHERE id = ?').get(job.idea_id);
    if (idea?.script_json) {
      try {
        const parsed = JSON.parse(idea.script_json);
        if (Array.isArray(parsed.scenes)) rawScenes = parsed.scenes;
      } catch {}
    }
  }

  if (rawScenes.length === 0) {
    rawScenes = [
      {
        narration: job.caption_text || job.title || 'Simak penjelasan lengkapnya sekarang.',
        text: String(job.title || 'TIPS HARI INI').toUpperCase(),
      },
    ];
  }

  const ttsScenes = rawScenes.map((s, idx) => ({
    id: idx + 1,
    narration: String(s.narration || s.text || '').trim(),
  }));

  const voMp3Path = path.join(workDir, 'vo_energetic.mp3');
  const ttsRes = await buildEnergeticVoiceTrack({
    scenes: ttsScenes,
    workDir,
    publicMp3Path: voMp3Path,
    audioRelPath: 'vo_energetic.mp3',
    language: 'id',
    voiceName: 'Puck',
    pauseSceneSec: 0.15,
  });

  const rawDur = (await getMediaDuration(rawMp4Path)) || 27;
  const voDur = Number(ttsRes?.voiceJson?.duration || 0) || rawDur;
  // If voiceover is longer than raw video, gently stretch video PTS so narration never gets cut off
  const ptsFactor = voDur + 0.4 > rawDur ? (voDur + 0.4) / rawDur : 1;
  const durSec = Math.max(rawDur, voDur + 0.4);

  const timedPhrases = rawScenes.map((sc, idx) => {
    const vScene = ttsRes?.voiceJson?.scenes?.[idx];
    const start = vScene ? vScene.start : (idx * durSec) / rawScenes.length;
    const end = vScene ? vScene.end + 0.15 : ((idx + 1) * durSec) / rawScenes.length;
    return {
      start,
      end: Math.min(durSec, end),
      text: sc.text || sc.narration?.split(/\s+/).slice(0, 3).join(' ') || '',
    };
  });

  const assPath = path.join(workDir, 'clean_captions.ass');
  fs.writeFileSync(assPath, buildCleanAssSubtitles(timedPhrases), 'utf8');

  const vFilter = `[0:v]setpts=${ptsFactor.toFixed(4)}*PTS,scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,ass=${assPath.replace(/:/g, '\\:')}[vout]`;
  const hasBgm = fs.existsSync(BGM_PATH);
  const args = ['-y', '-i', rawMp4Path, '-i', voMp3Path];
  if (hasBgm) {
    args.push('-stream_loop', '-1', '-i', BGM_PATH);
    args.push(
      '-filter_complex',
      `${vFilter};[1:a]aresample=44100,volume=1.8[vo];[2:a]aresample=44100,volume=0.16[bgm];[vo][bgm]amix=inputs=2:duration=first:dropout_transition=2,loudnorm=I=-14:TP=-1.0:LRA=7[aout]`,
      '-map', '[vout]',
      '-map', '[aout]'
    );
  } else {
    args.push(
      '-filter_complex',
      `${vFilter};[1:a]aresample=44100,volume=1.8,loudnorm=I=-14:TP=-1.0:LRA=7[aout]`,
      '-map', '[vout]',
      '-map', '[aout]'
    );
  }

  args.push(
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '19', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '192k',
    '-t', durSec.toFixed(2),
    '-movflags', '+faststart',
    destMp4Path
  );

  await execFileAsync('ffmpeg', args, { maxBuffer: 20 * 1024 * 1024 });
  return { destMp4Path, engine: ttsRes.usedEngine, durSec };
}
