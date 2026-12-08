import fs from 'node:fs';
import path from 'node:path';
import { callGeminiWithRotation } from './geminiClient.js';

export const LEMO_LIB = process.env.LEMO_OPUSCAR_HOME || '/root/lemo-opuscar';

/**
 * Membaca daftar semua style asli dari /root/lemo-opuscar/styles/README.md.
 */
export function listStyles() {
  const indexPath = path.join(LEMO_LIB, 'styles', 'README.md');
  if (!fs.existsSync(indexPath)) return [];
  const lines = fs.readFileSync(indexPath, 'utf8').split(/\r?\n/);
  const styles = [];
  let currentCategory = '';

  for (const line of lines) {
    if (line.startsWith('## ')) {
      currentCategory = line.replace(/^##\s+/, '').split('·')[0].trim();
      continue;
    }
    const m = line.match(/^\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*\[`([^`]+)`\]/);
    if (m) {
      styles.push({
        id: m[3].trim(),
        name: m[1].trim(),
        zhName: m[2].trim(),
        category: currentCategory,
      });
    }
  }
  return styles;
}

export function getStyle(styleId) {
  const all = listStyles();
  const found = all.find((s) => s.id === styleId) || all.find((s) => s.id === 'swiss-motion') || {
    id: styleId,
    name: styleId,
    category: 'Lemo-Opuscar',
  };
  const styleMdPath = path.join(LEMO_LIB, 'styles', found.id, 'STYLE.md');
  const demoMdPath = path.join(LEMO_LIB, 'styles', found.id, 'DEMO.md');
  const stylePrompt = fs.existsSync(styleMdPath) ? fs.readFileSync(styleMdPath, 'utf8') : '';
  const demoPrompt = fs.existsSync(demoMdPath) ? fs.readFileSync(demoMdPath, 'utf8') : '';
  return { ...found, styleMdPath, demoMdPath, stylePrompt, demoPrompt };
}

/**
 * Memilih otomatis style Lemo-Opuscar terbaik (dari 99 style) sesuai topik video.
 */
export async function pickBestStyleForTopic({ topic, geminiApiKey = '' }) {
  const all = listStyles();
  if (all.length === 0) return 'swiss-motion';
  const catalog = all.map((s) => `${s.id} (${s.category}: ${s.name})`).join('\n');
  const prompt = `Pilih SATU style Lemo-Opuscar terbaik yang paling cocok dan mudah dipahami orang awam untuk topik video berikut:
Topik: "${topic}"

Daftar Style Tersedia:
${catalog}

Aturan:
- Hindari style yang butuh image-generator eksternal jika cukup dengan diagram/grafik/3D/ilustrasi kode.
- Kembalikan JSON persis: {"styleId": "<id-style>", "reason": "<alasan singkat>"}`;

  try {
    const res = await callGeminiWithRotation({
      apiKey: geminiApiKey,
      prompt,
      json: true,
      temperature: 0.3,
      allowOllamaFallback: true,
    });
    const picked = String(res?.styleId || '').trim();
    if (all.some((s) => s.id === picked)) {
      return picked;
    }
  } catch {}
  return 'data-physical';
}
