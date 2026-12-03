/**
 * Konfigurasi ketat 2 akun Threads MIJ Digital.
 * Channel non-Threads (seperti Twitter/X) tidak diizinkan di sini.
 */

export const CHANNELS = {
  main: {
    role: 'main',
    handle: '@mijdigital.my',
    name: 'MIJ Digital (Utama - Berwibawa)',
    channelId: '6b114d1d8541f09ecb2e2953',
    allowedDaysMYT: [1, 3, 5], // Senin, Rabu, Jumat
    maxPerDay: 1,
    allowMedia: true,
    requireMediaRecommended: true,
  },
  second: {
    role: 'second',
    handle: '@notabisnis_mij',
    name: 'Nota Bisnes MY (Second - Bisnis & Operasi)',
    channelId: '6b11518a8541f09ecb2e6038',
    allowedDaysMYT: [0, 1, 2, 3, 4, 5, 6], // Setiap hari
    maxPerDay: 2,
    allowMedia: false,
    requireMediaRecommended: false,
  },
  design: {
    role: 'design',
    handle: '@chainasiaconnect.co.id',
    name: 'ChainAsia Connect (Second - Website Design)',
    channelId: '6b1198338541f09ecb3249c4',
    allowedDaysMYT: [0, 1, 2, 3, 4, 5, 6], // Setiap hari
    maxPerDay: 2,
    allowMedia: false,
    requireMediaRecommended: false,
  },
};

export const ALLOWED_CHANNEL_IDS = new Set([
  CHANNELS.main.channelId,
  CHANNELS.second.channelId,
  CHANNELS.design.channelId,
]);

export const RULES = {
  MYT_OFFSET_MS: 8 * 60 * 60 * 1000, // Asia/Kuala_Lumpur (UTC+8)
  ACTIVE_START_MINUTES: 8 * 60 + 30, // 08:30 MYT
  ACTIVE_END_MINUTES: 21 * 60 + 30,  // 21:30 MYT
  MIN_SAME_ACCOUNT_GAP_MINUTES: 180, // 3 jam antar post di akun yang sama
  MIN_CROSS_ACCOUNT_GAP_MINUTES: 45, // 45 menit selisih antara main & second
  MAX_CHARS_PER_POST: 500,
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
