import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = '/root/marketing-mij/data';
const DB_PATH = path.join(DATA_DIR, 'fb_reels.db');

fs.mkdirSync(DATA_DIR, { recursive: true });

export const fbReelsDb = new DatabaseSync(DB_PATH);

export function initFbReelsDB() {
  fbReelsDb.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS fb_reels_ideas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL,
      header_top TEXT NOT NULL,
      header_sub TEXT NOT NULL,
      items_json TEXT NOT NULL,
      caption_text TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'NEW',
      error_message TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS fb_reels_jobs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      idea_id INTEGER,
      job_id TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      header_top TEXT NOT NULL,
      header_sub TEXT NOT NULL,
      items_json TEXT NOT NULL,
      caption_text TEXT NOT NULL DEFAULT '',
      pixabay_video_id TEXT NOT NULL DEFAULT '',
      pixabay_query TEXT NOT NULL DEFAULT '',
      music_file TEXT NOT NULL DEFAULT '',
      mp4_key TEXT NOT NULL DEFAULT '',
      video_url TEXT NOT NULL DEFAULT '',
      duration_sec REAL NOT NULL DEFAULT 20,
      status TEXT NOT NULL DEFAULT 'PENDING',
      fb_post_id TEXT NOT NULL DEFAULT '',
      scheduled_for TEXT NOT NULL DEFAULT '',
      error_message TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_fb_reels_ideas_status ON fb_reels_ideas(status);
    CREATE INDEX IF NOT EXISTS idx_fb_reels_status ON fb_reels_jobs(status);
    CREATE INDEX IF NOT EXISTS idx_fb_reels_created ON fb_reels_jobs(created_at);
  `);

  const cols = fbReelsDb.prepare('PRAGMA table_info(fb_reels_jobs)').all().map((c) => c.name);
  if (!cols.includes('idea_id')) {
    fbReelsDb.exec('ALTER TABLE fb_reels_jobs ADD COLUMN idea_id INTEGER');
  }
}
