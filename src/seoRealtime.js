/**
 * Modul SEO Real-Time (Mode Free, zero API key) mengadopsi mekanisme open-source:
 * 1. Google Search Autocomplete Malaysia (gl=my, hl=ms)
 * 2. DuckDuckGo Autocomplete Malaysia (kl=my-en) sebagai fallback/pelengkap
 * 3. Google Trends RSS Malaysia (geo=MY)
 */

const PILLAR_SEEDS = {
  business_system: ['booking system malaysia', 'clinic management system', 'business automation'],
  corporate: ['corporate website malaysia', 'custom web development', 'website cost malaysia'],
  personal: ['personal website malaysia', 'portfolio website design'],
  design: ['web design malaysia', 'ui ux design malaysia', 'custom website design'],
  default: ['custom website malaysia', 'business system', 'booking system'],
};

async function fetchGoogleSuggest(seed) {
  try {
    const url = `https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=my&q=${encodeURIComponent(seed)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(3500) });
    if (!res.ok) return [];
    const txt = await res.text();
    const data = JSON.parse(txt);
    return Array.isArray(data?.[1]) ? data[1] : [];
  } catch {
    return [];
  }
}

async function fetchDuckDuckGoSuggest(seed) {
  try {
    const url = `https://duckduckgo.com/ac/?q=${encodeURIComponent(seed)}&kl=my-en`;
    const res = await fetch(url, { signal: AbortSignal.timeout(3500) });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data.map((d) => d.phrase).filter(Boolean) : [];
  } catch {
    return [];
  }
}

async function fetchSuggestForSeed(seed) {
  const google = await fetchGoogleSuggest(seed);
  if (google.length > 0) return google;
  return await fetchDuckDuckGoSuggest(seed);
}

export async function fetchGoogleSuggestMY(seeds = PILLAR_SEEDS.default) {
  const results = await Promise.allSettled(seeds.slice(0, 3).map((s) => fetchSuggestForSeed(s)));
  const unique = new Set();
  for (const r of results) {
    if (r.status === 'fulfilled') {
      for (const kw of r.value) {
        const clean = String(kw || '').trim();
        if (clean.length >= 4 && clean.length <= 60) {
          unique.add(clean);
        }
      }
    }
  }
  return Array.from(unique).slice(0, 10);
}

export async function fetchGoogleTrendsMY() {
  try {
    const res = await fetch('https://trends.google.com/trending/rss?geo=MY', {
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const items = [];
    const itemRegex = /<item>([\s\S]*?)<\/item>/g;
    let match;
    while ((match = itemRegex.exec(xml)) !== null && items.length < 8) {
      const block = match[1];
      const title = (block.match(/<title>([^<]+)<\/title>/) || [])[1] || '';
      const traffic = (block.match(/<ht:approx_traffic>([^<]+)<\/ht:approx_traffic>/) || [])[1] || '';
      if (title) items.push({ title: title.trim(), traffic: traffic.trim() });
    }
    return items;
  } catch {
    return [];
  }
}

export async function getRealtimeSEOContext(pillar = 'default', customSeeds = null) {
  const seeds = Array.isArray(customSeeds) && customSeeds.length > 0
    ? customSeeds
    : (PILLAR_SEEDS[pillar] || PILLAR_SEEDS.default);

  const [keywords, trendsMY] = await Promise.all([
    fetchGoogleSuggestMY(seeds),
    fetchGoogleTrendsMY(),
  ]);

  return { keywords, trendsMY };
}
