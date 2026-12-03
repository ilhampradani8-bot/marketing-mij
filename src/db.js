import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve('/root/marketing-mij/data');
const MEDIA_DIR = path.join(DATA_DIR, 'media');
fs.mkdirSync(MEDIA_DIR, { recursive: true });

export const db = new DatabaseSync(path.join(DATA_DIR, 'marketing.db'));

export function initDB() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      client_type TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'business_system',
      problem_solved TEXT NOT NULL,
      solution_summary TEXT NOT NULL,
      result_metric TEXT DEFAULT '',
      live_url TEXT DEFAULT 'https://mijdigital.my',
      image_url TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active',
      is_pushed INTEGER NOT NULL DEFAULT 0,
      pushed_at TEXT DEFAULT NULL,
      used_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS topics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pillar TEXT NOT NULL DEFAULT 'business_system',
      title TEXT NOT NULL,
      angle TEXT NOT NULL,
      cta_path TEXT NOT NULL DEFAULT 'mijdigital.my',
      cta_keyword TEXT NOT NULL DEFAULT 'RUJUKAN',
      used_count INTEGER NOT NULL DEFAULT 0,
      last_used_at TEXT DEFAULT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS queue (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_role TEXT NOT NULL CHECK(account_role IN ('main', 'second')),
      channel_id TEXT NOT NULL,
      source_type TEXT NOT NULL CHECK(source_type IN ('project', 'topic', 'manual')),
      source_id INTEGER DEFAULT NULL,
      posts_json TEXT NOT NULL,
      topic_tag TEXT DEFAULT '',
      media_url TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT', 'APPROVED', 'SCHEDULED', 'PUBLISHED', 'FAILED', 'REJECTED')),
      scheduled_for TEXT DEFAULT NULL,
      published_at TEXT DEFAULT NULL,
      buffer_post_id TEXT DEFAULT '',
      error_message TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      level TEXT NOT NULL DEFAULT 'INFO',
      action TEXT NOT NULL,
      account_role TEXT DEFAULT '',
      detail TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS kv_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS daily_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      plan_date TEXT NOT NULL,
      account_role TEXT NOT NULL,
      planned_title TEXT NOT NULL,
      planned_theme TEXT NOT NULL,
      seo_keywords TEXT DEFAULT '',
      mod_cta TEXT DEFAULT 'DISKUSI',
      status TEXT NOT NULL DEFAULT 'PLANNED',
      queue_id INTEGER DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  try {
    db.exec("ALTER TABLE queue ADD COLUMN buffer_status TEXT DEFAULT ''");
  } catch {
    // Kolom sudah ada
  }

  const topicCount = db.prepare('SELECT COUNT(*) AS c FROM topics').get().c;
  if (topicCount === 0) {
    const seedStmt = db.prepare(
      'INSERT INTO topics (pillar, title, angle, cta_path, cta_keyword) VALUES (?, ?, ?, ?, ?)'
    );
    const seeds = [
      ['business_system', 'Booking Klinik & Servis via WhatsApp Manual', 'Kebocoran masa, rekod bertindih, dan data pelanggan hilang dalam telefon peribadi staf bila guna WhatsApp manual.', 'mijdigital.my', 'RUJUKAN'],
      ['business_system', 'Kos Tersembunyi Pengurusan Staf & Rekod Excel', 'Pemilik bisnes rugi puluhan jam sebulan hanya untuk salin data pelanggan dari chat ke Excel secara manual.', 'mijdigital.my', 'DISKUSI'],
      ['corporate', 'Website Lambat = Hilang Tender & Klien Korporat', 'Pelanggan korporat menilai kredibiliti syarikat dalam 5 saat pertama. Website template berat dan lambat membuatkan klien beralih ke pesaing.', 'mijdigital.my', 'RUJUKAN'],
      ['corporate', 'Kenapa Template Murah Merosakkan Imej Syarikat Mapan', 'Bisnes bernilai ratusan ribu ringgit tapi guna website RM300 yang sama seperti beribu kedai lain di internet.', 'mijdigital.my', 'DISKUSI'],
      ['personal', 'Apa Klien Jumpa Bila Google Nama Anda Hari Ini?', 'Doktor, peguam, konsultan & ejen hartanah sering hilang prospek besar kerana hanya ada profil media sosial tanpa laman web rasmi.', 'mijdigital.my', 'RUJUKAN'],
      ['personal', 'Beza Profesional Biasa vs Pakar Rujukan di Malaysia', 'Website personal branding bukan sekadar kad nama digital—ia menapis prospek berkualiti sebelum mereka WhatsApp anda.', 'mijdigital.my', 'DISKUSI'],
    ];
    for (const s of seeds) seedStmt.run(...s);
  }
}

export { MEDIA_DIR };
