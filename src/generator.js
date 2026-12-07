import { getRealtimeSEOContext } from './seoRealtime.js';

const MAX_SEGMENT_CHARS = 280;

function trimPost(text) {
  const clean = String(text || '').trim();
  if (clean.length <= MAX_SEGMENT_CHARS) return clean;
  return clean.slice(0, MAX_SEGMENT_CHARS - 3).trim() + '...';
}

function cleanTopicTag(tag, fallback) {
  const clean = String(tag || '').replace(/^#/, '').trim();
  return clean ? clean.slice(0, 40) : fallback;
}

async function callGeminiRaw(apiKey, prompt) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.7,
        responseMimeType: 'application/json',
      },
    }),
  });
  if (!res.ok) {
    throw new Error(`Gemini HTTP ${res.status}`);
  }
  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  return JSON.parse(rawText);
}

async function callGeminiThread(apiKey, prompt, fallbackTopic) {
  const parsed = await callGeminiRaw(apiKey, prompt);
  if (Array.isArray(parsed.posts) && parsed.posts.length === 3) {
    return {
      posts: parsed.posts.map(trimPost),
      topicTag: cleanTopicTag(parsed.topic, fallbackTopic),
    };
  }
  throw new Error('Invalid Gemini JSON format (expected 3-part thread)');
}

/**
 * STAGE 1: AI plans daily titles and themes (2/day) before writing threads,
 * avoiding repeats from recent posts and using real-time Malaysia SEO keywords.
 */
export async function planDailyThemes({ recentTitles = [], seoContext = {}, count = 2, fallbackTopics = [], focusArea = 'business' }, geminiApiKey = '') {
  const isDesign = focusArea === 'design';
  const kws = (seoContext.keywords || []).slice(0, 8).join(', ') || (isDesign ? 'web design malaysia, ui ux design, custom website' : 'booking system, business automation, custom website');
  const trends = (seoContext.trendsMY || []).slice(0, 5).map((t) => t.title).join(', ') || '-';
  const historyText = recentTitles.length > 0 ? recentTitles.slice(0, 20).map((t, i) => `${i + 1}. ${t}`).join('\n') : 'No previous posts yet.';

  if (geminiApiKey) {
    try {
      const roleDesc = isDesign
        ? '"ChainAsia Connect" (@chainasiaconnect.co.id) focusing strictly on WEBSITE DESIGN, UI/UX, page speed, mobile responsiveness, and landing page conversion'
        : '"Nota Bisnes" (@notabisnis_mij) focusing strictly on BUSINESS OPERATIONS, workflow automation, and SME efficiency';
      const prompt = `You are the Lead Content Strategist for ${roleDesc} targeting Malaysian business owners.
TASK: Plan exactly ${count} fresh DAILY TITLES & THEMES in English before generating Threads.

MANDATORY CONSIDERATIONS:
1. AVOID REPETITION: Do not repeat or closely mirror any title/angle from the existing posts list below.
2. REAL-TIME MALAYSIA SEO DATA:
   - Live Google/Autocomplete keywords in Malaysia: [${kws}]
   - Trending topics in Malaysia today: [${trends}]
   Incorporate relevant SEO keywords naturally for Malaysian SMEs (clinics, property agents, car rentals, corporate firms).

EXISTING POSTS (DO NOT REPEAT):
${historyText}

Return exact JSON:
{"plans": [{"title": "Sharp concise English title", "theme": "Clear problem and solution angle in English", "seo_keywords": "1-2 chosen SEO keywords"}]}`;

      const parsed = await callGeminiRaw(geminiApiKey, prompt);
      if (Array.isArray(parsed.plans) && parsed.plans.length > 0) {
        return parsed.plans.slice(0, count).map((p, idx) => ({
          title: String(p.title || '').trim(),
          theme: String(p.theme || '').trim(),
          seoKeywords: String(p.seo_keywords || '').trim(),
          modCta: idx % 2 === 0 ? 'DISKUSI' : 'RUJUKAN',
        })).filter((p) => p.title && p.theme);
      }
    } catch {
      // Fallback below
    }
  }

  return fallbackTopics.slice(0, count).map((t, idx) => ({
    title: t.title,
    theme: t.angle,
    seoKeywords: (seoContext.keywords || []).slice(0, 2).join(', ') || 'business automation',
    modCta: idx % 2 === 0 ? 'DISKUSI' : 'RUJUKAN',
    topicId: t.id,
  }));
}

/**
 * Main Account (@mijdigital.my) — Official Copywriter & Brand Strategist for MIJ Digital ENT.
 * 100% English, 3-part thread (reply chain), max 280 chars per part, Post 3 points to pinned profile.
 */
export async function generateMainProjectDraft(project, geminiApiKey = '') {
  const fallbackTopic = 'Business Systems';
  const seo = await getRealtimeSEOContext('business_system', [
    `${project.client_type} system malaysia`,
    'custom website malaysia',
  ]).catch(() => ({ keywords: [] }));
  const realtimeKwText = seo.keywords.length > 0
    ? seo.keywords.slice(0, 5).join(', ')
    : 'custom website, business systems, booking system, corporate website';

  if (geminiApiKey) {
    try {
      const prompt = `You are the official Copywriter & Brand Strategist for MIJ Digital ENT (mijdigital.my), a custom web & business systems agency in Malaysia.

ACCOUNT IDENTITY & POSITIONING:
- Account: @mijdigital.my (Official Brand Authority).
- Positioning: Modern tech agency building systems from scratch (custom code / AI-assisted engineering) without bloated WordPress templates.
- Core Offerings: Personal Branding Website (RM999), Corporate Branding Website (RM4,999), Custom Business System (Custom pricing) — 1-year free maintenance, 50/50 payment.

LANGUAGE & HUMAN SEO:
- Write 100% in clean, authoritative, consultative Business English.
- Naturally weave in 1–2 real-time Malaysia SEO keywords where relevant: [${realtimeKwText}] (never sound robotic).
- No slang, no hashtags, max 1-2 professional emojis if needed.

VIRAL THREADS STRUCTURE (3-PART REPLY CHAIN, STRICT):
Write exactly 3 short posts (MAX 280 CHARACTERS EACH):
- Post 1 (Scroll-Stopper Hook, NO URL & NO CTA): Open with a sharp industry contrast or operational reality based on this project's problem. NEVER write "Read more", "Keep reading", or any CTA.
- Post 2 (Technical Proof): Briefly explain how MIJ Digital's custom code solved ${project.name} (${project.solution_summary}) for higher speed, security, and scalability over templates.
- Post 3 (Pinned Profile Reference): Close authoritatively directing readers to check the pinned post on this profile for package details, our official WhatsApp number, and website.

STRICT RULES:
1. NEVER mention the owner's personal identity or academic background.
2. NEVER promise a free calculator or automated audit tool.
3. NEVER include URLs or phone numbers directly in the text; refer readers to the pinned post on this profile in Post 3.

Project Data:
- Project Name: ${project.name}
- Client Type: ${project.client_type}
- Original Problem: ${project.problem_solved}
- Solution Built: ${project.solution_summary}
- Impact: ${project.result_metric || 'Faster, structured operations'}

Return exact JSON: {"topic": "1-3 word English Threads Topic Tag without #", "posts": ["post 1", "post 2", "post 3"]}`;
      return await callGeminiThread(geminiApiKey, prompt, fallbackTopic);
    } catch {
      // Fallback below
    }
  }

  return {
    topicTag: fallbackTopic,
    posts: [
      trimPost(
        `Slow websites and manual workflows quietly cost ${project.client_type} businesses their best clients. Relying on fragmented tools leads directly to operational bottlenecks.`
      ),
      trimPost(
        `For ${project.name}, we engineered a custom code system from scratch: ${project.solution_summary}. Zero bloated templates, faster performance, and backed by 1-year maintenance.`
      ),
      trimPost(
        `Digital infrastructure should match your growth. Check the pinned post on this profile for package details, our official WhatsApp number, and website.`
      ),
    ],
  };
}

/**
 * Main Account (@mijdigital.my) — Brand Authority post when no unpushed project is waiting.
 * Keeps Mon/Wed/Fri schedule active without waiting for manual project input.
 */
export async function generateMainAuthorityDraft(plan, geminiApiKey = '') {
  const fallbackTopic = 'Custom Web Development';
  if (geminiApiKey) {
    try {
      const prompt = `You are the official Copywriter & Brand Strategist for MIJ Digital ENT (mijdigital.my), a custom web & business systems agency in Malaysia.

ACCOUNT IDENTITY & POSITIONING:
- Account: @mijdigital.my (Official Brand Authority).
- Offerings: Personal Branding Website (RM999), Corporate Branding Website (RM4,999), Custom Business System (Custom pricing) — 1-year free maintenance, 50/50 payment.
- Topic Today: ${plan.title}
- Angle: ${plan.theme}
- Real-time Malaysia SEO Keywords: [${plan.seoKeywords || 'custom website malaysia, business system'}]

VIRAL THREADS STRUCTURE (3-PART REPLY CHAIN, STRICT):
Write exactly 3 short posts in clean, authoritative Business English (MAX 280 CHARACTERS EACH):
- Post 1 (Scroll-Stopper Hook, NO URL & NO CTA): Sharp industry insight or contrast on why custom-engineered websites/systems beat bloated templates. NEVER write "Read more".
- Post 2 (Engineering Standard): Technical explanation of speed, security, conversion, and scalability with custom code + 1-year maintenance.
- Post 3 (Pinned Profile Reference): Authoritative close directing readers to check the pinned post on this profile for package details, official WhatsApp number, and website.

STRICT RULES:
1. NEVER mention the owner's personal identity or promise free calculators.
2. NEVER put URLs or phone numbers directly in the text; refer to the pinned post in Post 3.
3. Zero hashtags.

Return exact JSON: {"topic": "1-3 word English Threads Topic Tag without #", "posts": ["post 1", "post 2", "post 3"]}`;
      return await callGeminiThread(geminiApiKey, prompt, fallbackTopic);
    } catch {
      // Fallback below
    }
  }

  return {
    topicTag: fallbackTopic,
    posts: [
      trimPost(
        `${plan.title}\n\nMost business websites fail not because of traffic, but because slow bloated templates break trust before a prospect ever enquires.`
      ),
      trimPost(
        `At MIJ Digital, every system is engineered with custom code from scratch—no heavy WordPress plugins, built for speed, security, and 1-year free maintenance.`
      ),
      trimPost(
        `Your digital infrastructure should scale with your revenue. Check the pinned post on this profile for package details, our official WhatsApp number, and website.`
      ),
    ],
  };
}

/**
 * Instagram Utama (@mijdigital2026) — Caption singkat berwibawa untuk Project + Foto.
 */
export async function generateInstagramProjectDraft(project, geminiApiKey = '') {
  if (geminiApiKey) {
    try {
      const prompt = `You are the Brand Strategist for MIJ Digital ENT (mijdigital.my) posting on Instagram (@mijdigital2026).
Write 1 authoritative Instagram caption (MAX 420 CHARACTERS) in clean Business English showcasing this project:
- Project: ${project.name} (${project.client_type})
- Problem Solved: ${project.problem_solved}
- Solution: ${project.solution_summary}
- Impact: ${project.result_metric || 'Faster, structured operations'}

Rules:
- Consultative, authoritative B2B tone ("We").
- No hashtags, no desperate sales lines, no free calculator promises.
- End by directing readers to the link in bio for package details and official WhatsApp.

Return exact JSON: {"post": "instagram caption"}`;
      const parsed = await callGeminiRaw(geminiApiKey, prompt);
      if (parsed?.post) return { posts: [String(parsed.post).trim().slice(0, 450)], topicTag: '' };
    } catch {}
  }
  return {
    posts: [
      `${project.name} (${project.client_type})\n\nWe replaced manual bottlenecks (${project.problem_solved.toLowerCase()}) with a custom-coded system: ${project.solution_summary}.\n\nBuilt for speed, security, and 1-year free maintenance. Check the link in bio for package details and WhatsApp.`,
    ],
    topicTag: '',
  };
}

/**
 * X / Twitter Utama (@mijdigital_my) — Warm-up akun baru: 1 tweet tunggal <= 250 chars, TANPA URL, TANPA hashtag.
 */
export async function generateTwitterAuthorityDraft(plan, geminiApiKey = '') {
  if (geminiApiKey) {
    try {
      const prompt = `You are the Brand Strategist for MIJ Digital (@mijdigital_my) on X (Twitter).
The X account is NEW and warming up safely.
Write 1 SINGLE standalone tweet (STRICTLY <= 240 CHARACTERS) in crisp, authoritative Business English about:
- Topic: ${plan.title}
- Angle: ${plan.theme}

STRICT ANTI-BAN RULES FOR NEW X ACCOUNT:
1. NO URLs or links (zero links!).
2. NO hashtags (#).
3. NO spammy sales CTAs ("DM us", "Buy now"). Just pure authoritative insight on custom code, website speed, or business systems.`;
      const parsed = await callGeminiRaw(geminiApiKey, `${prompt}\n\nReturn exact JSON: {"post": "single tweet text"}`);
      if (parsed?.post) {
        const clean = String(parsed.post).replace(/https?:\/\/\S+/gi, '').replace(/#\S+/g, '').trim();
        if (clean) return { posts: [clean.slice(0, 250)], topicTag: '' };
      }
    } catch {}
  }
  return {
    posts: [
      `${plan.title}. Most SMEs outgrow bloated templates fast—clean custom code gives you speed, security, and reliability from day one.`.slice(0, 250),
    ],
    topicTag: '',
  };
}

/**
 * X / Twitter Utama (@mijdigital_my) — Khusus Project + Foto (tetap <= 250 chars, tanpa URL/hashtag).
 */
export async function generateTwitterProjectDraft(project, geminiApiKey = '') {
  if (geminiApiKey) {
    try {
      const prompt = `You are the Brand Strategist for MIJ Digital (@mijdigital_my) on X (Twitter).
Write 1 SINGLE standalone tweet (STRICTLY <= 240 CHARACTERS) showcasing this custom web/system project with a unique angle (different from Threads/Facebook):
- Project: ${project.name} (${project.client_type})
- Problem: ${project.problem_solved}
- Solution: ${project.solution_summary}

STRICT ANTI-BAN RULES FOR NEW X ACCOUNT:
1. NO URLs or links (zero links!).
2. NO hashtags (#).
3. Authoritative Business English, concise proof-of-work.`;
      const parsed = await callGeminiRaw(geminiApiKey, `${prompt}\n\nReturn exact JSON: {"post": "single tweet text"}`);
      if (parsed?.post) {
        const clean = String(parsed.post).replace(/https?:\/\/\S+/gi, '').replace(/#\S+/g, '').trim();
        if (clean) return { posts: [clean.slice(0, 250)], topicTag: '' };
      }
    } catch {}
  }
  return {
    posts: [
      `Built ${project.name} for ${project.client_type}: replaced manual bottlenecks with custom-coded ${project.solution_summary}. Faster, cleaner, zero templates.`.slice(0, 250),
    ],
    topicTag: '',
  };
}

/**
 * X System (@systemmij) — Principal Systems Analyst & Lead Editor ("Business Systems Brief").
 * 3-tweet thread, STRICTLY < 270 chars per tweet, [MOD_CTA = DISKUSI | RUJUKAN (mijdigital.my/?ref=xsistem)].
 */
export async function generateXSystemBriefDraft(plan, geminiApiKey = '', modCta = 'DISKUSI') {
  const activeMode = modCta === 'RUJUKAN' ? 'RUJUKAN' : 'DISKUSI';
  if (geminiApiKey) {
    try {
      const prompt = `You are the Principal Systems Analyst and Lead Editor for "Business Systems Brief" (@systemmij), an independent editorial account on X (Twitter) dedicated to operational efficiency, workflow automation, and custom business software architecture for SMEs and enterprises in Malaysia.

IDENTITY & AUDIENCE:
- Target Readers: Clinic directors, property agency principals, fleet/rental operators, service firm founders, and SME executives in Malaysia.
- Positioning: Objective operational strategist and systems thinker—NOT a salesperson.

TONE & WRITING QUALITY:
- Crisp, executive-level English—concise, analytical, and authoritative.
- Avoid fluff, hype, slang, exclamation marks, or desperate sales clichés.
- 100% text-only, zero hashtags.

THREAD STRUCTURE (STRICTLY 3 TWEETS, UNDER 265 CHARACTERS EACH):
- Tweet 1 (The Operational Bottleneck): Specific manual operational habit (e.g., manual WhatsApp bookings, disconnected spreadsheets) and its direct cost in lost revenue, slow response time, or human error. NO URL in Tweet 1.
- Tweet 2 (The 3 Failure Points): Exactly 3 concise points using the "•" symbol detailing how that bottleneck breaks daily operations or erodes profit margins.
- Tweet 3 (Architectural Fix & Controlled CTA): 1 clear principle for resolving the bottleneck through custom software + follow [MOD_CTA = ${activeMode}]:
  * If DISKUSI: End with 1 sharp, thought-provoking question aimed at business operators (NO brand or link).
  * If RUJUKAN: End with an objective reference pointing readers to explore custom business system builds at mijdigital.my/?ref=xsistem.

STRICT GUARDRAILS:
1. NEVER mention the owner's personal identity, name, or academic background.
2. NEVER promise free calculators or automated audit tools.
3. NEVER use pushy promotional phrases ("DM us now", "Book today", "Limited slots").

Topic: ${plan.title}
Angle: ${plan.theme || plan.angle || ''}
SEO Keywords: [${plan.seoKeywords || 'business automation, booking system'}]

Return exact JSON: {"posts": ["tweet 1", "tweet 2", "tweet 3"]}`;
      const parsed = await callGeminiRaw(geminiApiKey, prompt);
      if (Array.isArray(parsed?.posts) && parsed.posts.length === 3) {
        return {
          posts: parsed.posts.map((t) => String(t || '').replace(/#\S+/g, '').trim().slice(0, 268)),
          topicTag: '',
        };
      }
    } catch {}
  }

  const closing =
    activeMode === 'RUJUKAN'
      ? 'Explore structured custom business system builds at mijdigital.my/?ref=xsistem.'
      : 'Which manual workflow currently creates the highest hidden cost in your operations?';

  return {
    posts: [
      `Growing Malaysian service firms lose hours daily to manual WhatsApp scheduling and disconnected spreadsheets. Every delayed reply quietly shifts revenue to faster competitors.`.slice(0, 268),
      `• Double-booked slots and missed client follow-ups.\n• Customer records trapped on personal staff devices.\n• Zero real-time visibility into daily operational margins.`.slice(0, 268),
      `Replacing ad-hoc tools with purpose-built custom software restores speed and control across teams. ${closing}`.slice(0, 268),
    ],
    topicTag: '',
  };
}

/**
 * Facebook Page Utama (MIJ Digital) — Corporate Copywriter & Brand Strategist.
 * 1 postingan lengkap (120–180 kata Bahasa Melayu korporat Malaysia), poin ✓, akhiran mijdigital.my/?ref=fb.
 */
export async function generateFacebookPageDraft(topicOrProject, geminiApiKey = '') {
  const topicText = topicOrProject.name
    ? `${topicOrProject.name} (${topicOrProject.client_type}) — ${topicOrProject.problem_solved} -> ${topicOrProject.solution_summary}`
    : `${topicOrProject.title} — ${topicOrProject.theme || topicOrProject.angle || ''}`;

  if (geminiApiKey) {
    try {
      const prompt = `Anda adalah Corporate Copywriter & Brand Strategist rasmi untuk Facebook Page MIJ Digital ENT (mijdigital.my), sebuah agensi pembangunan laman web custom dan sistem perniagaan di Malaysia.

IDENTITI & PERANAN AKAUN:
- Nama Page: MIJ Digital (Akaun Rasmi Syarikat di Facebook).
- Sasaran Audiens: Pemilik UKM mapan, pengasas syarikat, pengarah operasi, pemilik klinik, dan agensi hartanah di Malaysia.
- Posisi: Agensi teknologi profesional yang membina laman web dan sistem perniagaan dari sifar (custom code / mixed-mode AI-assisted development) tanpa menggunakan template WordPress yang berat.
- Pakej & Spesifikasi:
  1. Personal Branding Website (RM999) - siap 3–7 hari.
  2. Corporate Branding Website (RM4,999) - siap 7–14 hari.
  3. Custom Business System (Harga Custom) - sistem tempahan (booking), CRM, POS, pengurusan klinik, hartanah, atau sewaan.
  *Semua pakej termasuk Domain & Cloud Hosting percuma tahun pertama, jaminan penyelenggaraan (maintenance) percuma 1 tahun, dan bayaran 50% deposit + 50% selepas siap.

GAYA BAHASA & FORMAT KHUSUS FACEBOOK PAGE:
- Bahasa Melayu korporat Malaysia yang matang, sopan, meyakinkan, dan berautoriti (campuran istilah teknikal Bahasa Inggeris yang natural seperti custom code, conversion, maintenance, cloud hosting).
- DILARANG menggunakan bahasa pasar/singkatan chat (seperti yg, dgn, sy, xde, korang). Gunakan "anda", "kami", "perniagaan", "syarikat".
- Format: 1 postingan penuh yang kemas (bukan utas berasingan), menggunakan perenggan pendek (2–3 baris per pergan) dan poin bertanda (✓) supaya mudah dibaca di aplikasi Facebook.
- Tanpa hashtag berlebihan (maksimum 2 hashtag profesional di baris paling bawah atau tanpa hashtag langsung).

BATASAN KETAT (WAJIB PATUH):
1. JANGAN sesekali menyebut identiti peribadi pemilik (owner) atau latar belakang akademiknya. Fokus 100% pada entiti syarikat MIJ Digital.
2. JANGAN menjanjikan kalkulator percuma atau alat audit automatik (kerana belum dilancarkan).
3. Akhiri tulisan dengan ajakan profesional untuk menyemak pakej di mijdigital.my/?ref=fb atau terus klik butang WhatsApp di Page.

TUGAS ANDA:
Berdasarkan topik berikut, tulis 1 postingan Facebook Page lengkap (120–180 patah perkataan) dengan struktur:
- Perenggan Pembuka (Hook Masalah Bisnes)
- Isi Utama (3 poin ringkas bertanda ✓ tentang penyelesaian custom code MIJ Digital)
- Penutup (Jaminan pantas + maintenance 1 tahun + ajakan ke mijdigital.my/?ref=fb atau WhatsApp Page).

Topik: ${topicText}

Pulangkan JSON tepat: {"post": "teks postingan facebook lengkap"}`;
      const parsed = await callGeminiRaw(geminiApiKey, prompt);
      if (parsed?.post) return { posts: [String(parsed.post).trim().slice(0, 1950)], topicTag: '' };
    } catch {}
  }

  return {
    posts: [
      `Ramai pemilik syarikat, klinik, dan agensi di Malaysia masih kehilangan prospek berkualiti hanya kerana laman web yang lambat atau sistem operasi yang masih manual.\n\nDi MIJ Digital, kami membina laman web dan sistem perniagaan daripada sifar menggunakan custom code tanpa template WordPress yang berat:\n\n✓ Prestasi pantas & stabil di atas cloud hosting (termasuk domain percuma tahun pertama).\n✓ Keselamatan data lebih terjamin untuk tempahan, rekod pelanggan, dan conversion.\n✓ Rekaan profesional mengikut aliran kerja sebenar syarikat anda.\n\nSemua pakej disiapkan pantas dengan jaminan maintenance percuma selama 1 tahun serta bayaran fleksibel 50% deposit dan 50% selepas siap.\n\nSemak pakej penuh kami di mijdigital.my/?ref=fb atau klik butang WhatsApp di Page ini untuk perbincangan lanjut.`,
    ],
    topicTag: '',
  };
}

/**
 * Google Business Profile (MIJ Digital ENT) — Main Authority Prompt (What's New + Photo).
 * Supports Project items, Media Content Bank items, or Authority topics.
 */
export async function generateGoogleBusinessDraft(sourceItem, geminiApiKey = '') {
  const isProject = Boolean(sourceItem.client_type);
  const isContent = Boolean(sourceItem.description && !isProject);
  const contextText = isProject
    ? `Project Showcase: ${sourceItem.name} (${sourceItem.client_type}). Problem solved: ${sourceItem.problem_solved}. Custom solution: ${sourceItem.solution_summary}.`
    : isContent
      ? `Visual Content Highlight: ${sourceItem.title}. Context & details: ${sourceItem.description} (Category: ${sourceItem.category || 'custom web & systems'}).`
      : `Topic: ${sourceItem.title}. Angle: ${sourceItem.theme || sourceItem.angle || ''}`;

  if (geminiApiKey) {
    try {
      const prompt = `You are the Official Brand Strategist for MIJ Digital ENT (mijdigital.my) posting a "What's New" update on Google Business Profile (Google Search & Google Maps Malaysia).

IDENTITY & OFFERINGS:
- Company: MIJ Digital ENT — Custom Web & Business Systems Agency in Malaysia.
- Packages: Personal Branding Website (RM999), Corporate Branding Website (RM4,999), Custom Business System (Custom pricing). Includes 1-year free maintenance and 50/50 payment.

TASK:
Write 1 authoritative, Local-SEO-friendly Google Business Profile update (100–160 words, MAX 1200 CHARACTERS) in clean, professional Business English based on:
${contextText}

RULES:
- Highlight custom code quality, speed, security, and practical business value for Malaysian SMEs, clinics, and companies.
- Naturally include relevant local search terms (e.g., "custom website Malaysia", "business system", "booking system").
- End professionally inviting readers to click the Learn More button or visit mijdigital.my.
- NO hashtags, NO owner personal identity, NO free calculator promises.

Return exact JSON: {"post": "google business profile post text"}`;
      const parsed = await callGeminiRaw(geminiApiKey, prompt);
      if (parsed?.post) return { posts: [String(parsed.post).replace(/#\S+/g, '').trim().slice(0, 1350)], topicTag: '' };
    } catch {}
  }

  return {
    posts: [
      `MIJ Digital ENT builds custom-coded websites and business systems from scratch for Malaysian companies, clinics, and agencies—with zero bloated WordPress templates.\n\n${isProject ? `${sourceItem.name}: ${sourceItem.solution_summary}.` : (isContent ? `${sourceItem.title}: ${sourceItem.description}` : sourceItem.title)}\n\nAll packages include 1-year free maintenance, fast cloud hosting, and flexible 50/50 milestone payments. Click Learn More to explore our solutions at mijdigital.my.`,
    ],
    topicTag: '',
  };
}

/**
 * Second Account (@notabisnis_mij) — Chief Editor of "Nota Bisnes".
 * 100% English, 3-part thread (reply chain), max 280 chars per part, DISKUSI or pinned-profile RUJUKAN.
 */
export async function generateSecondTopicDraft(topic, geminiApiKey = '', modCta = 'DISKUSI') {
  const activeMode = modCta === 'RUJUKAN' ? 'RUJUKAN' : 'DISKUSI';
  const fallbackTopic = 'Business Automation';
  const seo = await getRealtimeSEOContext(topic.pillar || 'default').catch(() => ({ keywords: [] }));
  const realtimeKwText = seo.keywords.length > 0
    ? seo.keywords.slice(0, 5).join(', ')
    : 'business automation, booking system, custom website, clinic management';

  if (geminiApiKey) {
    try {
      const prompt = `You are the Chief Editor for "Nota Bisnes" (@notabisnes_mij), an independent business operations & digital strategy account on Threads for Malaysian business owners.

IDENTITY & AUDIENCE:
- Audience: Clinic owners, property agents, car rental operators, service agencies, and SME founders in Malaysia.
- Role: Business operations analyst (not a pushy salesperson), exposing hidden time and revenue leaks caused by manual workflows.

LANGUAGE & HUMAN SEO:
- Write 100% in clean, crisp, modern Business English (newsletter style).
- Naturally include 1–2 real-time Malaysia SEO keywords where relevant: [${realtimeKwText}] without keyword stuffing.
- Address the reader as "you" or "business owners".
- 100% text-only, short paragraphs, zero hashtags, and no slang.

THREAD STRUCTURE (3-PART REPLY CHAIN, STRICT):
Generate exactly 3 posts (MAX 280 CHARACTERS EACH):

[POST 1 — SCROLL-STOPPER HOOK & IMPACT (NO CTA)]
- Line 1: A sharp contrast or time/cost loss hook about a manual habit Malaysian SMEs still keep.
- Line 2: Direct impact on lost hours, missed leads, or hidden costs. NEVER write "Read on", "Keep reading", or any CTA.

[POST 2 — 3 ROOT LEAKS]
- List exactly 3 numbered points (1, 2, 3) explaining concisely how this issue happens in daily operations.

[POST 3 — PRACTICAL PRINCIPLE & CONTROLLED CLOSING]
- Share 1 practical digital workflow principle (without hard selling).
- Follow [MOD_CTA = ${activeMode}]:
  * If DISKUSI: End with 1 short, easy-to-answer question (1–5 word answer or A/B choice) to spark replies (no brand or link).
  * If RUJUKAN: End by directing readers to check the pinned post on this profile for the official WhatsApp number and website (do NOT write URLs or phone numbers directly in the text).

STRICT RULES:
1. NEVER mention the owner's personal identity.
2. NEVER promise a free calculator or audit tool.
3. NEVER use desperate sales lines like "Book now" or "Contact us today".
4. Include 1 official Threads Topic Tag (1–3 English words without #) in "topic".

Topic: ${topic.title}
Angle: ${topic.angle}
[MOD_CTA]: ${activeMode}

Return exact JSON: {"topic": "Topic Tag", "posts": ["post 1", "post 2", "post 3"]}`;
      return await callGeminiThread(geminiApiKey, prompt, fallbackTopic);
    } catch {
      // Fallback below
    }
  }

  const closing =
    activeMode === 'RUJUKAN'
      ? 'Check the pinned post on this profile for our official WhatsApp number and website.'
      : 'Which manual task eats up most of your team’s hours right now: data entry or WhatsApp follow-ups?';

  return {
    topicTag: fallbackTopic,
    posts: [
      trimPost(
        `Many Malaysian SMEs still lose 10–15 hours weekly to manual ${topic.title.toLowerCase()}.\n\nThose hidden delays quietly push ready-to-buy customers straight to faster competitors.`
      ),
      trimPost(
        `1. Slow replies cause warm leads to drop off.\n2. Manual logs create double-bookings and errors.\n3. Customer data stays trapped on staff phones instead of company systems.`
      ),
      trimPost(
        `Centralizing bookings and business automation frees your team to focus on growth.\n\n${closing}`
      ),
    ],
  };
}

/**
 * Second Account #2 (@chainasiaconnect.co.id) — Website Design, UI/UX & Custom Web Architecture.
 * 100% English, 3-part thread (reply chain), max 280 chars per part, supporting @mijdigital.my.
 */
export async function generateDesignTopicDraft(topic, geminiApiKey = '', modCta = 'DISKUSI') {
  const activeMode = modCta === 'RUJUKAN' ? 'RUJUKAN' : 'DISKUSI';
  const fallbackTopic = 'Web Design';
  const seo = await getRealtimeSEOContext('design').catch(() => ({ keywords: [] }));
  const realtimeKwText = seo.keywords.length > 0
    ? seo.keywords.slice(0, 5).join(', ')
    : 'web design malaysia, custom website design, ui ux design, mobile-first website';

  if (geminiApiKey) {
    try {
      const prompt = `You are the Senior Web Design Strategist for "@chainasiaconnect.co.id", a supporting Threads account focused strictly on WEBSITE DESIGN, UI/UX, page speed, and conversion architecture for Malaysian businesses.

IDENTITY & AUDIENCE:
- Audience: SME founders, clinics, property agencies, and corporate teams in Malaysia.
- Role: Educate why clean custom web design outperforms slow, generic templates.

LANGUAGE & HUMAN SEO:
- Write 100% in clean, crisp Business English.
- Naturally weave in 1–2 real-time Malaysia SEO keywords: [${realtimeKwText}] without keyword stuffing.
- 100% text-only, zero hashtags, no slang.

THREAD STRUCTURE (3-PART REPLY CHAIN, STRICT):
Generate exactly 3 posts (MAX 280 CHARACTERS EACH):
[POST 1 — SCROLL-STOPPER HOOK & IMPACT (NO CTA)]
- Sharp hook about a website design, speed, or UI/UX mistake costing Malaysian businesses credibility and leads. NEVER write "Read more" or any CTA.
[POST 2 — 3 DESIGN / CONVERSION FLAWS]
- Exactly 3 numbered points (1, 2, 3) explaining why generic templates or poor UI fail.
[POST 3 — DESIGN PRINCIPLE & CONTROLLED CLOSING]
- 1 practical custom web design principle + [MOD_CTA = ${activeMode}]:
  * If DISKUSI: End with 1 short, easy-to-answer question (1–5 word answer or A/B choice) to spark replies (no brand or link).
  * If RUJUKAN: End by directing readers to check the pinned post on this profile for custom web design references, WhatsApp, and website (no direct URL or phone number).

STRICT RULES:
1. NEVER mention the owner's personal identity or promise free calculators.
2. Include 1 official Threads Topic Tag (1–3 English words without #) in "topic".

Topic: ${topic.title}
Angle: ${topic.angle}

Return exact JSON: {"topic": "Topic Tag", "posts": ["post 1", "post 2", "post 3"]}`;
      return await callGeminiThread(geminiApiKey, prompt, fallbackTopic);
    } catch {
      // Fallback below
    }
  }

  const closing =
    activeMode === 'RUJUKAN'
      ? 'Check the pinned post on this profile for custom web design references, WhatsApp, and website.'
      : 'When visiting a company website on mobile, what makes you leave first: slow loading or cluttered layout?';

  return {
    topicTag: fallbackTopic,
    posts: [
      trimPost(
        `Visitors judge your business credibility within 5 seconds of opening your website.\n\nSlow, cluttered template designs quietly push high-value clients straight to competitors.`
      ),
      trimPost(
        `1. Heavy WordPress plugins slow mobile load times.\n2. Generic layouts look identical to hundreds of competitors.\n3. Buried calls-to-action kill conversion before enquiries happen.`
      ),
      trimPost(
        `Clean custom website design built for speed and clarity turns traffic into real enquiries.\n\n${closing}`
      ),
    ],
  };
}
