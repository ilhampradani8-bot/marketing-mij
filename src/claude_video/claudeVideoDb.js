import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export const CLAUDE_VIDEO_DIR = '/root/marketing-mij/data/claude_video';
export const CLAUDE_INBOX_DIR = path.join(CLAUDE_VIDEO_DIR, 'inbox');
export const CLAUDE_OUTPUT_DIR = path.join(CLAUDE_VIDEO_DIR, 'output');
const DB_PATH = '/root/marketing-mij/data/claude_video.db';

fs.mkdirSync(CLAUDE_INBOX_DIR, { recursive: true });
fs.mkdirSync(CLAUDE_OUTPUT_DIR, { recursive: true });

export const claudeVideoDb = new DatabaseSync(DB_PATH);

export function initClaudeVideoDB() {
  claudeVideoDb.exec(`
    CREATE TABLE IF NOT EXISTS cv_ideas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      pillar TEXT DEFAULT 'cyber_digital_system',
      language TEXT DEFAULT 'id',
      script_json TEXT NOT NULL,
      full_prompt TEXT NOT NULL,
      caption_text TEXT DEFAULT '',
      hashtags_json TEXT DEFAULT '[]',
      status TEXT DEFAULT 'NEW',
      error_message TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS cv_jobs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      idea_id INTEGER DEFAULT 0,
      title TEXT NOT NULL,
      prompt_text TEXT NOT NULL,
      inbox_file TEXT DEFAULT '',
      video_path TEXT DEFAULT '',
      video_url TEXT DEFAULT '',
      caption_text TEXT DEFAULT '',
      hashtags_json TEXT DEFAULT '[]',
      duration_sec REAL DEFAULT 0,
      width INTEGER DEFAULT 0,
      height INTEGER DEFAULT 0,
      target_channels TEXT DEFAULT 'reels,tiktok',
      status TEXT DEFAULT 'PENDING',
      error_message TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS cv_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);
}

export const DEFAULT_CLAUDE_VIDEO_CONFIG = {
  skillTag: '/3d-engineering-video',
  concept: 'What If / Bagaimana Jika? (ide sederhana -> muncul masalah bertahap -> diselesaikan -> final reveal spektakuler -> ending satisfying)',
  sceneCount: 7,
  withoutHiggsfield: true,
  withoutAudio: true,
  continuityRule: 'Pertahankan SATU lokasi, bentuk bangunan, dan objek utama yang sama dari Scene 1 sampai akhir agar perubahan pembangunan bertahap tersambung nyata.',
  extraDirectives: 'Just make it. Tanpa Higgsfield dan tanpa suara/narasi agar cepat — langsung render sampai jadi file MP4 (jangan bertanya balik).',
};

export function getClaudeVideoConfig() {
  const rows = claudeVideoDb.prepare('SELECT key, value FROM cv_settings').all();
  const cfg = { ...DEFAULT_CLAUDE_VIDEO_CONFIG };
  for (const r of rows) {
    try {
      cfg[r.key] = JSON.parse(r.value);
    } catch {
      cfg[r.key] = r.value;
    }
  }
  return cfg;
}

export function saveClaudeVideoConfig(patch = {}) {
  const allowed = new Set(Object.keys(DEFAULT_CLAUDE_VIDEO_CONFIG));
  const stmt = claudeVideoDb.prepare(
    `INSERT INTO cv_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  );
  for (const [k, v] of Object.entries(patch || {})) {
    if (!allowed.has(k) || v === undefined) continue;
    stmt.run(k, JSON.stringify(v));
  }
  return getClaudeVideoConfig();
}
