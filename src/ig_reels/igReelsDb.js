import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = '/root/marketing-mij/data';
const DB_PATH = path.join(DATA_DIR, 'ig_reels.db');

fs.mkdirSync(DATA_DIR, { recursive: true });

export const igReelsDb = new DatabaseSync(DB_PATH);

export function initIgReelsDB() {
  igReelsDb.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS ig_reels_daily (
      date_str TEXT PRIMARY KEY,
      target_count INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ig_reels_jobs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fb_job_id TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      header_sub TEXT NOT NULL,
      caption_text TEXT NOT NULL DEFAULT '',
      video_url TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'SCHEDULED',
      ig_post_id TEXT NOT NULL DEFAULT '',
      error_message TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_ig_reels_status ON ig_reels_jobs(status);
    CREATE INDEX IF NOT EXISTS idx_ig_reels_created ON ig_reels_jobs(created_at);
  `);
}
