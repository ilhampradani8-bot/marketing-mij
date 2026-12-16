import { callGeminiWithRotation } from '../video/geminiClient.js';

const CF_THEMES = ['terracotta-obsidian', 'emerald-ink', 'cobalt-cream'];

export function pickEngine(preferred = '', slotIndex = 0) {
  if (preferred === 'carousel-factory' || preferred === 'html-carousel-renderer') return preferred;
  return slotIndex % 2 === 0 ? 'carousel-factory' : 'html-carousel-renderer';
}

export function pickThemeStyle(engine = 'carousel-factory', preferred = '') {
  if (engine === 'html-carousel-renderer') return 'editorial-basic';
  if (CF_THEMES.includes(preferred)) return preferred;
  return CF_THEMES[Math.floor(Math.random() * CF_THEMES.length)];
}

/**
 * Menyusun konten terstruktur untuk salah satu dari 2 engine:
 * 1. 'carousel-factory': 1 ide per slide, Bricolage Grotesque + Spectral italic, 1 warna aksen.
 * 2. 'html-carousel-renderer': template basic.html (cover + list + quote) dengan auto-split & overflow check.
 */
const BRAND_META = {
  ig_main: {
    label: 'MIJ Digital (@mijdigital2026, Malaysia)',
    handle: '@mijdigital2026',
    domain: 'mijdigital.my',
    byLine: 'MIJ Digital • mijdigital.my',
    tags: '#MIJDigital #BisnesMalaysia #SistemBisnes #AutomasiSME',
    followCta: 'Follow @mijdigital2026 for daily updates on web systems, automation, and tech insights tailored to your business.',
  },
  ig_chainasia: {
    label: 'PT Chain Asia Conect (@chainasiaconnect.co.id, Indonesia)',
    handle: '@chainasiaconnect.co.id',
    domain: 'chainasiaconnect.co.id',
    byLine: 'ChainAsia • chainasiaconnect.co.id',
    tags: '#ChainAsiaConnect #EnterpriseTech #DigitalisasiBisnis #SistemERP',
    followCta: 'Follow @chainasiaconnect.co.id for the latest updates on enterprise tech, AI engineering, and digital transformation.',
  },
};

export async function planInstagramContent({
  engine = 'carousel-factory',
  postType = 'carousel',
  topic = '',
  hook = '',
  angle = '',
  pillar = 'Business Operations',
  themeStyle = '',
  apiKey = '',
  accountRole = 'ig_main',
} = {}) {
  const brand = BRAND_META[accountRole] || BRAND_META.ig_main;
  const cleanType = postType === 'photo' ? 'photo' : 'carousel';
  const chosenEngine = pickEngine(engine);
  const chosenTheme = pickThemeStyle(chosenEngine, themeStyle);

  if (chosenEngine === 'html-carousel-renderer') {
    const prompt = cleanType === 'carousel'
      ? `You are the Lead Content Strategist for ${brand.label}.
Create a crisp Instagram Carousel in the exact JSON schema for html-carousel-renderer.

TOPIC: ${topic || 'Why Manual WhatsApp Booking Leaks SME Revenue'}
HOOK: ${hook || topic}
ANGLE: ${angle || 'Practical breakdown for modern businesses'}
PILLAR: ${pillar}

STRICT LENGTH RULES (must fit inside 1080x1350 editorial cards without overflow):
1. Card 1 (template: "cover"):
   - "kicker": 2-4 words (max 24 chars)
   - "title": 4-7 short words with 1-2 "\\n" line breaks (max 38 chars total!)
   - "subtitle": 1 concise sentence (max 68 chars)
2. Card 2 (template: "list"):
   - "label": short header (max 26 chars)
   - "items": 5 numbered points separated by "\\n\\n" (each 12-18 words; auto-paginates cleanly!)
3. Card 3 (template: "quote"):
   - "quote": 1 punchy takeaway quote (max 105 chars)
   - "by": "${brand.byLine}"
4. "caption": 130-190 words in crisp Business English + end with a natural Follow CTA tailored to the topic ("${brand.followCta}") + hashtags at bottom.

Return STRICT JSON:
{
  "title": "short internal title",
  "slides": [
    { "template": "cover", "kicker": "...", "title": "...", "subtitle": "..." },
    { "template": "list", "label": "...", "items": "1. ...\\n\\n2. ...\\n\\n3. ...\\n\\n4. ...\\n\\n5. ..." },
    { "template": "quote", "quote": "...", "by": "${brand.byLine}" }
  ],
  "caption": "...",
  "firstComment": "${brand.tags}"
}`
      : `You are the Lead Content Strategist for ${brand.label}.
Create a SINGLE PHOTO editorial card in the exact JSON schema for html-carousel-renderer.

TOPIC: ${topic || 'Slow Mobile Websites Kill High-Intent Leads'}
HOOK: ${hook || topic}
ANGLE: ${angle || 'Sharp operational insight'}
PILLAR: ${pillar}

STRICT LENGTH RULES (must fit on 1 single 1080x1350 card):
- "slides": array with EXACTLY 1 card using template "quote":
  - "quote": 1 sharp B2B insight (12-20 words, max 105 chars)
  - "by": "${brand.byLine}"
- "caption": 120-180 words expanding the insight + end with a natural Follow CTA tailored to the topic ("${brand.followCta}") + hashtags.

Return STRICT JSON:
{
  "title": "short internal title",
  "slides": [
    { "template": "quote", "quote": "...", "by": "${brand.byLine}" }
  ],
  "caption": "...",
  "firstComment": "${brand.tags}"
}`;

    let plan = null;
    try {
      const res = await callGeminiWithRotation({ apiKey, prompt, json: true, temperature: 0.7 });
      const cards = res?.slides || res?.cards;
      if (res && Array.isArray(cards) && cards.length > 0 && res.caption) {
        plan = { ...res, slides: cards };
      }
    } catch (err) {
      console.warn('[igContentPlanner:hcr] Gemini fallback:', err.message);
    }

    if (!plan) {
      plan = cleanType === 'carousel'
        ? {
            title: topic || 'Why Manual WhatsApp Booking Leaks Revenue',
            slides: [
              {
                template: 'cover',
                kicker: 'MIJ Field Notes',
                title: 'Manual booking\ncosts more than\nyou think',
                subtitle: 'How Malaysian SMEs lose leads inside unread chats.',
              },
              {
                template: 'list',
                label: '5 Hidden Leaks',
                items: [
                  '1. Slow replies after office hours send high-intent prospects straight to competitors.',
                  '2. Double-booked time slots happen when two admins update separate spreadsheets.',
                  '3. Staff spend hours confirming deposits manually instead of closing new clients.',
                  '4. No automated reminders mean higher no-show rates every single week.',
                  '5. Zero centralized history makes follow-up campaigns almost impossible.',
                ].join('\n\n'),
              },
              {
                template: 'quote',
                quote: 'Automate booking first — every minute saved compounds into real margin.',
                by: 'MIJ Digital • mijdigital.my',
              },
            ],
            caption: `${hook || 'Still taking customer bookings manually via WhatsApp?'}\n\nFor Malaysian clinics, service firms, and rental businesses, slow manual scheduling quietly leaks revenue every week.\n\nSave this checklist and explore custom booking systems at mijdigital.my.`,
            firstComment: '#MIJDigital #BookingSystemMalaysia #BisnesMalaysia #AutomasiSME',
          }
        : {
            title: topic || 'Slow Mobile Websites Kill Leads',
            slides: [
              {
                template: 'quote',
                quote: 'A slow mobile website quietly burns half your ad budget before anyone reads.',
                by: 'MIJ Digital • mijdigital.my',
              },
            ],
            caption: `${hook || 'Running ads to a slow website?'}\n\nSpeed, mobile clarity, and direct WhatsApp/booking CTAs decide whether ad clicks convert into real Malaysian SME leads.\n\nLearn more at mijdigital.my.`,
            firstComment: '#MIJDigital #WebDesignMalaysia #Conversion #SME',
          };
    }

    return {
      engine: chosenEngine,
      postType: cleanType,
      themeStyle: chosenTheme,
      title: String(plan.title || topic || 'MIJ Digital Post').slice(0, 120),
      slides: plan.slides,
      caption: String(plan.caption || '').trim().slice(0, 2100),
      firstComment: String(plan.firstComment || '').trim().slice(0, 1500),
    };
  }

  // Engine 1: carousel-factory
  const prompt = cleanType === 'carousel'
    ? `You are the Lead Content Strategist for ${brand.label}.
Write a 6-slide Instagram Carousel following "carousel-factory" rules:
- One idea per slide. Sharp, human, zero fluff.
- Slide 1 (hook): 2-line punchy hook (titleMain + titleAccent).
- Slides 2-5 (point): tag, heading (5-8 words), serifLine (1 short italic insight), body (1-2 crisp sentences with <b>key phrase</b>).
- Slide 6 (close): memorable closing truth + Follow ${brand.handle} CTA + ${brand.domain}.
- Caption: 140-200 words in crisp Business English + end with a natural Follow CTA tailored to the topic ("${brand.followCta}") + hashtags.

TOPIC: ${topic || '5 Signs Your Business Needs Automation'}
HOOK: ${hook || topic}
ANGLE: ${angle || 'Operational reality for growing businesses'}
PILLAR: ${pillar}

Return STRICT JSON:
{
  "title": "short internal title",
  "slides": [
    { "kind": "hook", "tag": "${brand.handle} / 01", "titleMain": "first line.", "titleAccent": "the twist." },
    { "kind": "point", "tag": "01 / bottleneck", "heading": "...", "serifLine": "...", "body": "Supporting detail. <b>Bold key phrase.</b>" },
    { "kind": "point", "tag": "02 / cost", "heading": "...", "serifLine": "...", "body": "Supporting detail. <b>Bold key phrase.</b>" },
    { "kind": "point", "tag": "03 / risk", "heading": "...", "serifLine": "...", "body": "Supporting detail. <b>Bold key phrase.</b>" },
    { "kind": "point", "tag": "04 / shift", "heading": "...", "serifLine": "...", "body": "Supporting detail. <b>Bold key phrase.</b>" },
    { "kind": "close", "tag": "${brand.handle} / end", "titleMain": "stop scaling", "titleAccent": "manual chaos.", "foot": "${brand.domain} • ${brand.handle}" }
  ],
  "caption": "...",
  "firstComment": "${brand.tags}"
}`
    : `You are the Lead Content Strategist for ${brand.label}.
Write a SINGLE PHOTO Instagram editorial card following "carousel-factory" minimalism:
- 1 sharp slide: tag, heading (5-8 words), serifLine (1 short italic sentence), body (1-2 short sentences with <b>key phrase</b>).
- Caption: 120-180 words + end with a natural Follow CTA tailored to the topic ("${brand.followCta}") + hashtags.

TOPIC: ${topic || 'Centralized Operations Dashboard for Businesses'}
HOOK: ${hook || topic}
ANGLE: ${angle || 'Sharp B2B operational truth'}
PILLAR: ${pillar}

Return STRICT JSON:
{
  "title": "short internal title",
  "slides": [
    {
      "kind": "point",
      "tag": "${brand.handle} / brief",
      "heading": "...",
      "serifLine": "...",
      "body": "Supporting detail. <b>Bold key phrase.</b>",
      "foot": "${brand.domain} • ${brand.handle}"
    }
  ],
  "caption": "...",
  "firstComment": "${brand.tags}"
}`;

  let plan = null;
  try {
    const res = await callGeminiWithRotation({ apiKey, prompt, json: true, temperature: 0.75 });
    if (res && Array.isArray(res.slides) && res.slides.length > 0 && res.caption) {
      plan = res;
    }
  } catch (err) {
    console.warn('[igContentPlanner:cf] Gemini fallback:', err.message);
  }

  if (!plan) {
    plan = cleanType === 'carousel'
      ? {
          title: topic || '5 Signs Your Business Needs Automation',
          slides: [
            { kind: 'hook', tag: '@mijdigital2026 / 01', titleMain: 'Your business grew.', titleAccent: 'Your spreadsheets did not.' },
            { kind: 'point', tag: '01 / whatsapp chaos', heading: 'Orders live inside chat.', serifLine: 'Every scroll backwards is billable time burned.', body: 'When sales and stock share one group chat, <b>missed orders become normal.</b>' },
            { kind: 'point', tag: '02 / manual billing', heading: 'Typing invoices by hand.', serifLine: 'Copy-paste errors never show up on day one.', body: 'Automated billing cuts admin hours and keeps <b>every ringgit traceable.</b>' },
            { kind: 'point', tag: '03 / blind spots', heading: 'Waiting for month-end.', serifLine: 'Finding out margin dropped 30 days late is too late.', body: 'A live dashboard shows <b>cash flow and stock in real time.</b>' },
            { kind: 'point', tag: '04 / key-person risk', heading: 'Process lives in one head.', serifLine: 'If one admin takes leave, the whole desk freezes.', body: 'Real systems turn tribal knowledge into <b>repeatable daily execution.</b>' },
            { kind: 'close', tag: '@mijdigital2026 / end', titleMain: 'Stop scaling', titleAccent: 'manual chaos.', foot: 'mijdigital.my • @mijdigital2026' },
          ],
          caption: `${hook || 'Business growing, but daily ops still stuck in WhatsApp & Excel?'}\n\nGrowth breaks manual habits first. Build clean systems before chaos scales.\n\nExplore custom web & business systems at mijdigital.my.`,
          firstComment: '#MIJDigital #BisnesMalaysia #SistemBisnes #AutomasiSME',
        }
      : {
          title: topic || 'Centralized Operations Dashboard',
          slides: [
            {
              kind: 'point',
              tag: '@mijdigital2026 / brief',
              heading: 'Busy is not profitable.',
              serifLine: 'Teams rarely drown from lack of leads — they drown in manual handoffs.',
              body: 'Centralizing orders, invoices, and stock turns <b>daily chaos into clear margin.</b>',
              foot: 'mijdigital.my • @mijdigital2026',
            },
          ],
          caption: `${hook || 'Team busy all day, but margin still thin?'}\n\nCentralize orders, billing, and stock into one operational dashboard.\n\nLearn more at mijdigital.my.`,
          firstComment: '#MIJDigital #SME #BisnesMalaysia #SistemOperasi',
        };
  }

  return {
    engine: chosenEngine,
    postType: cleanType,
    themeStyle: chosenTheme,
    title: String(plan.title || topic || 'MIJ Digital Post').slice(0, 120),
    slides: plan.slides.slice(0, cleanType === 'photo' ? 1 : 10),
    caption: String(plan.caption || '').trim().slice(0, 2100),
    firstComment: String(plan.firstComment || '').trim().slice(0, 1500),
  };
}
