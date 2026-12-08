import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { LEMO_LIB } from './styles.js';

const execFileAsync = promisify(execFile);

/**
 * Menjalankan mesin render resmi Lemo-Opuscar:
 * 1) node core/render/video.mjs <workDir> --fps <fps> --size <WxH> --out <workDir>/out/video.mp4
 * 2) sh core/render/mux.sh <workDir>/out/video.mp4 <workDir>/out/mix.wav <outputMp4Path> <fps> <grain>
 */
export async function verifyStillWithLemo({ workDir, timings, width = 1080, height = 1920 }) {
  const checkDir = path.join(workDir, '_check');
  fs.mkdirSync(checkDir, { recursive: true });
  const sceneTimes = (timings?.scenes || [])
    .map((s) => Number((s.startSec + Math.min(1.0, (s.durationSec || 2) * 0.5)).toFixed(2)))
    .filter((t) => Number.isFinite(t) && t >= 0);
  const times = sceneTimes.length > 0 ? sceneTimes.map(String) : ['1.5', '15.0', '35.0'];
  await execFileAsync(
    'node',
    ['core/render/still.mjs', workDir, ...times, '--out', checkDir, '--size', `${width}x${height}`],
    { cwd: LEMO_LIB, maxBuffer: 5 * 1024 * 1024 }
  );
  const firstFile = path.join(checkDir, `t_${times[0]}.jpg`);
  if (!fs.existsSync(firstFile) || fs.statSync(firstFile).size < 3000) {
    throw new Error('Hasil still.mjs terlalu kecil atau kosong');
  }
}

export async function renderWithLemo({
  workDir,
  mixWavPath,
  outputMp4Path,
  fps = 24,
  aspect = 'vertical',
  grain = 0,
}) {
  const width = aspect === 'horizontal' ? 1920 : 1080;
  const height = aspect === 'horizontal' ? 1080 : 1920;
  const size = `${width}x${height}`;
  const rawVideoPath = path.join(workDir, 'out', 'video.mp4');

  // 1. Render frame-by-frame via Lemo-Opuscar video.mjs
  await execFileAsync(
    'node',
    ['core/render/video.mjs', workDir, '--fps', String(fps), '--workers', '3', '--size', size, '--out', rawVideoPath],
    { cwd: LEMO_LIB, maxBuffer: 10 * 1024 * 1024 }
  );

  // 2. Mux + two-pass -14 LUFS loudnorm + limiter via Lemo-Opuscar mux.sh
  const muxedTmpPath = path.join(workDir, 'out', 'muxed.mp4');
  await execFileAsync(
    'sh',
    ['core/render/mux.sh', rawVideoPath, mixWavPath, muxedTmpPath, String(fps), String(grain)],
    { cwd: LEMO_LIB, maxBuffer: 10 * 1024 * 1024 }
  );

  // 3. Optimasi ukuran file untuk streaming cepat di browser/HP (~1.4 Mbps + faststart)
  await execFileAsync(
    'ffmpeg',
    [
      '-y', '-loglevel', 'error', '-i', muxedTmpPath,
      '-c:v', 'libx264', '-preset', 'fast', '-crf', '24', '-maxrate', '1400k', '-bufsize', '2800k', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart',
      outputMp4Path,
    ],
    { maxBuffer: 5 * 1024 * 1024 }
  );

  if (!fs.existsSync(outputMp4Path)) {
    throw new Error('File MP4 gagal dibuat oleh Lemo-Opuscar mux.sh.');
  }

  return { outputMp4Path, width, height, fps };
}
