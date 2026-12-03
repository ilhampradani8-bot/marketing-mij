-- D1 Schema for MIJ Digital Threads Marketing Engine (2 Accounts Only)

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
  cta_path TEXT NOT NULL DEFAULT 'mijdigital.my/kira',
  cta_keyword TEXT NOT NULL DEFAULT 'KIRA',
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

CREATE TABLE IF NOT EXISTS media_files (
  key TEXT PRIMARY KEY,
  content_type TEXT NOT NULL DEFAULT 'image/png',
  data_base64 TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_queue_status ON queue(status);
CREATE INDEX IF NOT EXISTS idx_queue_account_published ON queue(account_role, published_at);
CREATE INDEX IF NOT EXISTS idx_topics_active ON topics(is_active, used_count);
