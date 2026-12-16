import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = '/root/marketing-mij/data';
fs.mkdirSync(DATA_DIR, { recursive: true });

export const IG_DB_PATH = path.join(DATA_DIR, 'ig_engine.db');
export const igDb = new DatabaseSync(IG_DB_PATH);

export function initInstagramDB() {
  igDb.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS ig_ideas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_type TEXT NOT NULL DEFAULT 'carousel',
      theme TEXT NOT NULL,
      pillar TEXT NOT NULL DEFAULT 'Systems & Automation',
      hook TEXT NOT NULL,
      angle TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'PENDING',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ig_jobs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_uid TEXT NOT NULL UNIQUE,
      idea_id INTEGER,
      post_type TEXT NOT NULL DEFAULT 'carousel',
      theme_style TEXT NOT NULL DEFAULT 'obsidian-gold',
      title TEXT NOT NULL,
      caption TEXT NOT NULL,
      first_comment TEXT NOT NULL DEFAULT '',
      slides_json TEXT NOT NULL DEFAULT '[]',
      media_urls_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'READY',
      buffer_post_id TEXT DEFAULT '',
      scheduled_for TEXT DEFAULT '',
      error_message TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_ig_ideas_status ON ig_ideas(status);
    CREATE INDEX IF NOT EXISTS idx_ig_jobs_status ON ig_jobs(status);

    CREATE TABLE IF NOT EXISTS ig_news_articles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source_type TEXT NOT NULL DEFAULT 'google_alert',
      title TEXT NOT NULL,
      url TEXT NOT NULL UNIQUE,
      source_name TEXT DEFAULT '',
      image_url TEXT DEFAULT '',
      snippet TEXT DEFAULT '',
      job_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const existingCols = new Set(
    igDb.prepare('PRAGMA table_info(ig_jobs)').all().map((c) => c.name)
  );
  const analyticsCols = [
    ['account_role', "TEXT NOT NULL DEFAULT 'ig_main'"],
    ['zernio_post_id', "TEXT DEFAULT ''"],
    ['impressions', 'INTEGER NOT NULL DEFAULT 0'],
    ['reach', 'INTEGER NOT NULL DEFAULT 0'],
    ['views', 'INTEGER NOT NULL DEFAULT 0'],
    ['likes', 'INTEGER NOT NULL DEFAULT 0'],
    ['comments', 'INTEGER NOT NULL DEFAULT 0'],
    ['shares', 'INTEGER NOT NULL DEFAULT 0'],
    ['saves', 'INTEGER NOT NULL DEFAULT 0'],
    ['follows', 'INTEGER NOT NULL DEFAULT 0'],
    ['profile_views', 'INTEGER NOT NULL DEFAULT 0'],
    ['traffic_score', 'INTEGER NOT NULL DEFAULT 0'],
    ['analytics_synced_at', "TEXT DEFAULT ''"],
  ];
  for (const [col, def] of analyticsCols) {
    if (!existingCols.has(col)) {
      igDb.exec(`ALTER TABLE ig_jobs ADD COLUMN ${col} ${def};`);
    }
  }

  const ideaCols = new Set(
    igDb.prepare('PRAGMA table_info(ig_ideas)').all().map((c) => c.name)
  );
  if (!ideaCols.has('account_role')) {
    igDb.exec("ALTER TABLE ig_ideas ADD COLUMN account_role TEXT NOT NULL DEFAULT 'ig_main';");
  }

  igDb.exec(`
    CREATE INDEX IF NOT EXISTS idx_ig_jobs_traffic ON ig_jobs(traffic_score DESC);
    CREATE INDEX IF NOT EXISTS idx_ig_jobs_role_status ON ig_jobs(account_role, status);
    CREATE INDEX IF NOT EXISTS idx_ig_ideas_role_status ON ig_ideas(account_role, status);
  `);
}
