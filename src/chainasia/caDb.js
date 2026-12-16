import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = '/root/marketing-mij/data';
fs.mkdirSync(DATA_DIR, { recursive: true });

export const CA_DB_PATH = path.join(DATA_DIR, 'ig_chainasia.db');
export const caDb = new DatabaseSync(CA_DB_PATH);

export function initChainAsiaDB() {
  caDb.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS ca_ideas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_type TEXT NOT NULL DEFAULT 'carousel',
      theme TEXT NOT NULL,
      pillar TEXT NOT NULL DEFAULT 'International Research',
      hook TEXT NOT NULL,
      angle TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'PENDING',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ca_jobs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_uid TEXT NOT NULL UNIQUE,
      idea_id INTEGER,
      post_type TEXT NOT NULL DEFAULT 'carousel',
      theme_style TEXT NOT NULL DEFAULT 'emerald-ink',
      title TEXT NOT NULL,
      caption TEXT NOT NULL,
      slides_json TEXT NOT NULL DEFAULT '[]',
      media_urls_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'READY',
      buffer_post_id TEXT DEFAULT '',
      scheduled_for TEXT DEFAULT '',
      error_message TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ca_news_articles (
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

    CREATE INDEX IF NOT EXISTS idx_ca_ideas_status ON ca_ideas(status);
    CREATE INDEX IF NOT EXISTS idx_ca_jobs_status ON ca_jobs(status);
  `);
}
