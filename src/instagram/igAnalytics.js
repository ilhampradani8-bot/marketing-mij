import { igDb } from './igDb.js';

const ZERNIO_ANALYTICS_URL = 'https://zernio.com/api/v1/analytics';

const ZERNIO_ACCOUNT_ROLE_MAP = {
  '6b201a57a0d54b2966b4913d': 'ig_main',
  '6b201b4b6ce819dffe3217e2': 'ig_chainasia',
};

export function resolveAccountRole(zernioAccountId = '') {
  return ZERNIO_ACCOUNT_ROLE_MAP[String(zernioAccountId).trim()] || 'ig_main';
}

/** Hitung skor trafik komposit per postingan IG. */
export function computeTrafficScore(m = {}) {
  const reach = Number(m.reach || 0);
  const views = Number(m.views || 0);
  const likes = Number(m.likes || 0);
  const comments = Number(m.comments || 0);
  const shares = Number(m.shares || 0);
  const saves = Number(m.saves || 0);
  const follows = Number(m.follows || 0);
  const profileViews = Number(m.profileViews || m.profile_views || 0);
  return Math.round(
    reach + views + likes * 2 + comments * 5 + shares * 8 + saves * 10 + follows * 15 + profileViews
  );
}

/** Hitung h-index klasik dari daftar angka non-negatif. */
export function computeHIndex(values = []) {
  const sorted = values.map((v) => Number(v || 0)).filter((v) => v > 0).sort((a, b) => b - a);
  let h = 0;
  for (let i = 0; i < sorted.length; i += 1) {
    if (sorted[i] >= i + 1) h = i + 1;
    else break;
  }
  return h;
}

function normalizeSnippet(text = '') {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 60);
}

function toSqliteDatetime(iso = '') {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 19).replace('T', ' ');
  return d.toISOString().slice(0, 19).replace('T', ' ');
}

function extractTitle(content = '') {
  const firstSentence = String(content || '')
    .split(/\r?\n|[.!?]/)[0]
    .trim();
  return (firstSentence || 'Instagram Post').slice(0, 120);
}

/**
 * Tarik analitik per postingan dari Zernio dan simpan ke kolom analitik `ig_jobs`.
 */
export async function syncZernioAnalytics({ apiKey = '', accountIds = [] } = {}) {
  const key = apiKey || process.env.ZERNIO_API_KEY || '';
  if (!key) return { synced: 0, skipped: true, reason: 'ZERNIO_API_KEY belum diatur' };

  const ids = (Array.isArray(accountIds) && accountIds.length > 0
    ? accountIds
    : String(process.env.ZERNIO_IG_ACCOUNT_IDS || '').split(',')
  )
    .map((s) => s.trim())
    .filter(Boolean);

  if (ids.length === 0) return { synced: 0, skipped: true, reason: 'ZERNIO_IG_ACCOUNT_IDS kosong' };

  const existingPublished = igDb
    .prepare("SELECT id, account_role, zernio_post_id, caption, title FROM ig_jobs WHERE status = 'PUBLISHED'")
    .all();

  const updateStmt = igDb.prepare(`
    UPDATE ig_jobs
    SET account_role = ?,
        zernio_post_id = ?,
        impressions = ?,
        reach = ?,
        views = ?,
        likes = ?,
        comments = ?,
        shares = ?,
        saves = ?,
        follows = ?,
        profile_views = ?,
        traffic_score = ?,
        analytics_synced_at = datetime('now'),
        updated_at = datetime('now')
    WHERE id = ?
  `);

  const insertStmt = igDb.prepare(`
    INSERT INTO ig_jobs (
      job_uid, account_role, post_type, theme_style, title, caption, status,
      zernio_post_id, impressions, reach, views, likes, comments,
      shares, saves, follows, profile_views, traffic_score,
      analytics_synced_at, created_at, updated_at
    ) VALUES (?, ?, 'photo', 'zernio-sync', ?, ?, 'PUBLISHED', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), ?, datetime('now'))
  `);

  let synced = 0;
  let inserted = 0;

  for (const accountId of ids) {
    const accountRole = resolveAccountRole(accountId);
    const res = await fetch(`${ZERNIO_ANALYTICS_URL}?accountId=${encodeURIComponent(accountId)}`, {
      headers: { Authorization: `Bearer ${key}` },
    });
    if (!res.ok) {
      throw new Error(`Zernio analytics HTTP ${res.status} untuk ${accountId}`);
    }
    const data = await res.json();
    const posts = Array.isArray(data?.posts) ? data.posts : [];

    for (const post of posts) {
      if (post?.status !== 'published' || !post?._id) continue;
      const a = post.analytics || {};
      const impressions = Number(a.impressions || 0);
      const reach = Number(a.reach || 0);
      const views = Number(a.views || 0);
      const likes = Number(a.likes || 0);
      const comments = Number(a.comments || 0);
      const shares = Number(a.shares || 0);
      const saves = Number(a.saves || 0);
      const follows = Number(a.follows || 0);
      const profileViews = Number(a.profileViews || 0);
      const trafficScore = computeTrafficScore({
        impressions, reach, views, likes, comments, shares, saves, follows, profileViews,
      });

      const postKey = String(post._id);
      const content = String(post.content || '').trim();
      const postSnippet = normalizeSnippet(content);

      let matched = existingPublished.find((r) => r.zernio_post_id === postKey);
      if (!matched && postSnippet.length >= 16) {
        matched = existingPublished.find((r) => {
          if (r.account_role && r.account_role !== accountRole) return false;
          const capSnip = normalizeSnippet(r.caption);
          return capSnip && (capSnip.startsWith(postSnippet.slice(0, 32)) || postSnippet.startsWith(capSnip.slice(0, 32)));
        });
      }

      if (matched) {
        updateStmt.run(
          accountRole, postKey, impressions, reach, views, likes, comments,
          shares, saves, follows, profileViews, trafficScore, matched.id
        );
        matched.zernio_post_id = postKey;
        matched.account_role = accountRole;
        synced += 1;
      } else {
        const jobUid = `zernio_${postKey}`;
        const existingByUid = igDb.prepare('SELECT id FROM ig_jobs WHERE job_uid = ?').get(jobUid);
        if (existingByUid) {
          updateStmt.run(
            accountRole, postKey, impressions, reach, views, likes, comments,
            shares, saves, follows, profileViews, trafficScore, existingByUid.id
          );
          synced += 1;
        } else {
          insertStmt.run(
            jobUid,
            accountRole,
            extractTitle(content),
            content,
            postKey,
            impressions, reach, views, likes, comments,
            shares, saves, follows, profileViews, trafficScore,
            toSqliteDatetime(post.publishedAt || post.scheduledFor)
          );
          inserted += 1;
        }
      }
    }
  }

  return { synced, inserted, skipped: false };
}

/**
 * Ambil Top 10 tema postingan yang benar-benar ramai signifikan menggunakan filter h-index.
 */
export function getTopSignificantThemes({ accountRole = '', limit = 10 } = {}) {
  const rows = accountRole
    ? igDb
        .prepare(`
          SELECT id, account_role, post_type, title, caption, impressions, reach, views,
                 likes, comments, shares, saves, follows, profile_views, traffic_score
          FROM ig_jobs
          WHERE status = 'PUBLISHED' AND account_role = ? AND traffic_score > 0
          ORDER BY traffic_score DESC
        `)
        .all(accountRole)
    : igDb
        .prepare(`
          SELECT id, account_role, post_type, title, caption, impressions, reach, views,
                 likes, comments, shares, saves, follows, profile_views, traffic_score
          FROM ig_jobs
          WHERE status = 'PUBLISHED' AND traffic_score > 0
          ORDER BY traffic_score DESC
        `)
        .all();

  if (rows.length === 0) {
    return {
      themes: [],
      hEngagement: 0,
      hReachScaled: 0,
      minEngagement: 10,
      minReachViews: 100,
    };
  }

  const engagements = rows.map((r) => r.likes + r.comments + r.shares + r.saves + r.follows);
  const scaledReaches = rows.map((r) => Math.floor((r.reach + r.views) / 10));

  const hEngagement = computeHIndex(engagements);
  const hReachScaled = computeHIndex(scaledReaches);

  // Ambang signifikan dinamis: minimal 100 reach/views atau 10 engagement, dan naik otomatis mengikuti h-index
  const minEngagement = Math.max(10, hEngagement);
  const minReachViews = Math.max(100, hReachScaled * 10);

  const significant = rows
    .filter((r) => {
      const eng = r.likes + r.comments + r.shares + r.saves + r.follows;
      const rv = r.reach + r.views;
      return rv >= minReachViews || eng >= minEngagement;
    })
    .slice(0, limit);

  return {
    themes: significant,
    hEngagement,
    hReachScaled,
    minEngagement,
    minReachViews,
  };
}
