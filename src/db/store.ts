import type { DatabaseSync } from 'node:sqlite';
import type { Recurrence } from '../lib/time.js';

export interface UserInfo {
  /** e.g. `telegram:123` or `whatsapp:989121234567` */
  key: string;
  platform: string;
  externalId: string;
  username?: string | undefined;
  firstName: string;
  languageCode?: string | undefined;
}

export interface NoteRow {
  id: number;
  user_key: string;
  text: string;
  created_at: number;
}

export interface ReminderRow {
  id: number;
  user_key: string;
  message: string;
  due_at: number;
  recurrence: Recurrence;
  status: 'pending' | 'sent' | 'cancelled';
  created_at: number;
}

export interface Stats {
  users: number;
  newToday: number;
  activeToday: number;
  active7d: number;
  blocked: number;
  notes: number;
  pendingReminders: number;
}

export interface PlatformCount {
  platform: string;
  n: number;
}

export const MAX_NOTES_PER_USER = 500;

/** Data access layer. All SQL lives here. */
export class Store {
  constructor(private readonly db: DatabaseSync) {}

  close(): void {
    this.db.close();
  }

  // --- users -------------------------------------------------------------

  /** Insert or update a user. Returns true when the user is new. */
  upsertUser(user: UserInfo, now: number = Date.now()): boolean {
    const existing = this.db.prepare('SELECT key FROM users WHERE key = ?').get(user.key);
    if (existing) {
      this.db
        .prepare(
          'UPDATE users SET platform = ?, external_id = ?, username = ?, first_name = ?, language_code = ?, last_seen_at = ?, is_blocked = 0 WHERE key = ?',
        )
        .run(
          user.platform,
          user.externalId,
          user.username ?? null,
          user.firstName,
          user.languageCode ?? null,
          now,
          user.key,
        );
      return false;
    }
    this.db
      .prepare(
        'INSERT INTO users (key, platform, external_id, username, first_name, language_code, created_at, last_seen_at, is_blocked) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)',
      )
      .run(
        user.key,
        user.platform,
        user.externalId,
        user.username ?? null,
        user.firstName,
        user.languageCode ?? null,
        now,
        now,
      );
    return true;
  }

  setBlocked(userKey: string, blocked: boolean): void {
    this.db.prepare('UPDATE users SET is_blocked = ? WHERE key = ?').run(blocked ? 1 : 0, userKey);
  }

  /** All user keys that have not blocked the bot. */
  allUserKeys(): string[] {
    const rows = this.db
      .prepare('SELECT key FROM users WHERE is_blocked = 0 ORDER BY created_at, key')
      .all() as { key: string }[];
    return rows.map((r) => r.key);
  }

  countUsers(): number {
    return (this.db.prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number }).n;
  }

  platformCounts(): PlatformCount[] {
    return this.db
      .prepare('SELECT platform, COUNT(*) AS n FROM users GROUP BY platform ORDER BY n DESC, platform')
      .all() as unknown as PlatformCount[];
  }

  stats(now: number = Date.now()): Stats {
    const dayAgo = now - 24 * 60 * 60 * 1000;
    const weekAgo = now - 7 * 24 * 60 * 60 * 1000;
    const row = this.db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM users) AS users,
           (SELECT COUNT(*) FROM users WHERE created_at >= ?) AS newToday,
           (SELECT COUNT(*) FROM users WHERE last_seen_at >= ?) AS activeToday,
           (SELECT COUNT(*) FROM users WHERE last_seen_at >= ?) AS active7d,
           (SELECT COUNT(*) FROM users WHERE is_blocked = 1) AS blocked,
           (SELECT COUNT(*) FROM notes) AS notes,
           (SELECT COUNT(*) FROM reminders WHERE status = 'pending') AS pendingReminders`,
      )
      .get(dayAgo, dayAgo, weekAgo) as unknown as Stats;
    return {
      users: Number(row.users),
      newToday: Number(row.newToday),
      activeToday: Number(row.activeToday),
      active7d: Number(row.active7d),
      blocked: Number(row.blocked),
      notes: Number(row.notes),
      pendingReminders: Number(row.pendingReminders),
    };
  }

  // --- notes -------------------------------------------------------------

  countNotes(userKey: string): number {
    return (
      this.db.prepare('SELECT COUNT(*) AS n FROM notes WHERE user_key = ?').get(userKey) as { n: number }
    ).n;
  }

  addNote(userKey: string, text: string, now: number = Date.now()): NoteRow | null {
    if (this.countNotes(userKey) >= MAX_NOTES_PER_USER) return null;
    const res = this.db
      .prepare('INSERT INTO notes (user_key, text, created_at) VALUES (?, ?, ?)')
      .run(userKey, text, now);
    const id = Number(res.lastInsertRowid);
    return { id, user_key: userKey, text, created_at: now };
  }

  listNotes(userKey: string, limit = 10, offset = 0): NoteRow[] {
    return this.db
      .prepare(
        'SELECT id, user_key, text, created_at FROM notes WHERE user_key = ? ORDER BY id DESC LIMIT ? OFFSET ?',
      )
      .all(userKey, limit, offset) as unknown as NoteRow[];
  }

  searchNotes(userKey: string, query: string, limit = 10): NoteRow[] {
    const escaped = query.replace(/[\\%_]/g, (c) => `\\${c}`);
    return this.db
      .prepare(
        "SELECT id, user_key, text, created_at FROM notes WHERE user_key = ? AND text LIKE ? ESCAPE '\\' ORDER BY id DESC LIMIT ?",
      )
      .all(userKey, `%${escaped}%`, limit) as unknown as NoteRow[];
  }

  deleteNote(userKey: string, noteId: number): boolean {
    const res = this.db.prepare('DELETE FROM notes WHERE id = ? AND user_key = ?').run(noteId, userKey);
    return Number(res.changes) > 0;
  }

  // --- reminders ---------------------------------------------------------

  addReminder(
    userKey: string,
    message: string,
    dueAt: number,
    recurrence: Recurrence,
    now: number = Date.now(),
  ): ReminderRow {
    const res = this.db
      .prepare(
        "INSERT INTO reminders (user_key, message, due_at, recurrence, status, created_at) VALUES (?, ?, ?, ?, 'pending', ?)",
      )
      .run(userKey, message, dueAt, recurrence, now);
    return {
      id: Number(res.lastInsertRowid),
      user_key: userKey,
      message,
      due_at: dueAt,
      recurrence,
      status: 'pending',
      created_at: now,
    };
  }

  dueReminders(now: number, limit = 50): ReminderRow[] {
    return this.db
      .prepare(
        "SELECT * FROM reminders WHERE status = 'pending' AND due_at <= ? ORDER BY due_at ASC LIMIT ?",
      )
      .all(now, limit) as unknown as ReminderRow[];
  }

  upcomingReminders(userKey: string, now: number, limit = 10): ReminderRow[] {
    return this.db
      .prepare(
        "SELECT * FROM reminders WHERE user_key = ? AND status = 'pending' AND due_at > ? ORDER BY due_at ASC LIMIT ?",
      )
      .all(userKey, now, limit) as unknown as ReminderRow[];
  }

  rescheduleReminder(id: number, nextDueAt: number): void {
    this.db.prepare('UPDATE reminders SET due_at = ? WHERE id = ?').run(nextDueAt, id);
  }

  completeReminder(id: number): void {
    this.db.prepare("UPDATE reminders SET status = 'sent' WHERE id = ?").run(id);
  }

  cancelReminder(userKey: string, id: number): boolean {
    const res = this.db
      .prepare("UPDATE reminders SET status = 'cancelled' WHERE id = ? AND user_key = ? AND status = 'pending'")
      .run(id, userKey);
    return Number(res.changes) > 0;
  }
}
