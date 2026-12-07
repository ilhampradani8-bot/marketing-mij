import fs from 'node:fs';
import { generateAutoVideo } from '../src/video/index.js';
import { MEDIA_DIR } from '../src/db.js';

function loadEnv(envPath = '/root/marketing-mij/.env') {
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq === -1) continue;
    const k = t.slice(0, eq).trim();
    const v = t.slice(eq + 1).trim();
    if (!(k in process.env)) process.env[k] = v;
  }
}

loadEnv();

const res = await generateAutoVideo({
  topic: 'Bagaimana Arsitektur Web Modern Memproses 1 Request Dari Browser Hingga Database Dalam 50 Milidetik',
  styleId: 'assembly-line-diagram',
  language: 'id',
  voiceGender: 'male',
  aspect: 'vertical',
  fps: 24,
  grain: 1,
  sceneCount: 7,
  brand: 'MIJ Digital',
  geminiApiKey: process.env.GEMINI_API_KEY,
  mediaDir: MEDIA_DIR,
  publicBaseUrl: process.env.PUBLIC_BASE_URL || 'https://marketing-mij.chainasiaconnect.co.id',
});

console.log(JSON.stringify({
  ok: res.ok,
  key: res.key,
  watchUrl: res.watchUrl,
  videoUrl: res.videoUrl,
  durationSec: res.durationSec,
  sizeBytes: res.sizeBytes,
  title: res.title,
}, null, 2));
