/**
 * Date and time helpers for the bot: converts epoch milliseconds to and from
 * Jalali dates using a fixed UTC offset, and parses short user input such as
 * «1405/10/05 09:30» or «فردا 18:00» for reminders.
 */

import { toLatinDigits, toPersianDigits } from './digits.js';
import {
  GREGORIAN_MONTHS,
  JALALI_MONTHS,
  gregorianToJalali,
  isValidGregorian,
  isValidJalali,
  jalaliMonthLength,
  jalaliToGregorian,
  type GregorianDate,
  type JalaliDate,
} from './jalali.js';

export type Recurrence = 'none' | 'daily' | 'weekly' | 'monthly';

export const RECURRENCE_LABELS: Record<Recurrence, string> = {
  none: 'یک‌بار',
  daily: 'روزانه',
  weekly: 'هفتگی',
  monthly: 'ماهانه',
};

const RECURRENCE_WORDS: Record<string, Recurrence> = {
  روزانه: 'daily',
  هفتگی: 'weekly',
  ماهانه: 'monthly',
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function addGregorianDays(g: GregorianDate, days: number): GregorianDate {
  const d = new Date(Date.UTC(g.gy, g.gm - 1, g.gd + days));
  return { gy: d.getUTCFullYear(), gm: d.getUTCMonth() + 1, gd: d.getUTCDate() };
}

/** Calendar date in the bot's time zone for an epoch time. */
export function zonedDate(epochMs: number, offsetMinutes: number): GregorianDate {
  const d = new Date(epochMs + offsetMinutes * 60_000);
  return { gy: d.getUTCFullYear(), gm: d.getUTCMonth() + 1, gd: d.getUTCDate() };
}

/** Minutes since midnight in the bot's time zone. */
export function zonedMinutes(epochMs: number, offsetMinutes: number): number {
  const d = new Date(epochMs + offsetMinutes * 60_000);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

export function epochFromZoned(g: GregorianDate, minutesOfDay: number, offsetMinutes: number): number {
  return (
    Date.UTC(g.gy, g.gm - 1, g.gd, Math.floor(minutesOfDay / 60), minutesOfDay % 60, 0, 0) -
    offsetMinutes * 60_000
  );
}

export function todayJalali(offsetMinutes: number, nowMs: number = Date.now()): JalaliDate {
  const g = zonedDate(nowMs, offsetMinutes);
  return gregorianToJalali(g.gy, g.gm, g.gd);
}

export function formatJalaliDate(jy: number, jm: number, jd: number): string {
  return `${toPersianDigits(jd)} ${JALALI_MONTHS[jm - 1]} ${toPersianDigits(jy)}`;
}

export function formatGregorianDate(g: GregorianDate): string {
  return `${toPersianDigits(g.gd)} ${GREGORIAN_MONTHS[g.gm - 1]} ${toPersianDigits(g.gy)}`;
}

/** مثال: «سه‌شنبه ۳ دی ۱۴۰۵، ساعت ۱۴:۳۰» */
export function formatDateTime(epochMs: number, offsetMinutes: number): string {
  const g = zonedDate(epochMs, offsetMinutes);
  const j = gregorianToJalali(g.gy, g.gm, g.gd);
  const mins = zonedMinutes(epochMs, offsetMinutes);
  const time = `${toPersianDigits(pad2(Math.floor(mins / 60)))}:${toPersianDigits(pad2(mins % 60))}`;
  const weekday = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    weekday: 'long',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(g.gy, g.gm - 1, g.gd)));
  return `${weekday} ${formatJalaliDate(j.jy, j.jm, j.jd)}، ساعت ${time}`;
}

/** «1405/10/05» → Jalali date, «2026-12-26» → Gregorian date. Year decides the calendar. */
export function parseAbsoluteDate(token: string): JalaliDate | GregorianDate | null {
  const clean = toLatinDigits(token).replace(/-/g, '/').replace(/[.٫]/g, '/');
  const parts = clean.split('/');
  if (parts.length !== 3) return null;
  if (!parts.every((p) => /^\d+$/.test(p))) return null;
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  if (parts[0]!.length <= 2) return null;
  if (y >= 1700 && y <= 2200) {
    return isValidGregorian(y, m, d) ? { gy: y, gm: m, gd: d } : null;
  }
  if (y >= 1200 && y <= 1600) {
    return isValidJalali(y, m, d) ? { jy: y, jm: m, jd: d } : null;
  }
  return null;
}

/** «14:30» → minutes since midnight (۰ تا ۱۴۳۹). */
export function parseTimeToken(token: string): number | null {
  const clean = toLatinDigits(token).replace(/[.:٫]/g, ':');
  const m = /^(\d{1,2}):(\d{2})$/.exec(clean);
  if (!m) return null;
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

export interface ReminderInput {
  dueMs: number;
  recurrence: Recurrence;
  message: string;
}

export type ReminderParseResult =
  | { ok: true; value: ReminderInput }
  | { ok: false; error: string };

const DEFAULT_REMINDER_MINUTES = 9 * 60;

/**
 * Parse the text after /remind:
 *   [date] [HH:MM] [روزانه|هفتگی|ماهانه] message
 * Date can be امروز، فردا، پریروز or YYYY/MM/DD (Jalali or Gregorian).
 * Without a date the reminder is set for today, or tomorrow if that time has passed.
 */
export function parseReminderInput(
  input: string,
  options: { offsetMinutes: number; nowMs?: number },
): ReminderParseResult {
  const { offsetMinutes } = options;
  const nowMs = options.nowMs ?? Date.now();
  let rest = input.trim();

  let date: JalaliDate | GregorianDate | null = null;
  let explicitDate = false;
  let minutes: number | null = null;
  let recurrence: Recurrence = 'none';

  const todayG = zonedDate(nowMs, offsetMinutes);
  const relativeWords: Record<string, number> = { امروز: 0, فردا: 1, پریروز: -1 };

  while (rest !== '') {
    const match = /^(\S+)(?:\s+|$)/.exec(rest);
    if (!match) break;
    const token = match[1]!;
    const after = rest.slice(match[0].length);

    const rec = RECURRENCE_WORDS[token];
    if (rec) {
      recurrence = rec;
      rest = after;
      continue;
    }
    if (!explicitDate && relativeWords[token] !== undefined) {
      date = addGregorianDays(todayG, relativeWords[token]!);
      explicitDate = true;
      rest = after;
      continue;
    }
    if (!explicitDate && date === null) {
      const abs = parseAbsoluteDate(token);
      if (abs) {
        date = abs;
        explicitDate = true;
        rest = after;
        continue;
      }
    }
    if (minutes === null) {
      const t = parseTimeToken(token);
      if (t !== null) {
        minutes = t;
        rest = after;
        continue;
      }
    }
    break;
  }

  const message = rest.trim();
  if (message === '') {
    return {
      ok: false,
      error: 'متن یادآور را بنویس. مثال: /remind فردا 18:00 تماس با علی',
    };
  }
  if (message.length > 1000) {
    return { ok: false, error: 'متن یادآور نباید بیشتر از ۱۰۰۰ کاراکتر باشد.' };
  }
  if (minutes === null) {
    if (recurrence === 'none') {
      return { ok: false, error: 'ساعت را بنویس؛ مثلاً 09:30. مثال: /remind 1405/10/05 09:30 جلسه' };
    }
    minutes = DEFAULT_REMINDER_MINUTES;
  }

  let dueMs: number;
  if (date === null) {
    dueMs = epochFromZoned(todayG, minutes, offsetMinutes);
    if (dueMs <= nowMs) dueMs = epochFromZoned(addGregorianDays(todayG, 1), minutes, offsetMinutes);
  } else {
    const g = 'gy' in date ? date : jalaliToGregorian(date.jy, date.jm, date.jd);
    dueMs = epochFromZoned(g, minutes, offsetMinutes);
    if (dueMs <= nowMs) {
      return { ok: false, error: 'این زمان گذشته است. تاریخ یا ساعت دیگری انتخاب کن.' };
    }
  }

  return { ok: true, value: { dueMs, recurrence, message } };
}

/** Next due time for a repeating reminder, at the same local time of day. */
export function nextOccurrence(recurrence: Recurrence, dueMs: number, offsetMinutes: number): number {
  const g = zonedDate(dueMs, offsetMinutes);
  const minutes = zonedMinutes(dueMs, offsetMinutes);

  if (recurrence === 'daily') {
    return epochFromZoned(addGregorianDays(g, 1), minutes, offsetMinutes);
  }
  if (recurrence === 'weekly') {
    return epochFromZoned(addGregorianDays(g, 7), minutes, offsetMinutes);
  }
  if (recurrence === 'monthly') {
    const j = gregorianToJalali(g.gy, g.gm, g.gd);
    const jy = j.jm === 12 ? j.jy + 1 : j.jy;
    const jm = j.jm === 12 ? 1 : j.jm + 1;
    const jd = Math.min(j.jd, jalaliMonthLength(jy, jm));
    const next = jalaliToGregorian(jy, jm, jd);
    return epochFromZoned(next, minutes, offsetMinutes);
  }
  return dueMs;
}
