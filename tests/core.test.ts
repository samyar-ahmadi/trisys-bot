import { describe, expect, it } from 'vitest';
import { convert } from '../src/lib/keyboard-core/index.js';
import {
  addGregorianDays,
  epochFromZoned,
  formatDateTime,
  nextOccurrence,
  parseAbsoluteDate,
  parseReminderInput,
  parseTimeToken,
  zonedDate,
} from '../src/lib/time.js';
import { jalaliMonthLength, jalaliToGregorian } from '../src/lib/jalali.js';
import { RateLimiter } from '../src/lib/rate-limit.js';
import { openDatabase } from '../src/db/database.js';
import { Store } from '../src/db/store.js';
import { ReminderScheduler } from '../src/services/scheduler.js';
import { RateService } from '../src/services/rates.js';
import { MessengerError } from '../src/core/types.js';
import type { Config } from '../src/config.js';

const OFFSET = 210; // Tehran
// 2026-12-24 10:00 UTC = 13:30 Tehran
const NOW = Date.UTC(2026, 11, 24, 10, 0, 0);

describe('keyboard-core', () => {
  it('converts the wrong-layout sample', () => {
    const result = convert('sghl', 'auto');
    expect(result.text).toBe('سلام');
    expect(result.direction).toBe('en-to-fa');
  });

  it('converts Persian back to English keys', () => {
    const result = convert('سلام', 'auto');
    expect(result.text).toBe('sghl');
    expect(result.direction).toBe('fa-to-en');
  });
});

describe('date parsing', () => {
  it('parses Jalali and Gregorian dates by year', () => {
    expect(parseAbsoluteDate('1405/10/03')).toEqual({ jy: 1405, jm: 10, jd: 3 });
    expect(parseAbsoluteDate('2026-12-24')).toEqual({ gy: 2026, gm: 12, gd: 24 });
    expect(parseAbsoluteDate('1405/13/01')).toBeNull();
    expect(parseAbsoluteDate('salam')).toBeNull();
  });

  it('parses times and rejects bad ones', () => {
    expect(parseTimeToken('09:30')).toBe(570);
    expect(parseTimeToken('۲۳:۵۹')).toBe(1439);
    expect(parseTimeToken('25:00')).toBeNull();
    expect(parseTimeToken('9')).toBeNull();
  });
});

describe('formatDateTime', () => {
  it('formats a known Gregorian date in Jalali', () => {
    const text = formatDateTime(Date.UTC(2026, 11, 24, 9, 0), OFFSET);
    expect(text).toContain('پنجشنبه');
    expect(text).toContain('۳ دی ۱۴۰۵');
    expect(text).toContain('۱۲:۳۰');
  });
});

describe('parseReminderInput', () => {
  it('parses a Jalali date and time', () => {
    const res = parseReminderInput('1405/10/05 09:30 جلسه با تیم', {
      offsetMinutes: OFFSET,
      nowMs: NOW,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const expected = epochFromZoned(jalaliToGregorian(1405, 10, 5), 9 * 60 + 30, OFFSET);
    expect(res.value.dueMs).toBe(expected);
    expect(res.value.message).toBe('جلسه با تیم');
    expect(res.value.recurrence).toBe('none');
  });

  it('uses tomorrow for «فردا»', () => {
    const res = parseReminderInput('فردا 18:00 تماس با علی', { offsetMinutes: OFFSET, nowMs: NOW });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const expected = epochFromZoned(addGregorianDays(zonedDate(NOW, OFFSET), 1), 18 * 60, OFFSET);
    expect(res.value.dueMs).toBe(expected);
  });

  it('moves a time-only reminder that already passed to tomorrow', () => {
    const res = parseReminderInput('09:00 ورزش', { offsetMinutes: OFFSET, nowMs: NOW });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const expected = epochFromZoned(addGregorianDays(zonedDate(NOW, OFFSET), 1), 9 * 60, OFFSET);
    expect(res.value.dueMs).toBe(expected);
  });

  it('reads the daily keyword and defaults the time to 09:00', () => {
    const res = parseReminderInput('روزانه دارو', { offsetMinutes: OFFSET, nowMs: NOW });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.recurrence).toBe('daily');
    expect(res.value.message).toBe('دارو');
    expect(res.value.dueMs).toBe(epochFromZoned(addGregorianDays(zonedDate(NOW, OFFSET), 1), 9 * 60, OFFSET));
  });

  it('rejects a past date and a missing message', () => {
    expect(parseReminderInput('1405/01/01 09:00 قدیمی', { offsetMinutes: OFFSET, nowMs: NOW }).ok).toBe(false);
    expect(parseReminderInput('فردا 18:00', { offsetMinutes: OFFSET, nowMs: NOW }).ok).toBe(false);
  });
});

describe('nextOccurrence', () => {
  it('adds a day and keeps the local time', () => {
    const due = epochFromZoned({ gy: 2026, gm: 12, gd: 24 }, 8 * 60, OFFSET);
    expect(nextOccurrence('daily', due, OFFSET)).toBe(due + 24 * 60 * 60 * 1000);
  });

  it('clamps the day in a monthly repeat', () => {
    // 1405/06/31 is valid (first six months have 31 days); next month has 30.
    expect(jalaliMonthLength(1405, 6)).toBe(31);
    expect(jalaliMonthLength(1405, 7)).toBe(30);
    const due = epochFromZoned(jalaliToGregorian(1405, 6, 31), 8 * 60, OFFSET);
    const next = nextOccurrence('monthly', due, OFFSET);
    expect(next).toBe(epochFromZoned(jalaliToGregorian(1405, 7, 30), 8 * 60, OFFSET));
  });
});

describe('RateLimiter', () => {
  it('allows up to max actions per window', () => {
    const limiter = new RateLimiter(1000, 2);
    expect(limiter.check(1, 0)).toBe(true);
    expect(limiter.check(1, 100)).toBe(true);
    expect(limiter.check(1, 200)).toBe(false);
    expect(limiter.check(2, 200)).toBe(true);
    expect(limiter.check(1, 1200)).toBe(true);
  });
});

describe('Store', () => {
  const newStore = () => new Store(openDatabase(':memory:'));
  const user = (id: number, firstName: string, platform = 'telegram') => ({
    key: `${platform}:${id}`,
    platform,
    externalId: String(id),
    firstName,
  });

  it('tracks users and counts stats', () => {
    const store = newStore();
    expect(store.upsertUser(user(1, 'الف'), 1000)).toBe(true);
    expect(store.upsertUser(user(1, 'الف'), 4000)).toBe(false);
    store.upsertUser(user(2, 'ب'), 5000);
    store.upsertUser(user(3, 'ج', 'bale'), 5500);
    store.setBlocked('telegram:2', true);
    expect(store.allUserKeys()).toEqual(['telegram:1', 'bale:3']);
    const s = store.stats(6000);
    expect(s.users).toBe(3);
    expect(s.blocked).toBe(1);
    expect(store.platformCounts()).toEqual([
      { platform: 'telegram', n: 2 },
      { platform: 'bale', n: 1 },
    ]);
    store.close();
  });

  it('adds, lists, searches and deletes notes', () => {
    const store = newStore();
    const a = store.addNote('telegram:1', 'ایده‌ی پروژه‌ی جدید', 10);
    const b = store.addNote('telegram:1', 'خرید نان و 100% شیر', 20);
    store.addNote('telegram:2', 'یادداشت کاربر دیگر', 30);
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    expect(store.listNotes('telegram:1').map((n) => n.text)).toEqual([
      'خرید نان و 100% شیر',
      'ایده‌ی پروژه‌ی جدید',
    ]);
    expect(store.searchNotes('telegram:1', 'پروژه')).toHaveLength(1);
    expect(store.searchNotes('telegram:1', '100%')).toHaveLength(1);
    expect(store.searchNotes('telegram:1', '%')).toHaveLength(1);
    expect(store.deleteNote('telegram:2', a!.id)).toBe(false);
    expect(store.deleteNote('telegram:1', a!.id)).toBe(true);
    expect(store.countNotes('telegram:1')).toBe(1);
    store.close();
  });

  it('stores reminders and cancels them', () => {
    const store = newStore();
    const r = store.addReminder('telegram:1', 'ورزش', 5000, 'daily', 100);
    expect(store.dueReminders(4999)).toHaveLength(0);
    expect(store.dueReminders(5000)).toHaveLength(1);
    expect(store.cancelReminder('telegram:2', r.id)).toBe(false);
    expect(store.cancelReminder('telegram:1', r.id)).toBe(true);
    expect(store.dueReminders(6000)).toHaveLength(0);
    store.close();
  });
});

describe('ReminderScheduler', () => {
  const config = { tzOffsetMinutes: OFFSET } as Config;
  const newUser = { key: 'telegram:1', platform: 'telegram', externalId: '1', firstName: 'الف' };

  it('delivers a due reminder once', async () => {
    const store = new Store(openDatabase(':memory:'));
    store.upsertUser(newUser, NOW);
    store.addReminder('telegram:1', 'جلسه', NOW - 1000, 'none', NOW - 5000);
    const sent: { userKey: string; text: string }[] = [];
    const send = async (userKey: string, text: string) => {
      sent.push({ userKey, text });
    };
    const scheduler = new ReminderScheduler({ store, send, config, now: () => NOW });

    expect(await scheduler.tick()).toBe(1);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.userKey).toBe('telegram:1');
    expect(sent[0]!.text).toContain('جلسه');
    expect(store.dueReminders(NOW)).toHaveLength(0);
    expect(await scheduler.tick()).toBe(0);
    store.close();
  });

  it('reschedules a repeating reminder', async () => {
    const store = new Store(openDatabase(':memory:'));
    store.upsertUser(newUser, NOW);
    // 08:00 Tehran today (before NOW = 13:30 Tehran)
    const due = epochFromZoned(zonedDate(NOW, OFFSET), 8 * 60, OFFSET);
    store.addReminder('telegram:1', 'دارو', due, 'daily', NOW - 5000);
    const scheduler = new ReminderScheduler({ store, send: async () => undefined, config, now: () => NOW });

    expect(await scheduler.tick()).toBe(1);
    expect(store.dueReminders(NOW)).toHaveLength(0);
    const upcoming = store.upcomingReminders('telegram:1', NOW);
    expect(upcoming).toHaveLength(1);
    expect(upcoming[0]!.due_at).toBe(due + 24 * 60 * 60 * 1000);
    store.close();
  });

  it('marks a user as blocked when the platform reports a block', async () => {
    const store = new Store(openDatabase(':memory:'));
    store.upsertUser({ key: 'telegram:9', platform: 'telegram', externalId: '9', firstName: 'ب' }, NOW);
    store.addReminder('telegram:9', 'پیام', NOW - 1000, 'none', NOW - 5000);
    const send = async () => {
      throw new MessengerError('Forbidden: bot was blocked by the user', true);
    };
    const scheduler = new ReminderScheduler({ store, send, config, now: () => NOW });

    expect(await scheduler.tick()).toBe(0);
    expect(store.stats(NOW).blocked).toBe(1);
    expect(store.allUserKeys()).toEqual([]);
    store.close();
  });
});

describe('RateService', () => {
  it('parses and caches crypto prices', async () => {
    let calls = 0;
    const fakeFetch = (async () => {
      calls += 1;
      return new Response(
        JSON.stringify({
          bitcoin: { usd: 90000, usd_24h_change: -1.25 },
          ethereum: { usd: 3000.5, usd_24h_change: 0.5 },
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;
    const service = new RateService(fakeFetch, () => 1000);
    const first = await service.crypto();
    expect(first.find((c) => c.symbol === 'BTC')?.usd).toBe(90000);
    expect(first.find((c) => c.symbol === 'BTC')?.change24h).toBe(-1.25);
    await service.crypto();
    expect(calls).toBe(1);
  });

  it('parses fiat rates', async () => {
    const fakeFetch = (async () =>
      new Response(
        JSON.stringify({ result: 'success', rates: { EUR: 0.92, GBP: 0.79, TRY: 35 } }),
        { status: 200 },
      )) as unknown as typeof fetch;
    const service = new RateService(fakeFetch, () => 1000);
    const rates = await service.fiat();
    expect(rates.find((r) => r.code === 'EUR')?.perUsd).toBe(0.92);
    expect(rates.map((r) => r.code)).toEqual(['EUR', 'GBP', 'TRY']);
  });

  it('returns stale data when the API fails after the cache expired', async () => {
    let now = 0;
    let fail = false;
    const fakeFetch = (async () => {
      if (fail) throw new Error('network down');
      return new Response(JSON.stringify({ result: 'success', rates: { EUR: 0.9 } }), { status: 200 });
    }) as unknown as typeof fetch;
    const service = new RateService(fakeFetch, () => now);
    const first = await service.fiat();
    fail = true;
    now = 60 * 60 * 1000;
    const second = await service.fiat();
    expect(second).toEqual(first);
  });
});
