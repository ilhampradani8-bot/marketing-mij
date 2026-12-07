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
  ig_main: {
    role: 'ig_main',
    service: 'instagram',
    tokenEnv: 'BUFFER_MAIN_SOCIAL_TOKEN',
    handle: '@mijdigital2026 (IG)',
    name: 'MIJ Digital (Instagram Utama)',
    channelId: '69efa15e5c4c051afae6fbc5',
    allowedDaysMYT: [1, 3, 5], // Senin, Rabu, Jumat (ikuti rilis project + foto)
    maxPerDay: 1,
    allowMedia: true,
    requireMedia: true, // Instagram wajib gambar
    enabled: true,
  },
  x_main: {
    role: 'x_main',
    service: 'twitter',
    tokenEnv: 'BUFFER_MAIN_SOCIAL_TOKEN',
    handle: '@mijdigital_my (X)',
    name: 'MIJ Digital (X Warm-Up)',
    channelId: '6b1635615ead0a865d3e6fba',
    allowedDaysMYT: [2, 5], // Hanya Selasa & Jumat (2x/minggu, anti-ban akun baru)
    maxPerDay: 1,
    allowMedia: true,
    requireMedia: false,
    enabled: true,
  },
  fb_main: {
    role: 'fb_main',
    service: 'facebook',
    tokenEnv: 'BUFFER_MAIN_SOCIAL_TOKEN',
    handle: 'MIJ Digital (FB Page)',
    name: 'MIJ Digital (Facebook Page - Standby)',
    channelId: '69efa7565c4c051afae62337',
    allowedDaysMYT: [1, 3, 5],
    maxPerDay: 1,
    allowMedia: true,
    requireMedia: false,
    enabled: false, // Standby sampai FB Page selesai dibuat/siap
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
