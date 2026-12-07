import { ALLOWED_CHANNEL_IDS, CHANNELS, RULES, getMYTParts } from './config.js';

/**
 * Validasi payload postingan sebelum disimpan atau dikirim ke Buffer.
 * Mengembalikan { ok: boolean, errors: string[] }.
 */
export function validatePostContent({ accountRole, channelId, posts, mediaUrl }) {
  const errors = [];
  const cfg = CHANNELS[accountRole];

  if (!cfg) {
    errors.push(`Account role '${accountRole}' tidak valid.`);
    return { ok: false, errors };
  }

  if (channelId !== cfg.channelId || !ALLOWED_CHANNEL_IDS.has(channelId)) {
    errors.push(`Channel ID '${channelId}' ditolak oleh whitelist 3 akun Threads.`);
  }

  if (!Array.isArray(posts) || posts.length === 0) {
    errors.push('Konten posts minimal 1 segmen teks.');
  } else {
    posts.forEach((p, idx) => {
      const text = String(p || '').trim();
      if (!text) errors.push(`Post #${idx + 1} kosong.`);
      if (text.length > RULES.MAX_CHARS_PER_POST) {
        errors.push(`Post #${idx + 1} melebihi batas ${RULES.MAX_CHARS_PER_POST} karakter (${text.length} karakter).`);
      }
    });
  }

  if (mediaUrl && String(mediaUrl).trim() !== '') {
    if (!cfg.allowMedia) {
      errors.push(`Akun ${cfg.handle} diset 100% Text-Only dan tidak mengizinkan lampiran foto.`);
    }
    if (!/^https:\/\/.+/i.test(String(mediaUrl).trim())) {
      errors.push('media_url wajib berupa URL HTTPS publik yang valid.');
    }
  }

  return { ok: errors.length === 0, errors };
}

/**
 * Mengecek apakah sebuah item APPROVED boleh dipublish sekarang berdasarkan aturan:
 * - Active Window (08:30 - 21:30 MYT)
 * - Hari aktif akun (main: Sen/Rab/Jum, second: setiap hari)
 * - Kuota harian keras (main: 1/hari, second: 3/hari)
 * - Minimum gap 180 menit pada akun yang sama
 * - Minimum cross-account gap 45 menit
 */
export function checkPublishEligibility(db, item, now = new Date()) {
  if (item.status !== 'APPROVED') {
    return { eligible: false, reason: `Status bukan APPROVED (${item.status})` };
  }

  const cfg = CHANNELS[item.account_role];
  if (!cfg) return { eligible: false, reason: 'Role akun tidak dikenal' };

  const myt = getMYTParts(now);

  if (myt.minutesOfDay < RULES.ACTIVE_START_MINUTES || myt.minutesOfDay > RULES.ACTIVE_END_MINUTES) {
    return { eligible: false, reason: `Di luar jam tayang aktif 08:30-21:30 MYT (${myt.isoMYT})` };
  }

  if (!cfg.allowedDaysMYT.includes(myt.dayOfWeek)) {
    return { eligible: false, reason: `${cfg.handle} hanya tayang hari Senin/Rabu/Jumat` };
  }

  // Cek jika item punya scheduled_for di masa depan
  if (item.scheduled_for) {
    const schedTime = Date.parse(item.scheduled_for);
    if (!Number.isNaN(schedTime) && schedTime > now.getTime()) {
      return { eligible: false, reason: `Menunggu jadwal jitter: ${item.scheduled_for}` };
    }
  }

  // Hitung batas awal hari ini dalam UTC berdasarkan MYT
  const todayStartUTC = new Date(Date.parse(`${myt.dateStr}T00:00:00+08:00`)).toISOString();

  const publishedRows = db
    .prepare(`SELECT COALESCE(published_at, updated_at) AS ts FROM queue WHERE account_role = ? AND status IN ('PUBLISHED', 'SCHEDULED') AND COALESCE(published_at, updated_at) >= ? ORDER BY ts DESC`)
    .all(item.account_role, todayStartUTC);
  if (publishedRows.length >= cfg.maxPerDay) {
    return { eligible: false, reason: `Kuota harian ${cfg.handle} sudah penuh (${publishedRows.length}/${cfg.maxPerDay})` };
  }

  if (publishedRows.length > 0) {
    const lastTs = Date.parse(publishedRows[0].ts);
    const diffMin = (now.getTime() - lastTs) / 60000;
    if (diffMin < RULES.MIN_SAME_ACCOUNT_GAP_MINUTES) {
      return {
        eligible: false,
        reason: `Jeda minimal ${RULES.MIN_SAME_ACCOUNT_GAP_MINUTES} menit belum terpenuhi (baru ${Math.floor(diffMin)} menit)`,
      };
    }
  }

  // Cek cross-account gap antar semua akun aktif
  const lastOther = db
    .prepare(`SELECT account_role, COALESCE(published_at, updated_at) AS ts FROM queue WHERE account_role != ? AND status IN ('PUBLISHED', 'SCHEDULED') ORDER BY ts DESC LIMIT 1`)
    .get(item.account_role);

  if (lastOther?.ts) {
    const diffCross = (now.getTime() - Date.parse(lastOther.ts)) / 60000;
    if (diffCross < RULES.MIN_CROSS_ACCOUNT_GAP_MINUTES) {
      return {
        eligible: false,
        reason: `Isolasi antar akun: baru ${Math.floor(diffCross)} menit dari post ${lastOther.account_role} (min ${RULES.MIN_CROSS_ACCOUNT_GAP_MINUTES} menit)`,
      };
    }
  }

  return { eligible: true, reason: 'OK' };
}

/** Menghasilkan waktu jadwal dengan random jitter 15-75 menit ke depan. */
export function computeJitterTimestamp(now = new Date()) {
  const jitterMin =
    RULES.JITTER_MIN_MINUTES +
    Math.floor(Math.random() * (RULES.JITTER_MAX_MINUTES - RULES.JITTER_MIN_MINUTES + 1));
  return new Date(now.getTime() + jitterMin * 60000).toISOString();
}
