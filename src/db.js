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
      media_urls_json TEXT NOT NULL DEFAULT '[]',
      links_json TEXT NOT NULL DEFAULT '[]',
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
      account_role TEXT NOT NULL CHECK(account_role IN ('main', 'second', 'design', 'ig_main', 'x_main', 'x_system', 'fb_main', 'gbp_main')),
      channel_id TEXT NOT NULL,
      source_type TEXT NOT NULL CHECK(source_type IN ('project', 'topic', 'manual', 'content')),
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
    CREATE TABLE IF NOT EXISTS media_contents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'general',
      image_url TEXT NOT NULL DEFAULT '',
      media_urls_json TEXT NOT NULL DEFAULT '[]',
      links_json TEXT NOT NULL DEFAULT '[]',
      used_count INTEGER NOT NULL DEFAULT 0,
      last_used_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  try {
    db.exec("ALTER TABLE media_contents ADD COLUMN media_urls_json TEXT NOT NULL DEFAULT '[]'");
  } catch {}
  try {
    db.exec("ALTER TABLE media_contents ADD COLUMN links_json TEXT NOT NULL DEFAULT '[]'");
  } catch {}
  try {
    db.exec("ALTER TABLE projects ADD COLUMN media_urls_json TEXT NOT NULL DEFAULT '[]'");
  } catch {}
  try {
    db.exec("ALTER TABLE projects ADD COLUMN links_json TEXT NOT NULL DEFAULT '[]'");
  } catch {}

  try {
    db.exec("ALTER TABLE queue ADD COLUMN buffer_status TEXT DEFAULT ''");
  } catch {
    // Kolom sudah ada
  }

  // Migrasi CHECK constraint lama pada queue agar mendukung gbp_main & source_type 'content'
  const tableSql = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='queue'").get()?.sql || '';
  if (tableSql && !tableSql.includes("'gbp_main'")) {
    db.exec(`
      PRAGMA foreign_keys=OFF;
      BEGIN TRANSACTION;
      CREATE TABLE queue_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        account_role TEXT NOT NULL CHECK(account_role IN ('main', 'second', 'design', 'ig_main', 'x_main', 'x_system', 'fb_main', 'gbp_main')),
        channel_id TEXT NOT NULL,
        source_type TEXT NOT NULL CHECK(source_type IN ('project', 'topic', 'manual', 'content')),
        source_id INTEGER DEFAULT NULL,
        posts_json TEXT NOT NULL,
        topic_tag TEXT DEFAULT '',
        media_url TEXT DEFAULT '',
        status TEXT NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT', 'APPROVED', 'SCHEDULED', 'PUBLISHED', 'FAILED', 'REJECTED')),
        scheduled_for TEXT DEFAULT NULL,
        published_at TEXT DEFAULT NULL,
        buffer_post_id TEXT DEFAULT '',
        buffer_status TEXT DEFAULT '',
        error_message TEXT DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO queue_new (id, account_role, channel_id, source_type, source_id, posts_json, topic_tag, media_url, status, scheduled_for, published_at, buffer_post_id, buffer_status, error_message, created_at, updated_at)
      SELECT id, account_role, channel_id, source_type, source_id, posts_json, COALESCE(topic_tag,''), COALESCE(media_url,''), status, scheduled_for, published_at, COALESCE(buffer_post_id,''), COALESCE(buffer_status,''), COALESCE(error_message,''), created_at, updated_at FROM queue;
      DROP TABLE queue;
      ALTER TABLE queue_new RENAME TO queue;
      COMMIT;
      PRAGMA foreign_keys=ON;
    `);
  }

  const designTopics = db.prepare("SELECT COUNT(*) AS c FROM topics WHERE pillar = 'design'").get().c;
  if (designTopics === 0) {
    const ins = db.prepare('INSERT INTO topics (pillar, title, angle, cta_path, cta_keyword) VALUES (?, ?, ?, ?, ?)');
    ins.run('design', 'Why Slow Template Websites Kill B2B Trust in 5 Seconds', 'Bloated WordPress templates hurt mobile speed, Core Web Vitals, and client credibility compared to clean custom web design.', 'mijdigital.my', 'RUJUKAN');
    ins.run('design', 'Mobile-First UI/UX Mistakes Costing Malaysian Businesses Leads', 'Tiny buttons, cluttered layouts, and buried contact flows make mobile visitors bounce before enquiring.', 'mijdigital.my', 'DISKUSI');
    ins.run('design', 'Custom Web Design vs Cheap RM300 Templates', 'Why serious SMEs and clinics outgrow generic templates and need conversion-focused UI architecture.', 'mijdigital.my', 'RUJUKAN');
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
