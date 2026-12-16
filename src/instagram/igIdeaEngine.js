import { getRealtimeSEOContext } from '../seoRealtime.js';
import { callGeminiWithRotation } from '../video/geminiClient.js';
import { getTopSignificantThemes } from './igAnalytics.js';
import { igDb } from './igDb.js';

function getRecentThemes(limit = 30, accountRole = '') {
  const ideas = accountRole
    ? igDb.prepare('SELECT theme FROM ig_ideas WHERE account_role = ? ORDER BY id DESC LIMIT ?').all(accountRole, limit)
    : igDb.prepare('SELECT theme FROM ig_ideas ORDER BY id DESC LIMIT ?').all(limit);
  const jobs = accountRole
    ? igDb.prepare('SELECT title FROM ig_jobs WHERE account_role = ? ORDER BY id DESC LIMIT ?').all(accountRole, limit)
    : igDb.prepare('SELECT title FROM ig_jobs ORDER BY id DESC LIMIT ?').all(limit);
  return [...new Set([
    ...ideas.map((r) => String(r.theme || '').trim()),
    ...jobs.map((r) => String(r.title || '').trim()),
  ].filter(Boolean))];
}

const ACCOUNT_PROFILES = {
  ig_main: {
    brand: 'MIJ Digital (@mijdigital2026)',
    audience: 'Malaysian SMEs (clinics, property agents, car rentals, corporate firms)',
    focusA: 'Focus A (Business Systems & Operations): workflow automation, replacing manual WhatsApp/Excel, booking & invoicing systems, SME efficiency.',
    focusB: 'Focus B (Website Design & Conversion): UI/UX, page speed, mobile responsiveness, trust signals, and landing page conversion.',
    pillarA: 'Business Operations',
    pillarB: 'Website Design & Conversion',
    seoSeedsA: ['booking system malaysia', 'business automation malaysia'],
    seoSeedsB: ['web design malaysia', 'landing page conversion'],
  },
  ig_chainasia: {
    brand: 'PT Chain Asia Conect (@chainasiaconnect.co.id)',
    audience: 'Indonesian & regional B2B founders, legal/corporate teams, fintech & enterprise leaders',
    focusA: 'Focus A (Enterprise Tech & Digital Systems): custom ERP, AI workflow automation, secure fintech/payment infrastructure, and blockchain/audit-ready systems.',
    focusB: 'Focus B (Web Engineering & Corporate Trust): high-authority corporate websites, B2B conversion architecture, cybersecurity, and scalable cloud systems.',
    pillarA: 'Enterprise Tech & AI Systems',
    pillarB: 'B2B Web & Digital Trust',
    seoSeedsA: ['jasa pembuatan sistem erp indonesia', 'otomasi bisnis perusahaan'],
    seoSeedsB: ['jasa website perusahaan indonesia', 'teknologi blockchain fintech indonesia'],
  },
};

/**
 * Mengadopsi DNA pembuat ide Threads (`planDailyThemes` di generator.js):
 * - Real-time Malaysia SEO (`business_system` & `web_design`) + Google Trends MY
 * - Anti-duplikat dari 30 riwayat terakhir
 * - Menggabungkan 2 pilar utama Threads MIJ Digital:
 *   1) Business Operations & Workflow Automation (SME efficiency)
 *   2) Website Design, UI/UX, Page Speed & Conversion
 */
export async function generateInstagramIdeas({ count = 4, apiKey = '', preferredType = '', accountRole = 'ig_main' } = {}) {
  const role = ACCOUNT_PROFILES[accountRole] ? accountRole : 'ig_main';
  const profile = ACCOUNT_PROFILES[role];
  const recent = getRecentThemes(30, role);
  const [seoBiz, seoDesign] = await Promise.all([
    getRealtimeSEOContext('business_system', profile.seoSeedsA).catch(() => ({ keywords: [], trendsMY: [] })),
    getRealtimeSEOContext('web_design', profile.seoSeedsB).catch(() => ({ keywords: [], trendsMY: [] })),
  ]);

  const kws = [...new Set([...(seoBiz.keywords || []), ...(seoDesign.keywords || [])])].slice(0, 12).join(', ')
    || 'booking system, business automation, custom website, web design, enterprise software';
  const trends = [...new Set([...(seoBiz.trendsMY || []), ...(seoDesign.trendsMY || [])].map((t) => t.title || t).filter(Boolean))].slice(0, 8).join(', ') || '-';
  const historyText = recent.length > 0 ? recent.map((t, i) => `${i + 1}. ${t}`).join('\n') : 'No previous posts yet.';

  const topStats = getTopSignificantThemes({ accountRole: role, limit: 10 });
  const topThemesText = topStats.themes.length > 0
    ? topStats.themes
        .map((p, i) => `${i + 1}. [${p.post_type}] "${p.title}" (reach: ${p.reach}, views: ${p.views}, likes: ${p.likes}, saves: ${p.saves}, shares: ${p.shares}, score: ${p.traffic_score})`)
        .join('\n')
    : 'No statistically significant high-traffic posts yet (account still warming up; rely on SEO & Trends).';

  const prompt = `You are the Lead Content Strategist for ${profile.brand}, targeting ${profile.audience}.

TASK: Plan ${count} fresh Instagram post ideas before generating visuals.

MANDATORY CONSIDERATIONS:
1. AVOID REPETITION: Do not repeat or closely mirror any title/angle from the existing posts list below.
2. REAL-TIME SEO DATA:
   - Live Google/Autocomplete keywords: [${kws}]
   - Trending topics today: [${trends}]
   Incorporate relevant SEO keywords naturally.
3. HIGH-TRAFFIC WINNING THEMES (H-INDEX SIGNIFICANT ONLY — PRIORITIZE THESE PATTERNS):
${topThemesText}
   (If winning themes are listed above, model your new ideas after their topic angles, hook style, and winning format without copying them.)
4. DUAL FOCUS ROTATION (alternate between these two):
   - ${profile.focusA}
   - ${profile.focusB}
5. FORMAT MIX:
${preferredType === 'photo' || preferredType === 'carousel'
  ? `   - ALL ${count} ideas MUST use post_type = "${preferredType}".`
  : `   - Alternate between "carousel" (6-slide deck) and "photo" (1 sharp single card).`}

EXISTING POSTS (DO NOT REPEAT):
${historyText}

Return STRICT JSON array of ${count} objects:
[
  {
    "post_type": "carousel" | "photo",
    "pillar": "${profile.pillarA}" | "${profile.pillarB}",
    "theme": "Sharp concise English title (max 80 chars)",
    "hook": "Clear problem/contrast hook (max 75 chars)",
    "angle": "Clear problem and solution angle in English + chosen SEO keyword"
  }
]`;

  let parsed = [];
  try {
    const res = await callGeminiWithRotation({ apiKey, prompt, json: true, temperature: 0.8 });
    if (Array.isArray(res)) parsed = res;
    else if (Array.isArray(res?.ideas)) parsed = res.ideas;
    else if (Array.isArray(res?.plans)) parsed = res.plans;
  } catch (err) {
    console.warn('[igIdeaEngine] Gemini fallback:', err.message);
  }

  if (!Array.isArray(parsed) || parsed.length === 0) {
    parsed = [
      {
        post_type: preferredType === 'photo' ? 'photo' : 'carousel',
        pillar: 'Business Operations',
        theme: 'Why Manual WhatsApp Booking Leaks SME Revenue',
        hook: 'Every missed WhatsApp reply is a silent lost sale.',
        angle: 'Replacing manual chat booking with an automated booking system for Malaysian clinics and service firms.',
      },
      {
        post_type: preferredType === 'carousel' ? 'carousel' : 'photo',
        pillar: 'Website Design & Conversion',
        theme: 'Slow Mobile Websites Kill High-Intent Leads',
        hook: 'A 5-second load time costs half your ad budget.',
        angle: 'Why page speed, clear above-the-fold CTA, and mobile UI determine conversion in Malaysia.',
      },
    ];
  }

  const insert = igDb.prepare(`
    INSERT INTO ig_ideas (account_role, post_type, theme, pillar, hook, angle, status)
    VALUES (?, ?, ?, ?, ?, ?, 'PENDING')
  `);

  const inserted = [];
  for (const [idx, item] of parsed.slice(0, count).entries()) {
    const postType = preferredType === 'photo' || preferredType === 'carousel'
      ? preferredType
      : (item.post_type === 'photo' ? 'photo' : (idx % 2 === 1 ? 'photo' : 'carousel'));
    const theme = String(item.theme || item.title || '').trim().slice(0, 120);
    const pillar = String(item.pillar || profile.pillarA).trim().slice(0, 100);
    const hook = String(item.hook || theme).trim().slice(0, 120);
    const angle = String(item.angle || '').trim().slice(0, 300);
    if (!theme) continue;
    const info = insert.run(role, postType, theme, pillar, hook, angle);
    inserted.push({ id: info.lastInsertRowid, account_role: role, post_type: postType, theme, pillar, hook, angle });
  }
  return inserted;
}
