import { getRealtimeSEOContext } from './seoRealtime.js';

const MAX_SINGLE_POST_CHARS = 480;

function trimPost(text) {
  const clean = String(text || '').trim();
  if (clean.length <= MAX_SINGLE_POST_CHARS) return clean;
  return clean.slice(0, MAX_SINGLE_POST_CHARS - 3).trim() + '...';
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

async function callGeminiSingle(apiKey, prompt, fallbackTopic) {
  const parsed = await callGeminiRaw(apiKey, prompt);
  const singleText =
    typeof parsed.post === 'string' && parsed.post.trim()
      ? parsed.post
      : Array.isArray(parsed.posts) && parsed.posts[0]
        ? parsed.posts[0]
        : '';
  if (singleText.trim()) {
    return {
      posts: [trimPost(singleText)],
      topicTag: cleanTopicTag(parsed.topic, fallbackTopic),
    };
  }
  throw new Error('Invalid Gemini JSON format (expected single post)');
}

/**
 * STAGE 1: AI plans daily titles and themes (default 3/day) before writing posts,
 * avoiding repeats from recent posts and using real-time Malaysia SEO keywords.
 */
export async function planDailyThemes({ recentTitles = [], seoContext = {}, count = 3, fallbackTopics = [] }, geminiApiKey = '') {
  const kws = (seoContext.keywords || []).slice(0, 8).join(', ') || 'booking system, business automation, custom website';
  const trends = (seoContext.trendsMY || []).slice(0, 5).map((t) => t.title).join(', ') || '-';
  const historyText = recentTitles.length > 0 ? recentTitles.slice(0, 20).map((t, i) => `${i + 1}. ${t}`).join('\n') : 'No previous posts yet.';

  if (geminiApiKey) {
    try {
      const prompt = `You are the Lead Content Strategist for "Nota Bisnes" (@notabisnes_mij) targeting Malaysian business owners.
TASK: Plan exactly ${count} fresh DAILY TITLES & THEMES in English before generating single Threads posts.

MANDATORY CONSIDERATIONS:
1. AVOID REPETITION: Do not repeat or closely mirror any title/angle from the existing posts list below.
2. REAL-TIME MALAYSIA SEO DATA:
   - Live Google/Autocomplete keywords in Malaysia: [${kws}]
   - Trending topics in Malaysia today: [${trends}]
   Incorporate relevant SEO keywords naturally for Malaysian SMEs (clinics, property agents, car rentals, service agencies).

EXISTING POSTS (DO NOT REPEAT):
${historyText}

Return exact JSON:
{"plans": [{"title": "Sharp concise English title", "theme": "Operational pain point and digital solution angle in English", "seo_keywords": "1-2 chosen SEO keywords"}]}`;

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
 * 100% English, SINGLE post (not a multi-part thread), authoritative, max 480 chars, Post closes to pinned profile.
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

TASK:
Write 1 SINGLE standalone Threads post (NOT a multi-post thread, MAX 460 CHARACTERS total) in clean, authoritative Business English:
- Line 1–2: Sharp operational problem + how MIJ Digital's custom code solved ${project.name} (${project.solution_summary}) with real impact (${project.result_metric || 'faster, structured operations'}).
- Naturally weave in 1–2 Malaysia SEO keywords: [${realtimeKwText}].
- Closing line: Direct readers to check the pinned post on this profile for package details, our official WhatsApp number, and website.

STRICT RULES:
1. 1 SINGLE POST ONLY (no thread numbering, no "Read more").
2. NEVER mention the owner's personal identity or promise free calculators.
3. NEVER put URLs or phone numbers directly in the text — point to the pinned post on this profile.
4. Zero hashtags, max 1-2 professional emojis if needed.

Project Data:
- Project Name: ${project.name}
- Client Type: ${project.client_type}
- Original Problem: ${project.problem_solved}
- Solution Built: ${project.solution_summary}
- Impact: ${project.result_metric || 'Faster, structured operations'}

Return exact JSON: {"topic": "1-3 word English Threads Topic Tag without #", "post": "single post text"}`;
      return await callGeminiSingle(geminiApiKey, prompt, fallbackTopic);
    } catch {
      // Fallback below
    }
  }

  return {
    topicTag: fallbackTopic,
    posts: [
      trimPost(
        `Manual workflows quietly cost ${project.client_type} businesses their best clients.\n\nFor ${project.name}, we built a custom code system from scratch: ${project.solution_summary}. Faster, secure, and backed by 1-year maintenance.\n\nCheck the pinned post on this profile for package details, our official WhatsApp number, and website.`
      ),
    ],
  };
}

/**
 * Second Account (@notabisnis_mij) — Chief Editor of "Nota Bisnes".
 * 100% English, SINGLE post (not a 3-part thread), max 480 chars, DISKUSI or pinned-profile RUJUKAN.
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

TASK:
Write 1 SINGLE standalone Threads post (NOT a multi-post thread, MAX 460 CHARACTERS total) in clean, crisp Business English:
- Hook: A sharp time/cost leak about manual workflows for Malaysian SMEs (clinics, property agents, car rentals, service agencies).
- Insight: 2–3 concise bullet/numbered takeaways or 1 practical digital workflow fix, naturally weaving in 1–2 Malaysia SEO keywords: [${realtimeKwText}].
- Closing ([MOD_CTA = ${activeMode}]):
  * If DISKUSI: End with 1 short, easy-to-answer question (1–5 word answer or A/B choice) to spark replies (no brand or link).
  * If RUJUKAN: End by directing readers to check the pinned post on this profile for the official WhatsApp number and website (do NOT write URLs or phone numbers in the text).

STRICT RULES:
1. 1 SINGLE POST ONLY (no "Read more", no multi-post thread).
2. NEVER mention the owner's personal identity or promise free calculators.
3. Zero hashtags, no slang, no desperate sales phrases.
4. Include 1 official Threads Topic Tag (1–3 English words without #) in "topic".

Topic: ${topic.title}
Angle: ${topic.angle}

Return exact JSON: {"topic": "Topic Tag", "post": "single post text"}`;
      return await callGeminiSingle(geminiApiKey, prompt, fallbackTopic);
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
        `Many Malaysian SMEs still lose 10–15 hours weekly to manual ${topic.title.toLowerCase()}.\n\nSlow replies drop warm leads, manual logs cause errors, and customer data stays trapped on staff phones.\n\n${closing}`
      ),
    ],
  };
}
