-- Cloudflare D1 schema for Kurdistan Historical Map Telegram Bot
-- Tables are also auto-created on first request by functions/_telegramD1Store.js

CREATE TABLE IF NOT EXISTS telegram_users (
  id TEXT PRIMARY KEY,
  telegram_id INTEGER NOT NULL,
  username TEXT DEFAULT '',
  first_name TEXT DEFAULT '',
  last_name TEXT DEFAULT '',
  is_bot INTEGER DEFAULT 0,
  language TEXT DEFAULT 'ckb',
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS telegram_chats (
  id TEXT PRIMARY KEY,
  telegram_id INTEGER NOT NULL,
  type TEXT DEFAULT 'unknown',
  title TEXT DEFAULT '',
  username TEXT DEFAULT '',
  language TEXT DEFAULT 'ckb',
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS telegram_broadcasted_topics (
  fact_id INTEGER PRIMARY KEY,
  lang TEXT NOT NULL,
  broadcasted_at TEXT NOT NULL,
  sent_users INTEGER DEFAULT 0,
  sent_groups INTEGER DEFAULT 0,
  failed_count INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS telegram_admin_auth (
  id TEXT PRIMARY KEY,
  passcode_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  claimed_at TEXT NOT NULL
);

