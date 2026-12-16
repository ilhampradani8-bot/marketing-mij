import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { publishToBuffer } from '../bufferClient.js';
import { CHANNELS } from '../config.js';

const BUFFER_GBP_TOKEN = (process.env.BUFFER_GBP_TOKEN || '').trim();
const MEDIA_DIR = path.resolve('data/media');
const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || 'https://marketing-mij.chainasiaconnect.co.id').replace(/\/$/, '');
import { callGeminiWithRotation } from '../video/geminiClient.js';
import { generateLongVideoIdea } from './longIdeaEngine.js';
import { generateAndPrependThumbnail } from './thumbnailGenerator.js';

const execFileAsync = promisify(execFile);
const B9_PYTHON = '/root/marketing-mij/manim_demo/.venv/bin/python';
const B9_ENGINE = '/root/marketing-mij/src/video/b9_engine.py';
const EDGE_TTS = '/root/MoneyPrinterTurbo/.venv/bin/edge-tts';

const TEMPLATES = [
  'hook_manual',
  'leak_money',
  'tangled_data',
  'marketing_funnel',
  'three_pillars',
  'growth_chart',
  'cta_brand',
];

function buildDeepFallbackChapters(topic) {
  return {
    chapters: [
      {
        template: 'hook_manual',
        keyword: 'Realita',
        narration: `Pernahkah Anda merasa tim marketing sudah bekerja keras setiap hari, iklan sudah berjalan, konten sudah rutin naik, tapi omzet bisnis terasa jalan di tempat? Hari ini kita akan membedah tuntas topik penting: ${topic}. Masalahnya sering kali bukan pada produk Anda yang kurang bagus, melainkan pada celah tersembunyi di antara minat pelanggan dan sistem eksekusi di belakang layar.`,
      },
      {
        template: 'leak_money',
        keyword: 'Bocor!',
        narration: `Mari kita hitung kebocoran yang paling sering tidak disadari pemilik perusahaan. Bayangkan ada seratus calon klien yang tertarik dan menghubungi bisnis Anda bulan ini. Jika admin terlambat membalas lima belas menit saja karena sedang melayani klien lain secara manual, lebih dari separuh calon pembeli tersebut sudah berpindah ke kompetitor. Artinya, biaya marketing yang Anda keluarkan untuk mendatangkan mereka terbuang sia-sia sebelum sempat terjadi transaksi.`,
      },
      {
        template: 'tangled_data',
        keyword: 'Terpecah',
        narration: `Kesalahan kedua yang sangat fatal adalah data pelanggan yang terpecah. Riwayat chat ada di ponsel pribadi staf, jadwal layanan dicatat di buku atau spreadsheet terpisah, dan tagihan dibuat manual satu per satu. Akibatnya, ketika ada staf yang berhalangan atau keluar, seluruh riwayat hubungan dengan pelanggan ikut hilang. Pemilik bisnis pun tidak pernah punya angka pasti tentang berapa biaya akuisisi klien dan produk mana yang paling menguntungkan.`,
      },
      {
        template: 'marketing_funnel',
        keyword: 'Funnel',
        narration: `Sekarang mari masuk ke cara berpikir yang benar dalam marketing modern. Tugas konten dan iklan sebenarnya hanya membawa orang masuk ke pintu depan. Agar mereka benar-benar menjadi pembeli, Anda butuh corong konversi atau funnel yang bekerja tanpa henti. Mulai dari edukasi singkat yang membangun kepercayaan, alat bantu atau penawaran awal yang jelas, hingga alur tindak lanjut otomatis yang menyapa calon klien pada saat mereka paling siap membeli.`,
      },
      {
        template: 'three_pillars',
        keyword: '3 Pilar',
        narration: `Untuk mengubah kerja manual perusahaan menjadi sistem yang berjalan otomatis, ada tiga pilar utama yang wajib terhubung. Pilar pertama adalah sistem booking dan pendaftaran mandiri agar pelanggan bisa memilih jadwal tanpa menunggu balasan manusia. Pilar kedua adalah alur kerja otomatis yang langsung mengirim konfirmasi, pengingat jadwal, dan invoice begitu data masuk. Pilar ketiga adalah dashboard terpusat supaya Anda sebagai pemilik bisnis bisa memantau performa tim dan arus kas secara real-time.`,
      },
      {
        template: 'growth_chart',
        keyword: 'Dampak',
        narration: `Ketika ketiga pilar ini berjalan bersama, dampaknya terasa langsung dalam hitungan minggu. Kecepatan respons bisnis Anda berubah dari hitungan jam menjadi hitungan detik, dua puluh empat jam sehari. Tidak ada lagi jadwal yang bentrok, tidak ada tagihan yang lupa dikirim, dan pelanggan merasakan pengalaman profesional sejak sentuhan pertama. Tim Anda pun terbebas dari pekerjaan mengetik ulang dan bisa fokus melayani klien bernilai tinggi.`,
      },
      {
        template: 'cta_brand',
        keyword: 'Aksi',
        narration: `Sebagai langkah awal minggu ini, cobalah audit satu proses paling berulang di perusahaan Anda, lalu petakan langkah mana yang bisa langsung diotomatiskan. Jika Anda ingin melihat contoh sistem bisnis dan website custom yang dirancang khusus untuk alur perusahaan Anda, kunjungi mijdigital.my. Terima kasih sudah menyimak pembahasan mendalam ini, semoga bermanfaat untuk pertumbuhan bisnis Anda.`,
      },
    ],
  };
}

async function planDeepLongScript({ title, hookAngle, language = 'en', geminiApiKey = '' }) {
  if (!geminiApiKey) return buildDeepFallbackChapters(title);

  const langLabel = language === 'id' ? 'Indonesian' : language === 'ms' ? 'Malay' : 'English';
  try {
    const res = await callGeminiWithRotation({
      apiKey: geminiApiKey,
      prompt: `You are a senior YouTube Long-Form educational scriptwriter for business owners and marketers.
Write an IN-DEPTH, HIGH-VALUE, UNHURRIED 5-minute educational video script in ${langLabel} for the topic:
Title: "${title}"
Hook Angle: "${hookAngle}"

STRICT REQUIREMENTS:
- Total spoken narration MUST be between 650 and 800 words (~4.5 to 5.5 minutes at a calm, natural speaking pace).
- Split into 10 to 12 logical chapters so the viewer deeply understands every concept (Hook -> Real-World Cost/Mistakes -> Core Mental Model -> 3-Step Marketing & Automation Framework -> Concrete Case Study Simulation -> Actionable Checklist -> Closing).
- Tone: calm, authoritative, insightful, practical, and easy to understand for business owners (NOT rushed, NOT generic fluff, NOT a sales pitch). Mention mijdigital.my subtly once at the very end.
- Assign each chapter one visual template from: ${TEMPLATES.join(', ')}.
- Assign each chapter a concise 2-word "keyword" (max 22 chars, e.g. "Iklan Ramai", "Closing Sepi", "Auto Booking") to be drawn on the whiteboard.

Return exact JSON:
{
  "chapters": [
    {
      "template": "hook_manual",
      "keyword": "Realita",
      "narration": "3 to 5 clear, insightful spoken sentences..."
    }
  ]
}`,
      json: true,
      temperature: 0.6,
    });

    const chapters = Array.isArray(res?.chapters)
      ? res.chapters
          .filter((c) => c?.narration && String(c.narration).trim().length > 30)
          .map((c) => ({
            template: TEMPLATES.includes(c.template) ? c.template : 'growth_chart',
            keyword: String(c.keyword || 'Insight Bisnis').trim().split(/\s+/).slice(0, 2).join(' ').slice(0, 22),
            narration: String(c.narration).trim(),
          }))
      : [];

    const totalWords = chapters.reduce((acc, c) => acc + c.narration.split(/\s+/).length, 0);
    if (chapters.length >= 6 && totalWords >= 350) {
      return { chapters };
    }
  } catch {}
  return buildDeepFallbackChapters(title);
}

const STOP_WORDS = new Set(['yang', 'dan', 'atau', 'untuk', 'dengan', 'pada', 'dari', 'dalam', 'akan', 'adalah', 'bisa', 'juga', 'tidak', 'lebih', 'sangat', 'anda', 'mereka', 'kita', 'kami', 'saat', 'agar', 'karena', 'oleh', 'secara', 'harus', 'sudah', 'belum', 'hanya', 'jika', 'namun', 'tetapi', 'maka', 'ini', 'itu', 'the', 'and', 'for', 'with', 'that', 'this', 'your']);

export function semanticFallbackForSentence(sent, fallbackKw = 'Insight Bisnis') {
  const low = String(sent || '').toLowerCase();
  const words = String(sent || '').replace(/[^a-zA-Z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length >= 3 && !STOP_WORDS.has(w.toLowerCase()));
  const kw = (words.slice(0, 2).map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join(' ') || fallbackKw).slice(0, 22);

  if (/\b(jangkauan|reach|luas|sebar|trafik|lalu lintas|penonton|iklan)\b/.test(low)) {
    return {
      keyword: kw,
      elements: [
        { type: 'stickman', mood: 'point_right', x: 0.22, y: 0.62, scale: 1.25 },
        { type: 'icon', name: 'megaphone', x: 0.44, y: 0.48, scale: 4.4, color: 'ink' },
        { type: 'diagram', name: 'network_web', x: 0.72, y: 0.54, scale: 1.15, color: 'red' },
      ],
    };
  }
  if (/\b(bocor|hilang|menguap|rugi|buang|sia-sia|stagnan|anjlok)\b/.test(low)) {
    return {
      keyword: kw,
      elements: [
        { type: 'stickman', mood: 'stressed', x: 0.26, y: 0.62, scale: 1.25 },
        { type: 'diagram', name: 'leak_hole', x: 0.64, y: 0.54, scale: 1.15, color: 'red' },
      ],
    };
  }
  if (/\b(funnel|corong|konversi|prospek|closing|pembelian|membeli)\b/.test(low)) {
    return {
      keyword: kw,
      elements: [
        { type: 'stickman', mood: 'think', x: 0.24, y: 0.62, scale: 1.25 },
        { type: 'diagram', name: 'funnel_flow', x: 0.62, y: 0.54, scale: 1.15, color: 'red' },
      ],
    };
  }
  if (/\b(audit|pilar|langkah|pertama|kedua|ketiga|tahap|urutan)\b/.test(low)) {
    return {
      keyword: kw,
      elements: [
        { type: 'stickman', mood: 'point_right', x: 0.20, y: 0.62, scale: 1.2 },
        { type: 'diagram', name: 'timeline_steps', x: 0.64, y: 0.52, scale: 1.1, color: 'red' },
      ],
    };
  }
  if (/\b(lipat|naik|omset|omzet|pendapatan|pertumbuhan|berkelanjutan|dampak)\b/.test(low)) {
    return {
      keyword: kw,
      elements: [
        { type: 'stickman', mood: 'cheer', x: 0.24, y: 0.62, scale: 1.25 },
        { type: 'diagram', name: 'compare_bars', x: 0.64, y: 0.54, scale: 1.15, color: 'red' },
      ],
    };
  }
  if (/\b(terlambat|menunggu|lambat|dingin|menit|jam|cepat|detik|respons)\b/.test(low)) {
    return {
      keyword: kw,
      elements: [
        { type: 'icon', name: 'clock-alert', x: 0.26, y: 0.50, scale: 4.8, color: 'red' },
        { type: 'arrow', from: [0.36, 0.52], to: [0.48, 0.52], color: 'ink' },
        { type: 'icon', name: 'zap', x: 0.58, y: 0.50, scale: 4.8, color: 'red' },
        { type: 'stickman', mood: 'happy', x: 0.80, y: 0.62, scale: 1.25 },
      ],
    };
  }
  if (/\b(terpecah|ponsel|spreadsheet|jadwal|bentrok|berantakan|chat|pesan)\b/.test(low)) {
    return {
      keyword: kw,
      elements: [
        { type: 'icon', name: 'smartphone', x: 0.24, y: 0.50, scale: 4.6, color: 'ink' },
        { type: 'arrow', from: [0.34, 0.52], to: [0.46, 0.52], color: 'red' },
        { type: 'icon', name: 'folder-x', x: 0.56, y: 0.50, scale: 4.8, color: 'red' },
        { type: 'stickman', mood: 'scratch', x: 0.80, y: 0.62, scale: 1.25 },
      ],
    };
  }
  if (/\b(mijdigital|kunjungi|ekosistem|panduan|otomatis|sistem|dashboard)\b/.test(low)) {
    return {
      keyword: kw,
      elements: [
        { type: 'stickman', mood: 'wave', x: 0.24, y: 0.62, scale: 1.25 },
        { type: 'icon', name: 'bot', x: 0.50, y: 0.48, scale: 5.0, color: 'red' },
        { type: 'arrow', from: [0.60, 0.50], to: [0.70, 0.50], color: 'ink' },
        { type: 'icon', name: 'shield-check', x: 0.80, y: 0.50, scale: 5.0, color: 'ink' },
      ],
    };
  }
  return {
    keyword: kw,
    elements: [
      { type: 'stickman', mood: 'think', x: 0.26, y: 0.62, scale: 1.25 },
      { type: 'icon', name: 'lightbulb', x: 0.56, y: 0.48, scale: 5.0, color: 'red' },
      { type: 'icon', name: 'target', x: 0.78, y: 0.52, scale: 4.8, color: 'ink' },
    ],
  };
}

export async function directVisualsForSentences(items, geminiApiKey = '') {
  if (!geminiApiKey || items.length === 0) {
    return items.map((it) => ({
      ...semanticFallbackForSentence(it.sentence, it.fallbackKw),
      weight: Math.max(8, it.sentence.split(/\s+/).length),
    }));
  }

  const numbered = items.map((it, idx) => `${idx}: "${it.sentence}"`).join('\n');
  try {
    const res = await callGeminiWithRotation({
      apiKey: geminiApiKey,
      prompt: `You are an expert Whiteboard Visual Director.
For EACH numbered spoken sentence below, design ONE RICH, DYNAMIC whiteboard scene (3 to 5 elements!) that LITERALLY illustrates that exact sentence!
CRITICAL RULES:
1. NEVER repeat the same layout or same primary diagram/icon twice in a row or between minute 1 and minute 4 — vary positions, elements, and compositions!
2. Use RICH whiteboard elements (NOT just 1 stickman + 1 icon!):
   - {"type":"stickman","mood":"stressed|happy|scratch|neutral|walk_away|wave|think|point_right|cheer","x":0.22,"y":0.62,"scale":1.2}
   - {"type":"person_group","count":3,"x":0.76,"y":0.62,"scale":1.0} (crowd / audience / team / customers)
   - {"type":"desk_scene","x":0.28,"y":0.68,"scale":1.0} (office desk + monitor)
   - {"type":"speech","text":"Harga?","x":0.42,"y":0.32,"scale":1.0,"color":"red"} (1-2 word speech bubble!)
   - {"type":"badge","text":"4x","x":0.82,"y":0.34,"scale":1.0,"color":"red"} (bold callout number/metric like "4x", "24/7", "5m", "0%")
   - {"type":"checklist","items":["Klik","Chat","Beli"],"x":0.68,"y":0.55,"scale":1.0} (3 short 1-word items!)
   - {"type":"diagram","name":"network_web|funnel_flow|leak_hole|compare_bars|timeline_steps","x":0.65,"y":0.54,"scale":1.1,"color":"red"}
   - {"type":"icon","name":"<lucide-icon>","x":0.50,"y":0.48,"scale":4.8,"color":"ink|red"} (ALWAYS use type "icon", NEVER "lucide"!)
   - {"type":"arrow","from":[0.35,0.52],"to":[0.48,0.52],"color":"red|ink"}
   - {"type":"box","x":0.50,"y":0.50,"w":0.22,"h":0.13,"label":"CRM","color":"ink"}
   - {"type":"chart_up","x":0.68,"y":0.55,"scale":1.0,"color":"red"}

Available Lucide icons: megaphone, shopping-cart, calendar-check, clock-alert, mail, smartphone, laptop, server, database, shield-check, trending-up, trending-down, target, rocket, users, credit-card, file-text, search, settings, zap, award, lightbulb, lock, filter, dollar-sign, building-2, globe, bot, bar-chart-2, check-circle, message-circle-warning, folder-x, workflow, layout-dashboard.

Sentences:
${numbered}

Return exact JSON:
{
  "scenes": [
    {
      "idx": 0,
      "keyword": "Iklan Ramai",
      "elements": [
        {"type": "stickman", "mood": "point_right", "x": 0.18, "y": 0.62, "scale": 1.2},
        {"type": "icon", "name": "megaphone", "x": 0.36, "y": 0.44, "scale": 4.2, "color": "red"},
        {"type": "diagram", "name": "network_web", "x": 0.62, "y": 0.52, "scale": 1.0, "color": "ink"},
        {"type": "person_group", "count": 3, "x": 0.85, "y": 0.62, "scale": 0.9}
      ]
    }
  ]
}`,
      json: true,
      temperature: 0.65,
    });

    const map = new Map();
    for (const s of res?.scenes || []) {
      if (Number.isInteger(s?.idx) && Array.isArray(s?.elements) && s.elements.length > 0) {
        map.set(s.idx, {
          keyword: String(s.keyword || 'Insight Bisnis').trim().split(/\s+/).slice(0, 2).join(' ').slice(0, 22),
          elements: s.elements,
        });
      }
    }

    return items.map((it, idx) => {
      const aiScene = map.get(idx);
      const chosen = aiScene || semanticFallbackForSentence(it.sentence, it.fallbackKw);
      return {
        keyword: chosen.keyword,
        elements: chosen.elements,
        weight: Math.max(8, it.sentence.split(/\s+/).length),
      };
    });
  } catch {
    return items.map((it) => ({
      ...semanticFallbackForSentence(it.sentence, it.fallbackKw),
      weight: Math.max(8, it.sentence.split(/\s+/).length),
    }));
  }
}

async function expandChaptersToVisualBeats(chapters, geminiApiKey = '') {
  const items = [];
  for (const ch of chapters) {
    const sentences = String(ch.narration || '')
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const list = sentences.length > 0 ? sentences : [ch.narration];
    for (const sent of list) {
      items.push({ sentence: sent, fallbackKw: ch.keyword });
    }
  }
  return directVisualsForSentences(items, geminiApiKey);
}

/**
 * Mesin Video Panjang YouTube (Terpisah dari Shorts/TikTok).
 * Menghasilkan video 16:9 Whiteboard + suara cewek natural (en-US-AvaMultilingualNeural, rate +0%).
 */
async function buildRichYouTubeDescription({ idea, chapters, geminiApiKey = '' }) {
  const chapterSummary = (chapters || [])
    .map((c, idx) => `${idx + 1}. ${c.heading || c.title || `Part ${idx + 1}`}: ${String(c.narration || '').slice(0, 140)}`)
    .join('\n');

  const prompt = `Write a rich, SEO-optimized YouTube Video Description (900-1400 characters) for this B2B video by MIJ Digital (Malaysia).

VIDEO TITLE: ${idea.title}
HOOK ANGLE: ${idea.hookAngle}
CHAPTERS COVERED:
${chapterSummary}

FORMAT (plain text, NO markdown bold **):
- Opening 2-3 punchy sentences summarizing the real operational problem and why it hurts business profit margins.
- Section "What you will learn in this breakdown:" with 4-5 clear bullet points (use •).
- Section "Who this is for:" (Malaysian & ASEAN SME founders, clinic/service owners, operations teams).
- Call to Action: "Explore custom web systems, booking engines, and workflow automation at https://mijdigital.my"
- 6-8 relevant SEO hashtags at the bottom (e.g. #BusinessAutomation #SMEMalaysia #MIJDigital #WorkflowAutomation #DigitalSystems).`;

  try {
    const text = await callGeminiWithRotation({ apiKey: geminiApiKey, prompt, json: false, temperature: 0.7 });
    if (text && text.trim().length >= 300) {
      return text.trim().slice(0, 4800);
    }
  } catch {}

  const bullets = (chapters || [])
    .slice(0, 5)
    .map((c, i) => `• ${c.heading || `Key Insight ${i + 1}`}: ${String(c.narration || '').split('. ')[0]}.`)
    .join('\n');

  return `${idea.title}\n\n${idea.hookAngle}\n\nMany growing Malaysian and ASEAN SMEs hit an invisible ceiling not because of a lack of leads, but because daily operations still depend on manual WhatsApp replies, disconnected spreadsheets, and repetitive admin work.\n\nWhat you will learn in this breakdown:\n${bullets}\n\nWho this is for:\nSME founders, operations managers, clinics, property teams, and service businesses ready to replace manual bottlenecks with reliable digital systems.\n\nExplore custom web systems, automated invoicing, and workflow engines at https://mijdigital.my\n\n#BusinessAutomation #SMEMalaysia #MIJDigital #WorkflowAutomation #ERP #DigitalSystems #Operations`;
}

export async function generateLongWhiteboardVideo({
  customTopic = '',
  pillar = 'auto',
  language = 'en',
  geminiApiKey = '',
  publishToYouTube = false,
} = {}) {
  const idea = await generateLongVideoIdea({ pillar, language, geminiApiKey, customTopic });
  const scriptData = await planDeepLongScript({
    title: idea.title,
    hookAngle: idea.hookAngle,
    language,
    geminiApiKey,
  });

  const jobId = `long-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const longDir = path.join(MEDIA_DIR, '_long_jobs', jobId);
  fs.mkdirSync(longDir, { recursive: true });

  const fullNarration = scriptData.chapters.map((c) => c.narration).join(' ... ');
  const scenes = await expandChaptersToVisualBeats(scriptData.chapters, geminiApiKey);

  const planPath = path.join(longDir, 'long_plan.json');
  const audioPath = path.join(longDir, 'long_voiceover.mp3');
  const mp4Key = `${jobId}.mp4`;
  const outputMp4Path = path.join(MEDIA_DIR, mp4Key);

  fs.writeFileSync(planPath, JSON.stringify({ idea, scenes, chapters: scriptData.chapters }, null, 2), 'utf8');

  // Natural conversational female voice (no artificial pitch distortion, natural +0% rate)
  const voice = language === 'ms' ? 'en-US-EmmaMultilingualNeural' : 'en-US-AvaMultilingualNeural';
  await execFileAsync(
    EDGE_TTS,
    ['--voice', voice, '--rate', '+0%', '--pitch', '+0Hz', '--text', fullNarration, '--write-media', audioPath],
    { maxBuffer: 10 * 1024 * 1024 }
  );

  await execFileAsync(
    B9_PYTHON,
    [B9_ENGINE, '--plan', planPath, '--audio', audioPath, '--out', outputMp4Path, '--aspect', '16:9', '--fps', '24'],
    { maxBuffer: 20 * 1024 * 1024 }
  );

  const thumbKey = `${jobId}_thumb.png`;
  const thumbOutPath = path.join(MEDIA_DIR, thumbKey);
  try {
    await generateAndPrependThumbnail({
      title: idea.title,
      videoPath: outputMp4Path,
      thumbOutPath,
      apiKey: geminiApiKey,
      holdSec: 0.6,
    });
  } catch (thumbErr) {
    console.warn('[longVideoEngine] Thumbnail prepend skipped:', thumbErr.message);
  }

  let durationSec = 0;
  try {
    const { stdout } = await execFileAsync('ffprobe', [
      '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', outputMp4Path,
    ]);
    durationSec = parseFloat(stdout.trim()) || 0;
  } catch {}

  const videoUrl = PUBLIC_BASE_URL ? `${PUBLIC_BASE_URL}/media/${mp4Key}` : `/media/${mp4Key}`;
  const watchUrl = PUBLIC_BASE_URL ? `${PUBLIC_BASE_URL}/watch/${mp4Key}` : `/watch/${mp4Key}`;
  const description = await buildRichYouTubeDescription({
    idea,
    chapters: scriptData.chapters,
    geminiApiKey,
  });

  let bufferPost = null;
  if (publishToYouTube && BUFFER_GBP_TOKEN && CHANNELS.yt_main?.enabled) {
    bufferPost = await publishToBuffer({
      token: BUFFER_GBP_TOKEN,
      channelId: CHANNELS.yt_main.channelId,
      service: 'youtube',
      posts: [description],
      mediaUrl: videoUrl,
      videoTitle: idea.title.slice(0, 95),
      youtubeType: 'regularVideo',
    });
  }

  return {
    ok: true,
    jobId,
    title: idea.title,
    description,
    chapterCount: scriptData.chapters.length,
    wordCount: fullNarration.split(/\s+/).length,
    durationSec,
    videoUrl,
    watchUrl,
    outputMp4Path,
    bufferPost,
  };
}
