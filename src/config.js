/**
 * Konfigurasi multi-platform MIJ Digital:
 * - Token 1 (BUFFER_API_TOKEN): 3 akun Threads (@mijdigital.my, @notabisnis_mij, @chainasiaconnect.co.id)
 * - Token 2 (BUFFER_MAIN_SOCIAL_TOKEN): Akun Utama di Instagram, Facebook Page (standby), dan X/Twitter (warm-up)
 */

export const CHANNELS = {
  main: {
    role: 'main',
    service: 'threads',
    tokenEnv: 'BUFFER_API_TOKEN',
    handle: '@mijdigital.my (Threads)',
    name: 'MIJ Digital (Threads Utama)',
    channelId: '6b114d1d8541f09ecb2e2953',
    allowedDaysMYT: [1, 3, 5], // Senin, Rabu, Jumat
    maxPerDay: 1,
    allowMedia: true,
    requireMedia: false,
    enabled: true,
  },
  second: {
    role: 'second',
    service: 'threads',
    tokenEnv: 'BUFFER_API_TOKEN',
    handle: '@notabisnis_mij (Threads)',
    name: 'Nota Bisnes MY (Threads Bisnis)',
    channelId: '6b11518a8541f09ecb2e6038',
    allowedDaysMYT: [0, 1, 2, 3, 4, 5, 6],
    maxPerDay: 2,
    allowMedia: false,
    requireMedia: false,
    enabled: true,
  },
  design: {
    role: 'design',
    service: 'threads',
    tokenEnv: 'BUFFER_API_TOKEN',
    handle: '@chainasiaconnect.co.id (Threads)',
    name: 'ChainAsia Connect (Threads Design)',
    channelId: '6b1198338541f09ecb3249c4',
    allowedDaysMYT: [0, 1, 2, 3, 4, 5, 6],
    maxPerDay: 2,
    allowMedia: false,
    requireMedia: false,
    enabled: true,
  },
  x_main: {
    role: 'x_main',
    service: 'twitter',
    tokenEnv: 'BUFFER_MAIN_SOCIAL_TOKEN',
    handle: '@mijdigital_my (X)',
    name: 'MIJ Digital (X Utama - Warm-Up)',
    channelId: '6b1635615ead0a865d3e6fba',
    allowedDaysMYT: [2, 5], // Selasa & Jumat (2x/minggu warm-up akun baru)
    maxPerDay: 1,
    allowMedia: true,
    requireMedia: false,
    enabled: true,
  },
  x_system: {
    role: 'x_system',
    service: 'twitter',
    tokenEnv: 'BUFFER_MAIN_SOCIAL_TOKEN',
    handle: '@systemmij (X)',
    name: 'System MIJ (X Second - Business Systems)',
    channelId: '6b1654875ead0a865d406deb',
    allowedDaysMYT: [1, 4], // Senin & Kamis (2x/minggu warm-up akun baru, terpisah dari x_main)
    maxPerDay: 1,
    allowMedia: false,
    requireMedia: false,
    enabled: true,
  },
  fb_main: {
    role: 'fb_main',
    service: 'facebook',
    tokenEnv: 'BUFFER_MAIN_SOCIAL_TOKEN',
    handle: 'MIJ Digital (FB Page)',
    name: 'MIJ Digital (Facebook Page Utama)',
    channelId: '69efa7565c4c051afae62337',
    allowedDaysMYT: [0, 1, 2, 3, 4, 5, 6], // Setiap hari
    maxPerDay: 2,
    allowMedia: true,
    requireMedia: false,
    enabled: true, // Aktif
  },
  gbp_main: {
    role: 'gbp_main',
    service: 'googlebusiness',
    tokenEnv: 'BUFFER_GBP_TOKEN',
    handle: 'MIJ Digital ENT (GBP)',
    name: 'MIJ Digital ENT (Google Business)',
    channelId: '6b16a2185ead0a865d43d921',
    allowedDaysMYT: [2, 4], // Selasa & Kamis (2x/minggu)
    maxPerDay: 1,
    allowMedia: true,
    requireMedia: false,
    enabled: true,
  },
  yt_main: {
    role: 'yt_main',
    service: 'youtube',
    tokenEnv: 'BUFFER_GBP_TOKEN',
    handle: 'MIJ Digital (YouTube Shorts)',
    name: 'MIJ Digital (YouTube)',
    channelId: '6b16c9635ead0a865d45c90f',
    allowedDaysMYT: [0, 1, 2, 3, 4, 5, 6],
    maxPerDay: 3,
    allowMedia: true,
    requireMedia: true,
    enabled: true,
  },
  tt_main: {
    role: 'tt_main',
    service: 'tiktok',
    tokenEnv: 'BUFFER_GBP_TOKEN',
    handle: 'MIJ Digital (TikTok)',
    name: 'MIJ Digital (TikTok)',
    channelId: '6b17afa15ead0a865d54e01b',
    allowedDaysMYT: [0, 1, 2, 3, 4, 5, 6],
    maxPerDay: 3,
    allowMedia: true,
    requireMedia: true,
    enabled: true,
  },
  ig_main: {
    role: 'ig_main',
    service: 'instagram',
    tokenEnv: 'BUFFER_IG_TOKEN',
    handle: '@mijdigital2026 (Instagram)',
    name: 'MIJ Digital (Instagram Photo & Slide)',
    channelId: '6b1ff2face80d47a49affc35',
    allowedDaysMYT: [0, 1, 2, 3, 4, 5, 6],
    maxPerDay: 2,
    allowMedia: true,
    requireMedia: true,
    enabled: true,
  },
  ig_chainasia: {
    role: 'ig_chainasia',
    service: 'instagram',
    tokenEnv: 'BUFFER_IG_TOKEN',
    handle: '@chainasiaconnect.co.id (Instagram)',
    name: 'ChainAsia Connect (Instagram Research & Web)',
    channelId: '6b200c76b77058c040bded82',
    allowedDaysMYT: [0, 1, 2, 3, 4, 5, 6],
    maxPerDay: 2,
    allowMedia: true,
    requireMedia: true,
    enabled: true,
  },
};

export const ALLOWED_CHANNEL_IDS = new Set(
  Object.values(CHANNELS).map((c) => c.channelId)
);

export const RULES = {
  MYT_OFFSET_MS: 8 * 60 * 60 * 1000, // Asia/Kuala_Lumpur (UTC+8)
  ACTIVE_START_MINUTES: 8 * 60 + 30, // 08:30 MYT
  ACTIVE_END_MINUTES: 21 * 60 + 30,  // 21:30 MYT
  MIN_SAME_ACCOUNT_GAP_MINUTES: 180, // 3 jam antar post di akun yang sama
  MIN_CROSS_ACCOUNT_GAP_MINUTES: 45, // 45 menit antar post Threads
  MAX_CHARS_PER_POST: 500,
  MAX_CHARS_TWITTER: 260,
  MAX_CHARS_FACEBOOK: 2000,
  MAX_CHARS_GBP: 1400,
  MAX_CHARS_INSTAGRAM: 2100,
  JITTER_MIN_MINUTES: 15,
  JITTER_MAX_MINUTES: 75,
};

/** Mengembalikan komponen waktu MYT (UTC+8) dari Date object. */
export function getMYTParts(date = new Date()) {
  const myt = new Date(date.getTime() + RULES.MYT_OFFSET_MS);
  const year = myt.getUTCFullYear();
  const month = String(myt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(myt.getUTCDate()).padStart(2, '0');
  const hour = myt.getUTCHours();
  const minute = myt.getUTCMinutes();
  return {
    dateStr: `${year}-${month}-${day}`,
    dayOfWeek: myt.getUTCDay(), // 0=Min, 1=Sen ... 6=Sab
    minutesOfDay: hour * 60 + minute,
    isoMYT: `${year}-${month}-${day} ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} MYT`,
  };
}
