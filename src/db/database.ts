import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  key TEXT PRIMARY KEY,
  platform TEXT NOT NULL,
  external_id TEXT NOT NULL,
  username TEXT,
  first_name TEXT NOT NULL DEFAULT '',
  language_code TEXT,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  is_blocked INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_users_platform ON users(platform, external_id);

CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_key TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notes_user ON notes(user_key, created_at DESC);

CREATE TABLE IF NOT EXISTS reminders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_key TEXT NOT NULL,
  message TEXT NOT NULL,
  due_at INTEGER NOT NULL,
  recurrence TEXT NOT NULL DEFAULT 'none',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_reminders_due ON reminders(status, due_at);
CREATE INDEX IF NOT EXISTS idx_reminders_user ON reminders(user_key, status, due_at);
`;

/** True for a v0.1 database, where users had a numeric Telegram id. */
function hasLegacySchema(db: DatabaseSync): boolean {
  const table = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'users'").get();
  if (!table) return false;
  const columns = db.prepare('PRAGMA table_info(users)').all() as { name: string }[];
  return columns.some((c) => c.name === 'id') && !columns.some((c) => c.name === 'key');
}

/** Move old numeric Telegram rows to the new platform-aware tables. */
function migrateLegacy(db: DatabaseSync): void {
  db.exec('BEGIN');
  try {
    db.exec('DROP INDEX IF EXISTS idx_notes_user;');
    db.exec('DROP INDEX IF EXISTS idx_reminders_due;');
    db.exec('DROP INDEX IF EXISTS idx_reminders_user;');
    db.exec('ALTER TABLE users RENAME TO users_legacy;');
    db.exec('ALTER TABLE notes RENAME TO notes_legacy;');
    db.exec('ALTER TABLE reminders RENAME TO reminders_legacy;');
    db.exec(SCHEMA);
    db.exec(`
      INSERT INTO users (key, platform, external_id, username, first_name, language_code, created_at, last_seen_at, is_blocked)
      SELECT 'telegram:' || id, 'telegram', CAST(id AS TEXT), username, first_name, language_code, created_at, last_seen_at, is_blocked
      FROM users_legacy;
    `);
    db.exec(`
      INSERT INTO notes (id, user_key, text, created_at)
      SELECT id, 'telegram:' || user_id, text, created_at FROM notes_legacy;
    `);
    db.exec(`
      INSERT INTO reminders (id, user_key, message, due_at, recurrence, status, created_at)
      SELECT id, 'telegram:' || user_id, message, due_at, recurrence, status, created_at FROM reminders_legacy;
    `);
    db.exec('DROP TABLE users_legacy;');
    db.exec('DROP TABLE notes_legacy;');
    db.exec('DROP TABLE reminders_legacy;');
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function openDatabase(path: string): DatabaseSync {
  if (path !== ':memory:') {
    mkdirSync(dirname(path), { recursive: true });
  }
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  if (hasLegacySchema(db)) migrateLegacy(db);
  db.exec(SCHEMA);
  return db;
}
