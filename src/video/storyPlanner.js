import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { callGeminiWithRotation } from './geminiClient.js';
import { getStyle } from './styles.js';

/**
 * Tahap 1 Lemo-Opuscar: Menyusun alur cerita & cue sheet berdasarkan STYLE.md asli.
 */
export async function generateVideoScript({
  topic,
  styleId = 'assembly-line-diagram',
  language = 'id',
  brand = 'MIJ Digital',
  sceneCount = 7,
  geminiApiKey,
}) {
  const style = getStyle(styleId);
  const langLabel =
    language === 'ms'
      ? 'Bahasa Melayu Malaysia yang natural & profesional'
      : language === 'en'
        ? 'English (clear, punchy tech explainer)'
        : 'Bahasa Indonesia yang natural, santai-profesional, mudah dipahami';

  if (!geminiApiKey) {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi.');
  }

  const styleExcerpt = (style.stylePrompt || '').slice(0, 3500);

  const isEn = language === 'en';
  const prompt = isEn
    ? `You are an expert Video Director & Scriptwriter following the Lemo-Opuscar architecture.
Create an engaging educational short video script (around 45-55 seconds) for this topic:
- Topic: "${topic}"
- Language for Narration AND ALL On-Screen Visual Labels: 100% ENGLISH ONLY (zero Indonesian or Malay words anywhere!)
- Lemo-Opuscar Style: ${style.name} (${style.id})
- Closing Brand: ${brand}

Original Style Guide (STYLE.md):
${styleExcerpt}

Mandatory Rules (For Everyday Business Owners & Non-Technical Viewers):
1. Create exactly ${sceneCount} sequential scenes forming a clear story arc (Everyday pain hook -> Simple real-world analogy -> Step-by-step fix -> Real business result -> CTA to ${brand}).
2. ALWAYS use a **Real-World Analogy** for every technical concept (e.g., DNS = Address Book; Firewall = Security Guard; Cache = Express Counter; Database = Digital Vault; Bloated Theme = Mansion with Jammed Doors).
3. Every "narration" MUST sound like natural spoken English with contractions (*you're, don't, it's, here's*), NO stiff list formatting (*"First..., Second..., Third..."*), 16-24 words per scene, no emojis, no markdown.
4. ALL on-screen text fields — "hookTag", "tag" (2-3 uppercase English words, e.g. "ONLINE STORE", "KEY PROBLEM", "STEP ONE", "REAL RESULT"), "propLabel" (1-2 short uppercase English words max 12 chars, e.g. "0 SALES", "BLOATED", "SLOW", "CLEAN", "FAST", "SAFE", "BOOKED"), "headline" (2-3 uppercase English words, e.g. "JAMMED DOOR", "HEAVY THEME", "FAST STORE"), and "subtext" (max 8 English words) — MUST BE 100% IN ENGLISH.
5. "visualDirection" must describe 1 clear physical action with everyday objects.

Return exact JSON matching this schema:
{
  "title": "English Video Title",
  "hookTag": "BUSINESS TECH",
  "scenes": [
    {
      "id": 1,
      "type": "hook",
      "tag": "ONLINE STORE",
      "action": "customer_leave",
      "face": "uhoh",
      "propLabel": "0 SALES",
      "bgPalette": "paper",
      "narration": "Natural spoken English narration...",
      "headline": "JAMMED DOOR",
      "subtext": "Slow site turns buyers away",
      "bullets": [],
      "visualDirection": "Cartoon shopper struggling to push a jammed boutique door."
    }
  ]
}
Valid "action" values: "chat_chaos", "calendar_book", "cloud_vault", "customer_leave", "push_door", "sweep_clutter", "speed_burst", "mobile_tap", "shield_block", "flow_order", "split_compare", "four_medals", "cta_wave".
Valid "bgPalette" values: "paper", "mustard", "blue", "teal", "avocado".
Valid "face" values: "uhoh", "neutral", "smile", "happy", "proud".`
    : `Kamu adalah Video Director & Scriptwriter ahli mengikuti arsitektur Lemo-Opuscar.
Buat naskah video edukasi mendalam (durasi sekitar 45-55 detik) untuk topik berikut:
- Topik: "${topic}"
- Bahasa Narasi & Teks Layar: ${langLabel}
- Style Lemo-Opuscar: ${style.name} (${style.id})
- Brand Penutup: ${brand}

Panduan Style Asli (STYLE.md):
${styleExcerpt}

Aturan Wajib (Khusus untuk Penonton Orang Awam / Pemilik Bisnis):
1. Buat tepat ${sceneCount} scene berurutan yang membentuk alur cerita sederhana dan mudah dipahami orang awam (Hook masalah sehari-hari -> Analogi sederhana -> Proses langkah demi langkah -> Hasil nyata -> CTA ke ${brand}).
2. WAJIB pakai **Analogi Dunia Nyata** untuk setiap konsep teknis agar langsung kebayang oleh orang awam (contoh: DNS = Buku Alamat/Papan Jalan; Firewall = Satpam/Gerbang Tiket; Cache = Rak Ambil Cepat; Database = Gudang Arsip; Kompresi = Mesin Pengepak; Server Lambat = Jalan Macet/Truk Kelebihan Muatan).
3. Setiap "narration" WAJIB terdengar seperti **percakapan lisan yang santai, natural, dan mengalir** (jika English: pakai kontraksi alami seperti *you're, don't, it's, here's*, JANGAN pakai format daftar kaku seperti *"First..., Second..., Third..."*). 16-24 kata per scene, tanpa emoji, tanpa markdown.
4. "headline" & label di layar maksimal 2-4 kata yang sangat mudah dipahami orang awam (mis. "SATPAM GERBANG", "RAK AMBIL CEPAT", "GUDANG ARSIP"), dan "subtext" ringkas (maks 10 kata).
5. "visualDirection" wajib mendeskripsikan **1 aksi visual yang jelas dengan benda nyata** (mis. satpam mengangkat palang, paket meluncur di ban berjalan, mesin pengepak mengecilkan kotak, lampu hijau menyala), bukan diagram abstrak yang membingungkan.

Kembalikan JSON persis dengan skema ini:
{
  "title": "Judul Video",
  "hookTag": "EDUKASI BISNIS",
  "scenes": [
    {
      "id": 1,
      "type": "hook",
      "tag": "BADGE 2-3 KATA",
      "action": "customer_leave",
      "face": "uhoh",
      "propLabel": "0 SALES",
      "bgPalette": "paper",
      "narration": "Natural spoken narration...",
      "headline": "SHORT TITLE",
      "subtext": "Ringkas",
      "bullets": [],
      "visualDirection": "Arahan aksi"
    }
  ]
}
Nilai "action" yang valid: "chat_chaos", "calendar_book", "cloud_vault", "customer_leave", "push_door", "sweep_clutter", "speed_burst", "mobile_tap", "shield_block", "flow_order", "split_compare", "four_medals", "cta_wave".
Nilai "bgPalette" yang valid: "paper", "mustard", "blue", "teal", "avocado".
Nilai "face" yang valid: "uhoh", "neutral", "smile", "happy", "proud".`;

  const script = await callGeminiWithRotation({
    apiKey: geminiApiKey,
    prompt,
    json: true,
    temperature: 0.7,
  });
  if (!script?.scenes || !Array.isArray(script.scenes) || script.scenes.length === 0) {
    throw new Error('Format script JSON dari Gemini tidak valid.');
  }

  return {
    title: script.title || topic,
    hookTag: script.hookTag || 'TECH EXPLAINER',
    styleId: style.id,
    language,
    brand,
    scenes: script.scenes.map((s, idx) => ({
      id: idx + 1,
      type: s.type || 'point',
      tag: String(s.tag || s.headline || `STEP ${idx + 1}`).trim(),
      action: String(s.action || '').trim(),
      face: String(s.face || 'smile').trim(),
      propLabel: String(s.propLabel || '').trim(),
      bgPalette: String(s.bgPalette || '').trim(),
      narration: String(s.narration || '').replace(/[*_`#]/g, '').trim(),
      headline: String(s.headline || '').trim(),
      subtext: String(s.subtext || '').trim(),
      bullets: Array.isArray(s.bullets) ? s.bullets.slice(0, 3).map(String) : [],
      codeSnippet: s.codeSnippet ? String(s.codeSnippet) : null,
      metric: s.metric && s.metric.before && s.metric.after ? s.metric : null,
      highlightWord: s.highlightWord ? String(s.highlightWord).trim() : '',
      visualDirection: String(s.visualDirection || '').trim(),
    })),
  };
}

/**
 * Membuat judul Shorts & caption feed (deskripsi + hashtag) siap posting dari script video.
 */
export async function generateVideoCaption({ topic, script, brand = 'MIJ Digital', geminiApiKey = '' }) {
  const lang = script?.language === 'ms' ? 'Bahasa Melayu Malaysia' : script?.language === 'id' ? 'Bahasa Indonesia' : 'English';
  const prompt = `Buat caption siap posting untuk video YouTube Shorts / Reels / Feed berdasarkan naskah berikut:
- Bahasa Caption WAJIB: ${lang}
- Topik: "${topic}"
- Judul Video: "${script?.title || topic}"
- Ringkasan Narasi: ${(script?.scenes || []).map((s) => s.narration).join(' ').slice(0, 800)}
- Brand: ${brand} (mijdigital.my)

Kembalikan JSON persis:
{
  "title": "Catchy Shorts title max 75 chars + #Shorts",
  "caption": "2-3 sentences engaging caption in ${lang} for business owners + CTA to mijdigital.my",
  "hashtags": ["#WebDesign", "#BusinessWebsite", "#MIJDigital", "#Shorts"]
}`;

  try {
    const res = await callGeminiWithRotation({
      apiKey: geminiApiKey,
      prompt,
      json: true,
      temperature: 0.6,
    });
    return {
      title: String(res?.title || `${script?.title || topic} #Shorts`).slice(0, 95),
      caption: String(res?.caption || '').trim(),
      hashtags: Array.isArray(res?.hashtags) ? res.hashtags.map(String) : ['#WebsiteBisnis', '#MIJDigital', '#Shorts'],
    };
  } catch {
    return {
      title: `${(script?.title || topic).slice(0, 75)} #Shorts`,
      caption: `Pelajari kenapa kecepatan website menentukan jumlah pembeli yang bertahan. Konsultasi website custom di mijdigital.my.`,
      hashtags: ['#WebsiteBisnis', '#TipsUMKM', '#MIJDigital', '#Shorts'],
    };
  }
}

/**
 * Tahap 3 Lemo-Opuscar: AI menulis fungsi gambar Canvas 2D khusus sesuai STYLE.md asli,
 * lalu dibungkus ke dalam cangkang HTML resmi Lemo-Opuscar (window.DUR / window.render / window.READY / /core/lib.js).
 */
export async function generateLemoFilmHtml({
  script,
  timings,
  style,
  width,
  height,
  geminiApiKey,
  audioPath = '',
  showSubtitles = false,
}) {
  const stylePrompt = (style.stylePrompt || '').slice(0, 9000);
  const demoPrompt = (style.demoPrompt || '').slice(0, 10000);
  // Gabungkan data script + timings per scene agar scene.headline / scene.subtext tidak pernah undefined
  const mergedTimings = {
    ...timings,
    scenes: (timings.scenes || []).map((st, idx) => ({
      ...(script.scenes?.[idx] || {}),
      ...st,
    })),
  };
  const embeddedData = JSON.stringify({ script, timings: mergedTimings });

  let audioBase64 = '';
  if (audioPath && fs.existsSync(audioPath)) {
    // Jika file WAV terlalu besar, kirim versi MP3 ringkas atau langsung baca jika sudah MP3
    if (audioPath.endsWith('.mp3')) {
      audioBase64 = fs.readFileSync(audioPath).toString('base64');
    } else {
      const mp3Preview = `${audioPath}.preview.mp3`;
      await new Promise((resolve, reject) => {
        const p = spawn('ffmpeg', ['-y', '-i', audioPath, '-b:a', '64k', '-ac', '1', mp3Preview]);
        p.on('close', (c) => (c === 0 ? resolve() : reject(new Error(`ffmpeg mp3 preview exit ${c}`))));
        p.on('error', reject);
      });
      audioBase64 = fs.readFileSync(mp3Preview).toString('base64');
    }
  }

  const is3D = ['lowpoly-island', 'isometric-picture-book', 'crayon-world', 'glass-product'].includes(style.id);

  const prompt = is3D
    ? `You are a Creative Technologist & Three.js 3D Isometric Director for Lemo-Opuscar.
Listen to the attached AUDIO and follow SCRIPT + TIMINGS below, then write ONE JavaScript factory function named \`build3DFilm(THREE, glCanvas, octx, W, H, SCRIPT, TIMINGS, LIB)\` that returns a deterministic \`render(t)\` function for a ${width}x${height} portrait 3D film (0 .. ${timings.totalDurationSec} s).

STYLE.MD (${style.name}):
${stylePrompt}

DEMO.MD REFERENCE:
${demoPrompt || '(Flat-shaded isometric 3D diorama with orthographic camera, spring arrival animations, soft shadows, time-of-day sky transitions, and clean geometric titles.)'}

DATA (SCRIPT & TIMINGS):
${embeddedData}

MANDATORY 3D CODE RULES:
1. Inside \`build3DFilm(THREE, glCanvas, octx, W, H, SCRIPT, TIMINGS, LIB)\`:
   - Create \`const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, alpha: false, preserveDrawingBuffer: true }); renderer.setSize(W, H, false); renderer.shadowMap.enabled = true; renderer.toneMapping = THREE.ACESFilmicToneMapping;\`
   - Create an \`OrthographicCamera\` framed nicely for 9:16 portrait (\`frustum = 9.2; aspect = W / H\`), plus \`HemisphereLight\` and shadow-casting \`DirectionalLight\`.
   - Build a rich 3D world matching the topic and each scene's \`visualDirection\`: e.g. hexagonal/grid terrain tiles (\`CylinderGeometry(r, r, h, 6)\` with separate top cap to prevent z-fighting), faceted animated water/ground, 3D buildings/servers/kiosks/shields/trees with \`flatShading: true\`, and warm emissive windows/beacons.
   - Animate each 3D element's arrival deterministically using \`LIB.spring(t - arriveT, 7.5, 0.38)\` matched to \`TIMINGS.scenes[i].startSec\`, plus smooth sky/lighting mood transitions (morning -> problem dusk/dark -> solution sunlit -> glowing night) and gentle isometric camera orbit.
   - Draw clean floating 2D typography on \`octx\` directly over the sky gradient (top zone \`y=120..280\`: tracked kicker tag, bold \`70px\` title with soft drop shadow, \`30px\` subtext, plus a clean pill CTA \`mijdigital.my\` on the final scene). **NEVER draw a dark rectangular box/card behind the top title** (avoid PowerPoint/presentation header boxes!).
2. NEVER use \`Date.now()\`, \`Math.random()\`, or Unicode emojis in \`fillText\`.
3. DO NOT draw any bottom narration subtitles. All on-screen text MUST be **${script.language === 'en' ? '100% ENGLISH ONLY' : script.language}** and never print \`undefined\`.
4. Return ONLY the JavaScript function \`function build3DFilm(THREE, glCanvas, octx, W, H, SCRIPT, TIMINGS, LIB) { ... return (t) => { ... }; }\` (with any helper functions inside). NO markdown fences, NO HTML tags.`
    : `Kamu adalah Creative Technologist & Canvas 2D Director ahli untuk Lemo-Opuscar.
Dengarkan FILE AUDIO terlampir bersama naskah & TIMINGS di bawah ini, lalu tulis SATU fungsi JavaScript bernama \`renderFilm(ctx, t, W, H, SCRIPT, TIMINGS, LIB)\` untuk menggambar film ukuran ${width}x${height} px pada waktu \`t\` (detik, 0 s/d ${timings.totalDurationSec}) yang 100% mengikuti standar visual Lemo-Opuscar asli!

ATURAN VISUAL STYLE.MD (${style.name}):
${stylePrompt}

REFERENSI DEMO ASLI LEMO-OPUSCAR (DEMO.md — ikuti kualitas ilustrasi, tekstur, palet, bayangan, tipografi, dan gerakan kamera ini, JANGAN cuma menggambar kotak/lingkaran polos!):
${demoPrompt || '(Gunakan ilustrasi multi-layer yang kaya, tekstur kertas/grid, bayangan, dan tipografi poster yang kuat)'}

DATA FILM & TIMELINE AUDIO:
${embeddedData}

ATURAN KODE MUTLAK:
1. ${showSubtitles ? '`LIB` berisi helper Lemo-Opuscar dari `/core/lib.js` (`clamp`, `lerp`, `seg`, `ss`, `eio`, `eo`, `spring`, `env`, `mulberry`, `hash`, `vnoise`) PLUS helper `LIB.drawWorkTicketSubtitle(ctx, cueText, stationNum, W, H)`.' : '`LIB` berisi helper Lemo-Opuscar dari `/core/lib.js` (`clamp`, `lerp`, `seg`, `ss`, `eio`, `eo`, `spring`, `env`, `mulberry`, `hash`, `vnoise`).'}
2. DILARANG pakai \`Date.now()\`, \`Math.random()\`, atau state global antar frame. Semua animasi harus murni deterministik dari \`t\` dan helper \`LIB\`.
3. Temukan scene aktif dari \`TIMINGS.scenes\` (\`t >= s.startSec && t < s.endSec\`), hitung \`localT = t - s.startSec\` dan \`prog = LIB.clamp(localT / s.durationSec, 0, 1)\`.
4. **KUALITAS VISUAL WAJIB SETARA DEMO LEMO-OPUSCAR & FULL-SCALE VERTIKAL (${width}x${height})**:
   - DILARANG menggambar objek kecil (< 200px) di tengah ruang kosong! Di layar vertikal \`1080x1920\`:
     * **Zona Header (\`y = 70..320\`)**: Pill tag + Headline BESAR (\`68-84px\`) + subtext jelas (\`30-34px\`).
     * **Zona Ilustrasi Utama (\`y = 360..1540\`)**: Gambar utama, karakter, mesin, atau diagram WAJIB berukuran BESAR memenuhi layar (**lebar minimal \`720-920 px\`, tinggi minimal \`850-1100 px\`**). Jika mengadaptasi ukuran dari \`DEMO.md\` (yang 1920x1080), **skalakan/perbesar (\`ctx.scale(2.2, 2.2)\` atau pakai proporsi \`W * 0.75\`)** agar memenuhi panggung!
     * **Zona Footer Visual (\`y = 1560..1780\`)**: Kartu callout / indikator progres / metrik 2-4 kata yang tebal agar bagian bawah tetap seimbang (bukan ruang kosong).
   - Setiap scene WAJIB memiliki **fungsi gambar adegan kustom** sesuai \`activeScene.visualDirection\` dengan latar bertekstur, multi-layer objek/karakter/ikon detail, bayangan keras/offset atau glow sesuai \`STYLE.md\`, animasi masuk-keluar (\`LIB.spring\`, \`LIB.eo\`, \`LIB.seg\`), serta transisi halus antar scene.
   - Semua teks di layar (badge, headline, label objek) WAJIB dalam **${script.language === 'en' ? '100% ENGLISH ONLY' : script.language}** menggunakan \`String(val || '')\`, di-clamp di dalam margin aman \`[48 .. W-48]\`, dan tidak pernah mencetak \`undefined\`. DILARANG keras memakai emoji Unicode (seperti 🔍, 🚀, ✅) di dalam \`fillText\` karena akan menjadi kotak \`▯\` di Linux — gambar ikon vektor atau teks biasa saja.
5. ${showSubtitles ? `WAJIB gunakan \`LIB.drawWorkTicketSubtitle(ctx, activeCueText, activeScene.id, W, H)\` di akhir \`renderFilm\` untuk menggambar subtitle.` : `DILARANG keras menggambar subtitle, caption narasi, atau kotak teks percakapan di bagian bawah layar (fokus 100% pada visual & tipografi headline/label adegan).`}
6. Tulis kode lengkap & kaya detail visual (300-600 baris jika perlu) agar tiap adegan benar-benar hidup dan bervariasi.
7. Kembalikan HANYA kode JavaScript fungsi \`function renderFilm(ctx, t, W, H, SCRIPT, TIMINGS, LIB) { ... }\` (boleh disertai helper function di dalamnya atau di atasnya). TANPA markdown \`\`\`js, TANPA tag HTML.`;

  let jsCode = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await callGeminiWithRotation({
      apiKey: geminiApiKey,
      prompt,
      json: false,
      temperature: attempt === 0 ? 0.35 : 0.2,
      audioBase64,
      audioMime: 'audio/mp3',
    });

    jsCode = raw
      .trim()
      .replace(/^```[a-zA-Z]*\r?\n/, '')
      .replace(/\r?\n```$/, '')
      .trim();

    if (!jsCode.includes(is3D ? 'build3DFilm' : 'renderFilm')) {
      if (attempt === 1) throw new Error(`Kode JS dari AI tidak berisi fungsi ${is3D ? 'build3DFilm' : 'renderFilm'}.`);
      continue;
    }
    try {
      new Function(jsCode);
      break;
    } catch (syntaxErr) {
      if (attempt === 1) {
        throw new Error(`Syntax error pada kode renderFilm dari AI: ${syntaxErr.message}`);
      }
    }
  }

  if (is3D) {
    return `<!DOCTYPE html>
<html lang="${script.language || 'en'}">
<head>
<meta charset="utf-8" />
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${width}px; height: ${height}px; overflow: hidden; background: #121629; }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  #overlay { pointer-events: none; }
</style>
</head>
<body>
<canvas id="gl" width="${width}" height="${height}"></canvas>
<canvas id="overlay" width="${width}" height="${height}"></canvas>
<script type="module">
import * as THREE from '/node_modules/three/build/three.module.js';
import * as LIB from '/core/lib.js';

const DATA = ${embeddedData};
const SCRIPT = DATA.script;
const TIMINGS = DATA.timings;
const glCanvas = document.getElementById('gl');
const octx = document.getElementById('overlay').getContext('2d');
const W = ${width};
const H = ${height};

${jsCode}

const _render3D = build3DFilm(THREE, glCanvas, octx, W, H, SCRIPT, TIMINGS, LIB);
window.DUR = ${timings.totalDurationSec};
window.render = (t) => {
  _render3D(t);
};
window.render(0);
window.READY = true;
</script>
</body>
</html>`;
  }

  return `<!DOCTYPE html>
<html lang="${script.language || 'id'}">
<head>
<meta charset="utf-8" />
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${width}px; height: ${height}px; overflow: hidden; background: #000; }
  canvas { display: block; width: 100%; height: 100%; }
</style>
</head>
<body>
<canvas id="c" width="${width}" height="${height}"></canvas>
<script type="module">
import * as CORE_LIB from '/core/lib.js';

function drawWorkTicketSubtitle(ctx, text, stationNum, W, H) {
  const clean = String(text || '').trim();
  if (!clean) return;
  ctx.save();
  const marginX = 48;
  const maxBoxW = W - marginX * 2;
  const stubW = 68;
  const padX = 22;
  const padY = 16;
  const fontSize = W < 1200 ? 28 : 26;
  const lineH = Math.round(fontSize * 1.32);
  ctx.font = '700 ' + fontSize + 'px system-ui, -apple-system, sans-serif';

  const maxTextW = maxBoxW - stubW - padX * 2;
  const words = clean.split(/\\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? cur + ' ' + w : w;
    if (ctx.measureText(test).width > maxTextW && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  const shown = lines.slice(0, 3);

  let widest = 0;
  for (const l of shown) widest = Math.max(widest, ctx.measureText(l).width);
  const boxW = Math.min(maxBoxW, Math.max(260, stubW + padX * 2 + Math.ceil(widest)));
  const boxH = padY * 2 + shown.length * lineH;
  const x = Math.round((W - boxW) / 2);
  const y = H - boxH - 44;

  // Holmes flat offset shadow
  ctx.fillStyle = 'rgba(29, 32, 48, 0.35)';
  ctx.fillRect(x + 6, y + 6, boxW, boxH);

  // Cream ticket body
  ctx.fillStyle = '#FBF7EE';
  ctx.fillRect(x, y, boxW, boxH);

  // Station stub on left
  ctx.fillStyle = '#F3B23A';
  ctx.fillRect(x, y, stubW, boxH);

  // Ink frame & divider
  ctx.strokeStyle = '#1D2030';
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, boxW, boxH);
  ctx.beginPath();
  ctx.moveTo(x + stubW, y);
  ctx.lineTo(x + stubW, y + boxH);
  ctx.stroke();

  // Station number
  ctx.fillStyle = '#1D2030';
  ctx.font = '900 26px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(stationNum || 1).padStart(2, '0'), x + stubW / 2, y + boxH / 2);

  // Subtitle text clamped strictly inside ticket
  ctx.font = '700 ' + fontSize + 'px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  shown.forEach((line, idx) => {
    ctx.fillText(line, x + stubW + padX, y + padY + idx * lineH, maxTextW);
  });
  ctx.restore();
}

const LIB = { ...CORE_LIB, drawWorkTicketSubtitle: ${showSubtitles ? 'drawWorkTicketSubtitle' : '() => {}'} };

const DATA = ${embeddedData};
const SCRIPT = DATA.script;
const TIMINGS = DATA.timings;
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const W = ${width};
const H = ${height};

${jsCode}

window.DUR = ${timings.totalDurationSec};
window.render = (t) => {
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  renderFilm(ctx, t, W, H, SCRIPT, TIMINGS, LIB);
  ctx.restore();
};
window.render(0);
window.READY = true;
</script>
</body>
</html>`;
}
