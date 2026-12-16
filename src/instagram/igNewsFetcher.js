import tls from 'node:tls';

function decodeQuotedPrintable(str) {
  return String(str || '')
    .replace(/=\r?\n/g, '')
    .replace(/=([0-9A-Fa-f]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function stripTags(html) {
  return String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function unwrapGoogleUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    const inner = u.searchParams.get('url') || u.searchParams.get('q');
    if (inner && /^https?:\/\//i.test(inner)) return inner;
  } catch {}
  return rawUrl;
}

/**
 * Mengambil email Google Alert terbaru dari Gmail IMAP dan mem-parsing berita PALING ATAS.
 */
export async function fetchTopGoogleAlertFromGmail({
  user,
  pass,
  subjectFilter = '',
  excludeKeywords = [],
}) {
  if (!user || !pass) return null;

  const filters = (Array.isArray(subjectFilter) ? subjectFilter : [subjectFilter])
    .map((s) => String(s || '').replace(/"/g, '').trim())
    .filter(Boolean);

  const rawImap = await new Promise((resolve, reject) => {
    const sock = tls.connect(993, 'imap.gmail.com', { servername: 'imap.gmail.com' });
    let buf = '';
    let step = 0;
    let latestId = '';
    let settled = false;

    const finish = (val) => {
      if (settled) return;
      settled = true;
      try { sock.end(); } catch {}
      resolve(val);
    };

    sock.on('data', (d) => {
      buf += d.toString('utf8');
      if (step === 0 && buf.includes('* OK')) {
        step = 1;
        sock.write(`A1 LOGIN "${user}" "${pass}"\r\n`);
      } else if (step === 1 && buf.includes('A1 OK')) {
        step = 2;
        sock.write(`A2 SELECT INBOX\r\n`);
      } else if (step === 1 && (buf.includes('A1 NO') || buf.includes('A1 BAD'))) {
        finish('');
      } else if (step === 2 && buf.includes('A2 OK')) {
        step = 3;
        let subjClause = '';
        if (filters.length === 1) {
          subjClause = ` SUBJECT "${filters[0]}"`;
        } else if (filters.length > 1) {
          subjClause = ' ' + filters.reduceRight((acc, f) => (acc ? `OR SUBJECT "${f}" ${acc}` : `SUBJECT "${f}"`), '');
        }
        const searchCmd = `A3 SEARCH FROM "googlealerts-noreply@google.com"${subjClause}\r\n`;
        sock.write(searchCmd);
      } else if (step === 3 && buf.includes('A3 OK')) {
        const m = buf.match(/\* SEARCH\s+([^\r\n]+)/);
        const ids = m ? m[1].trim().split(/\s+/).filter(Boolean) : [];
        if (ids.length === 0) {
          step = 5;
          sock.write(`A5 LOGOUT\r\n`);
          return;
        }
        latestId = ids[ids.length - 1];
        step = 4;
        buf = '';
        sock.write(`A4 FETCH ${latestId} BODY.PEEK[]\r\n`);
      } else if (step === 4 && buf.includes('\r\nA4 OK')) {
        step = 5;
        sock.write(`A5 LOGOUT\r\n`);
        finish(buf);
      } else if (step === 5 && buf.includes('A5 OK')) {
        finish(buf);
      }
    });

    sock.on('error', (err) => {
      if (!settled) { settled = true; reject(err); }
    });
    setTimeout(() => finish(buf), 15000);
  });

  if (!rawImap || !rawImap.includes('google.com/url')) return null;

  // Pastikan Subject cocok dengan salah satu filter dan tidak mengandung kata kunci yang dikecualikan (mis. CPNS / ilham pradani)
  const subjMatch = rawImap.match(/^Subject:\s*([^\r\n]+)/im);
  const emailSubject = (subjMatch ? subjMatch[1] : '').toLowerCase();
  if (filters.length > 0 && emailSubject && !filters.some((f) => emailSubject.includes(f.toLowerCase()))) {
    return null;
  }
  for (const ex of excludeKeywords || []) {
    if (ex && emailSubject.includes(String(ex).toLowerCase())) {
      return null;
    }
  }

  const decoded = decodeQuotedPrintable(rawImap);
  // Cari link berita pertama di body HTML Google Alert (paling atas)
  const linkRe = /<a[^>]+href="(https:\/\/www\.google\.com\/url\?[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let match;
  while ((match = linkRe.exec(decoded)) !== null) {
    const rawHref = match[1].replace(/&amp;/g, '&');
    const title = stripTags(match[2]);
    if (!title || title.length < 15) continue;
    if (/unsubscribe|edit this alert|see more results|flag as irrelevant/i.test(title)) continue;

    const url = unwrapGoogleUrl(rawHref);
    if (/google\.com\/alerts/i.test(url)) continue;

    // Ambil snippet singkat setelah link pertama
    const after = decoded.slice(match.index + match[0].length, match.index + match[0].length + 1200);
    const snippet = stripTags(after).slice(0, 260);

    return {
      sourceType: 'google_alert',
      title,
      url,
      sourceName: new URL(url).hostname.replace(/^www\./, ''),
      snippet,
    };
  }

  return null;
}

/**
 * Fallback: ambil berita Tech Malaysia paling atas dari Google News RSS.
 */
export async function fetchTopMalaysiaTechNewsRss() {
  const rssUrl = 'https://news.google.com/rss/search?q=tech+malaysia+when:2d&hl=en-MY&gl=MY&ceid=MY:en';
  const res = await fetch(rssUrl, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MIJNewsBot/1.0)' },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Google News RSS HTTP ${res.status}`);
  const xml = await res.text();

  const itemMatch = xml.match(/<item>([\s\S]*?)<\/item>/i);
  if (!itemMatch) return null;
  const item = itemMatch[1];

  const rawTitle = (item.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || '').replace(/<!\[CDATA\[|\]\]>/g, '').trim();
  const link = (item.match(/<link>([\s\S]*?)<\/link>/i)?.[1] || '').trim();
  const sourceName = (item.match(/<source[^>]*>([\s\S]*?)<\/source>/i)?.[1] || 'Malaysia Tech News').trim();
  const desc = stripTags((item.match(/<description>([\s\S]*?)<\/description>/i)?.[1] || '').replace(/<!\[CDATA\[|\]\]>/g, ''));

  // Hilangkan suffix " - Nama Media" di judul Google News
  const cleanTitle = rawTitle.replace(/\s+-\s+[^-]+$/, '').trim() || rawTitle;

  return {
    sourceType: 'google_news_rss',
    title: cleanTitle,
    url: link,
    sourceName,
    snippet: desc.slice(0, 260),
  };
}

/**
 * Mengambil og:image + ringkasan dari halaman artikel, lalu mengunduh gambar ke data URI base64.
 */
export async function enrichArticleWithImage(article) {
  let finalUrl = article.url;
  let imageUrl = '';
  let description = article.snippet || '';

  try {
    const res = await fetch(finalUrl, {
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
      signal: AbortSignal.timeout(12000),
    });
    finalUrl = res.url || finalUrl;
    const html = await res.text();

    const ogImg =
      html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1]
      || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i)?.[1]
      || html.match(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i)?.[1]
      || '';
    if (ogImg) {
      const candidate = ogImg.startsWith('http') ? ogImg : new URL(ogImg, finalUrl).toString();
      if (!/lh3\.googleusercontent\.com|gstatic\.com\/images/i.test(candidate)) {
        imageUrl = candidate;
      }
    }

    const ogDesc =
      html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i)?.[1]
      || html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i)?.[1]
      || '';
    if (ogDesc && ogDesc.length > description.length) {
      description = stripTags(ogDesc).slice(0, 320);
    }
  } catch (err) {
    console.warn('[igNewsFetcher] Gagal fetch artikel:', err.message);
  }

  let imageDataUri = '';
  if (imageUrl) {
    try {
      const imgRes = await fetch(imageUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(10000),
      });
      if (imgRes.ok) {
        const mime = imgRes.headers.get('content-type') || 'image/jpeg';
        if (mime.startsWith('image/')) {
          const buf = Buffer.from(await imgRes.arrayBuffer());
          if (buf.length > 4000) {
            imageDataUri = `data:${mime.split(';')[0]};base64,${buf.toString('base64')}`;
          }
        }
      }
    } catch (err) {
      console.warn('[igNewsFetcher] Gagal download og:image:', err.message);
    }
  }

  return {
    ...article,
    url: finalUrl,
    imageUrl,
    imageDataUri,
    snippet: description,
  };
}
