import { spawn } from 'node:child_process';

const MODEL_CHAIN = [
  'gemini-3.6-flash',
  'gemini-flash-lite-latest',
  'gemini-3.1-flash-lite',
  'gemini-4-argon',
  'gemini-4-carbon',
  'gemini-4-neon',
  'gemini-3.8-flash',
  'gemini-2.5-flash',
  'gemini-3.5-flash-lite',
];

const keyCooldowns = new Map();
let rrIndex = 0;

export function getGeminiKeyPool(extraKey = '') {
  const raw = [
    process.env.GEMINI_API_KEYS || '',
    process.env.GEMINI_API_KEY || '',
    extraKey || '',
  ]
    .join(',')
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);
  return [...new Set(raw)];
}

function pickAvailableKey(pool) {
  const now = Date.now();
  for (let i = 0; i < pool.length; i++) {
    const idx = (rrIndex + i) % pool.length;
    const key = pool[idx];
    const until = keyCooldowns.get(key) || 0;
    if (now >= until) {
      rrIndex = (idx + 1) % pool.length;
      return { key, waitMs: 0 };
    }
  }
  // Semua key sedang cooldown -> cari yang paling cepat selesai
  let soonestKey = pool[0];
  let soonestUntil = keyCooldowns.get(soonestKey) || now;
  for (const k of pool) {
    const u = keyCooldowns.get(k) || now;
    if (u < soonestUntil) {
      soonestUntil = u;
      soonestKey = k;
    }
  }
  return { key: soonestKey, waitMs: Math.min(15000, Math.max(1000, soonestUntil - now)) };
}

export function curlPostStdin(url, bodyStr, timeoutSec = 75) {
  return new Promise((resolve, reject) => {
    const proc = spawn(
      'curl',
      ['-4', '-sS', '-m', String(timeoutSec), '-X', 'POST', url, '-H', 'Content-Type: application/json', '--data-binary', '@-'],
      { stdio: ['pipe', 'pipe', 'pipe'] }
    );
    let out = '';
    let err = '';
    proc.stdout.on('data', (d) => (out += d.toString()));
    proc.stderr.on('data', (d) => (err += d.toString()));
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code !== 0) return reject(new Error(`curl exit ${code}: ${err.trim()}`));
      resolve(out);
    });
    proc.stdin.write(bodyStr);
    proc.stdin.end();
  });
}

async function callOllamaFallback(prompt, { json = true, temperature = 0.5 } = {}) {
  const payload = JSON.stringify({
    model: 'richardyoung/qwen2.5-14b-instruct-abliterated:latest',
    prompt,
    stream: false,
    format: json ? 'json' : undefined,
    options: { temperature, num_ctx: 16384, num_predict: 8192 },
  });
  const stdout = await curlPostStdin('http://127.0.0.1:11434/api/generate', payload, 180);
  const data = JSON.parse(stdout);
  const raw = data?.response || '';
  if (!raw) throw new Error('Ollama fallback mengembalikan respons kosong.');
  return json ? JSON.parse(raw) : raw;
}

/**
 * Memanggil Gemini API dengan rotasi multi-key, cooldown + wait otomatis saat 429/503,
 * fallback berantai antar model, serta fallback terakhir ke Ollama lokal.
 */
export async function callGeminiWithRotation({
  apiKey = '',
  prompt,
  json = true,
  temperature = 0.7,
  audioBase64 = '',
  audioMime = 'audio/mp3',
  allowOllamaFallback = true,
}) {
  const pool = getGeminiKeyPool(apiKey);
  if (pool.length === 0) {
    if (allowOllamaFallback) return callOllamaFallback(prompt, { json, temperature });
    throw new Error('Tidak ada GEMINI_API_KEY / GEMINI_API_KEYS yang terkonfigurasi.');
  }

  const parts = [];
  if (audioBase64) {
    parts.push({ inlineData: { mimeType: audioMime, data: audioBase64 } });
  }
  parts.push({ text: prompt });

  const generationConfig = { temperature, maxOutputTokens: 16384 };
  if (json) generationConfig.responseMimeType = 'application/json';

  const payload = JSON.stringify({
    contents: [{ role: 'user', parts }],
    generationConfig,
  });

  let lastErr = '';

  for (const model of MODEL_CHAIN) {
    // Coba setiap key di pool untuk model ini (maks 1 putaran penuh + 1 wait jika 429/503)
    const maxTries = pool.length + 1;
    for (let attempt = 0; attempt < maxTries; attempt++) {
      const { key, waitMs } = pickAvailableKey(pool);
      if (waitMs > 0) {
        await new Promise((r) => setTimeout(r, waitMs));
      }

      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`;
      try {
        const stdout = await curlPostStdin(url, payload, json ? 45 : 95);
        const data = JSON.parse(stdout);

        if (data?.error) {
          const code = Number(data.error.code || 0);
          lastErr = `Gemini ${model} (${code}): ${data.error.message || 'Error'}`;
          if (code === 429) {
            keyCooldowns.set(key, Date.now() + 30000); // 30s cooldown pada key limit
            await new Promise((r) => setTimeout(r, 1500));
            continue;
          }
          if (code === 503) {
            keyCooldowns.set(key, Date.now() + 8000);
            await new Promise((r) => setTimeout(r, 1200));
            continue;
          }
          // 404 / 400 model-specific -> langsung pindah ke model berikutnya
          break;
        }

        const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        if (!rawText) {
          lastErr = `Gemini ${model} respons kosong`;
          continue;
        }
        return json ? JSON.parse(rawText) : rawText;
      } catch (err) {
        lastErr = String(err.message || err);
        keyCooldowns.set(key, Date.now() + 5000);
        await new Promise((r) => setTimeout(r, 1000));
      }
    }
  }

  if (allowOllamaFallback) {
    return callOllamaFallback(prompt, { json, temperature });
  }
  throw new Error(lastErr || 'Semua Gemini key dan model gagal.');
}
