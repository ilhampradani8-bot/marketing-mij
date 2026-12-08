import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = '/root/marketing-mij/data';
const VIDEO_DB_PATH = path.join(DATA_DIR, 'video_engine.db');

fs.mkdirSync(DATA_DIR, { recursive: true });

export const videoDb = new DatabaseSync(VIDEO_DB_PATH);

export function initVideoDB() {
  videoDb.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS video_ideas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      hook_angle TEXT NOT NULL DEFAULT '',
      layman_analogy TEXT NOT NULL DEFAULT '',
      seo_keyword TEXT NOT NULL DEFAULT '',
      style_id TEXT NOT NULL DEFAULT 'auto',
      language TEXT NOT NULL DEFAULT 'id',
      status TEXT NOT NULL DEFAULT 'NEW',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS video_jobs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      idea_id INTEGER,
      job_id TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      style_id TEXT NOT NULL,
      mp4_key TEXT NOT NULL DEFAULT '',
      video_url TEXT NOT NULL DEFAULT '',
      watch_url TEXT NOT NULL DEFAULT '',
      caption_title TEXT NOT NULL DEFAULT '',
      caption_text TEXT NOT NULL DEFAULT '',
      hashtags TEXT NOT NULL DEFAULT '[]',
      duration_sec REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'PENDING',
      youtube_post_id TEXT NOT NULL DEFAULT '',
      error_message TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  try {
    videoDb.exec(`ALTER TABLE video_ideas ADD COLUMN last_job_id TEXT NOT NULL DEFAULT ''`);
  } catch {}
  try {
    videoDb.exec(`ALTER TABLE video_jobs ADD COLUMN tiktok_post_id TEXT NOT NULL DEFAULT ''`);
  } catch {}
  try {
    videoDb.exec(`ALTER TABLE video_jobs ADD COLUMN tiktok_status TEXT NOT NULL DEFAULT ''`);
  } catch {}
}
