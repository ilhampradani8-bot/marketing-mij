import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { getGeminiKeyPool } from './geminiClient.js';

const execFileAsync = promisify(execFile);

const VOICE_MAP = {
  id: { male: 'id-ID-ArdiNeural', female: 'id-ID-GadisNeural' },
  ms: { male: 'ms-MY-OsmanNeural', female: 'ms-MY-YasminNeural' },
  en: { male: 'en-US-AndrewMultilingualNeural', female: 'en-US-EmmaMultilingualNeural' },
};

function parseTimestampToSec(ts) {
  // Format: 00:00:01.250 or 00:01.250
  const parts = ts.trim().replace(',', '.').split(':');
  if (parts.length === 3) {
    return Number(parts[0]) * 3600 + Number(parts[1]) * 60 + Number(parts[2]);
  }
  if (parts.length === 2) {
    return Number(parts[0]) * 60 + Number(parts[1]);
  }
  return 0;
}

function formatSrtTime(sec) {
  const msTotal = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(msTotal / 3600000);
  const m = Math.floor((msTotal % 3600000) / 60000);
  const s = Math.floor((msTotal % 60000) / 1000);
  const ms = msTotal % 1000;
  const pad = (n, w = 2) => String(n).padStart(w, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
}

function parseVttCues(vttText, offsetSec = 0) {
  const cues = [];
  const blocks = vttText.split(/\r?\n\r?\n/);
  for (const block of blocks) {
    const lines = block.trim().split(/\r?\n/);
    const timeLineIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeLineIdx === -1) continue;
    const [startStr, endStr] = lines[timeLineIdx].split('-->').map((s) => s.trim().split(' ')[0]);
    const text = lines
      .slice(timeLineIdx + 1)
      .join(' ')
      .replace(/<[^>]+>/g, '')
      .trim();
    if (!text) continue;
    cues.push({
      startSec: Number((parseTimestampToSec(startStr) + offsetSec).toFixed(3)),
      endSec: Number((parseTimestampToSec(endStr) + offsetSec).toFixed(3)),
      text,
    });
  }
  return cues;
}

async function getAudioDuration(filePath) {
  const { stdout } = await execFileAsync('ffprobe', [
    '-v',
    'error',
    '-show_entries',
    'format=duration',
    '-of',
    'default=noprint_wrappers=1:nokey=1',
    filePath,
  ]);
  const dur = parseFloat(stdout.trim());
  if (!Number.isFinite(dur) || dur <= 0) {
    throw new Error(`Gagal membaca durasi audio: ${filePath}`);
  }
  return dur;
}

async function synthesizeWithGeminiTts({ text, mp3Path, apiKey, voiceName = 'Zephyr', styleHint = 'cerah, ceria, ekspresif, hangat, dan penuh energi seperti pembawa acara YouTube Shorts' }) {
  const pool = getGeminiKeyPool(apiKey);
  const payload = JSON.stringify({
    contents: [{ parts: [{ text: `Bacakan narasi berikut dengan suara yang ${styleHint}: ${text}` }] }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName },
        },
      },
    },
  });

  let inlineData = null;
  let lastErr = 'Tidak ada data audio';
  for (let i = 0; i < pool.length; i++) {
    const key = pool[i];
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(key)}`;
    const { stdout } = await execFileAsync(
      'curl',
      ['-4', '-sS', '-m', '60', '-X', 'POST', url, '-H', 'Content-Type: application/json', '-d', payload],
      { maxBuffer: 25 * 1024 * 1024 }
    );
    const data = JSON.parse(stdout);
    inlineData = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    if (inlineData?.data) break;
    lastErr = data?.error?.message || lastErr;
    if (data?.error?.code === 429 || data?.error?.code === 503) {
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  if (!inlineData?.data) {
    throw new Error(`Gemini TTS gagal: ${lastErr}`);
  }

  const pcmPath = `${mp3Path}.pcm`;
  fs.writeFileSync(pcmPath, Buffer.from(inlineData.data, 'base64'));
  await execFileAsync('ffmpeg', ['-y', '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', pcmPath, mp3Path]);
  try {
    fs.unlinkSync(pcmPath);
  } catch {}
}

/**
 * Membuat audio voiceover per scene menggunakan edge-tts (dengan fallback Gemini TTS),
 * mengukur durasi aktual, menyusun timeline sinkron (timings.json + subtitles.srt),
 * dan melakukan mixing -> out/mix.wav untuk mux.sh Lemo-Opuscar.
 */
export async function buildAudioTrack({
  script,
  workDir,
  voiceGender = 'female',
  voiceStyle = 'bright',
  gapSec = 0.35,
  tailPadSec = 0.7,
  geminiApiKey = '',
}) {
  fs.mkdirSync(workDir, { recursive: true });
  const langVoices = VOICE_MAP[script.language] || VOICE_MAP.id;
  const voice = langVoices[voiceGender] || langVoices.female;
  const edgeRate = voiceStyle === 'bright' ? '+5%' : '+3%';
  const edgePitch = '+0Hz';

  const sceneTimings = [];
  const allCues = [];
  const sceneFiles = [];
  let cursorSec = 0.25; // intro napas 0.25s

  for (let i = 0; i < script.scenes.length; i++) {
    const scene = script.scenes[i];
    const mp3Path = path.join(workDir, `scene_${scene.id}.mp3`);
    const vttPath = path.join(workDir, `scene_${scene.id}.vtt`);

    let edgeOk = false;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        await execFileAsync('edge-tts', [
          '--voice',
          voice,
          `--rate=${edgeRate}`,
          `--pitch=${edgePitch}`,
          '--text',
          scene.narration,
          '--write-media',
          mp3Path,
          '--write-subtitles',
          vttPath,
        ]);
        edgeOk = true;
        break;
      } catch (err) {
        if (attempt === 1 && geminiApiKey) {
          await synthesizeWithGeminiTts({
            text: scene.narration,
            mp3Path,
            apiKey: geminiApiKey,
            voiceName: voiceGender === 'female' ? 'Zephyr' : 'Puck',
          });
          edgeOk = true;
        }
      }
    }
    if (!edgeOk) {
      throw new Error(`TTS gagal pada scene ${scene.id}`);
    }

    const rawDur = await getAudioDuration(mp3Path);
    const padAfter = i === script.scenes.length - 1 ? tailPadSec : gapSec;
    const startSec = Number(cursorSec.toFixed(3));
    const speechEndSec = Number((cursorSec + rawDur).toFixed(3));
    const endSec = Number((cursorSec + rawDur + padAfter).toFixed(3));

    const vttContent = fs.existsSync(vttPath) ? fs.readFileSync(vttPath, 'utf8') : '';
    let cues = parseVttCues(vttContent, startSec);
    if (cues.length === 0) {
      cues = [{ startSec, endSec: speechEndSec, text: scene.narration }];
    }
    allCues.push(...cues);

    sceneTimings.push({
      id: scene.id,
      type: scene.type,
      startSec,
      speechEndSec,
      endSec,
      durationSec: Number((endSec - startSec).toFixed(3)),
      cues,
    });

    sceneFiles.push({ mp3Path, startSec, rawDur });
    cursorSec = endSec;
  }

  const totalDurationSec = Number(cursorSec.toFixed(3));

  // Gabungkan semua scene audio pada timestamp persisnya + bed ambient lembut -> out/mix.wav (untuk mux.sh Lemo-Opuscar)
  const mixWavPath = path.join(workDir, 'out', 'mix.wav');
  fs.mkdirSync(path.dirname(mixWavPath), { recursive: true });
  const filterParts = [];
  const ffmpegInputs = [];

  sceneFiles.forEach((item, idx) => {
    ffmpegInputs.push('-i', item.mp3Path);
    const delayMs = Math.round(item.startSec * 1000);
    filterParts.push(
      `[${idx}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,adelay=${delayMs}|${delayMs}[v${idx}]`
    );
  });

  const voiceLabels = sceneFiles.map((_, idx) => `[v${idx}]`).join('');
  filterParts.push(
    `${voiceLabels}amix=inputs=${sceneFiles.length}:duration=longest:dropout_transition=0:normalize=0,acompressor=threshold=-18dB:ratio=3:attack=5:release=80[voice]`
  );

  // Ambient soft warm pad (frekuensi rendah + tenang di bawah voice)
  const padInputIdx = sceneFiles.length;
  ffmpegInputs.push(
    '-f',
    'lavfi',
    '-t',
    String(totalDurationSec),
    '-i',
    'sine=frequency=110:sample_rate=48000'
  );
  ffmpegInputs.push(
    '-f',
    'lavfi',
    '-t',
    String(totalDurationSec),
    '-i',
    'sine=frequency=164.81:sample_rate=48000'
  );

  filterParts.push(
    `[${padInputIdx}:a][${padInputIdx + 1}:a]amix=inputs=2:duration=shortest,lowpass=f=320,volume=0.03,afade=t=in:st=0:d=0.8,afade=t=out:st=${Math.max(0, totalDurationSec - 1.0).toFixed(2)}:d=1.0[bgm]`
  );
  filterParts.push(`[voice][bgm]amix=inputs=2:duration=first:normalize=0[outa]`);

  await execFileAsync('ffmpeg', [
    '-y',
    ...ffmpegInputs,
    '-filter_complex',
    filterParts.join(';'),
    '-map',
    '[outa]',
    '-t',
    String(totalDurationSec),
    '-c:a',
    'pcm_s16le',
    '-ar',
    '48000',
    '-ac',
    '2',
    mixWavPath,
  ]);

  // Tulis subtitles.srt
  const srtLines = allCues.map(
    (c, idx) => `${idx + 1}\n${formatSrtTime(c.startSec)} --> ${formatSrtTime(c.endSec)}\n${c.text}\n`
  );
  const srtPath = path.join(workDir, 'subtitles.srt');
  fs.writeFileSync(srtPath, srtLines.join('\n'), 'utf8');

  const timings = {
    voice,
    totalDurationSec,
    scenes: sceneTimings,
    cues: allCues,
  };
  fs.writeFileSync(path.join(workDir, 'timings.json'), JSON.stringify(timings, null, 2), 'utf8');

  return { mixWavPath, srtPath, timings };
}
