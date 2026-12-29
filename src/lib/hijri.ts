/**
 * Hijri (Islamic) calendar conversion through the browser's Intl data
 * (Umm al-Qura calendar). A Hijri date from this module can differ by one
 * day from the calendar announced in Iran, because Iran follows sighting.
 */

import { d2g, g2d, type GregorianDate } from './jalali.js';

export interface HijriDate {
  hy: number;
  hm: number;
  hd: number;
}

let formatter: Intl.DateTimeFormat | null = null;

function getFormatter(): Intl.DateTimeFormat {
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      timeZone: 'UTC',
    });
  }
  return formatter;
}

export function gregorianToHijri(gy: number, gm: number, gd: number): HijriDate {
  const date = new Date(Date.UTC(gy, gm - 1, gd));
  let hy = 0;
  let hm = 0;
  let hd = 0;
  for (const part of getFormatter().formatToParts(date)) {
    if (part.type === 'year') hy = parseInt(part.value.replace(/\D/g, ''), 10);
    else if (part.type === 'month') hm = parseInt(part.value.replace(/\D/g, ''), 10);
    else if (part.type === 'day') hd = parseInt(part.value.replace(/\D/g, ''), 10);
  }
  return { hy, hm, hd };
}

const MIN_JDN = g2d(1900, 1, 1);
const MAX_JDN = g2d(2200, 1, 1);

/** Convert a Hijri date to Gregorian. Returns null when the date does not exist. */
export function hijriToGregorian(hy: number, hm: number, hd: number): GregorianDate | null {
  if (!Number.isInteger(hy) || !Number.isInteger(hm) || !Number.isInteger(hd)) return null;
  if (hy < 1320 || hy > 1600 || hm < 1 || hm > 12 || hd < 1 || hd > 30) return null;

  let low = MIN_JDN;
  let high = MAX_JDN;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const g = d2g(mid);
    const h = gregorianToHijri(g.gy, g.gm, g.gd);
    const cmp = h.hy !== hy ? h.hy - hy : h.hm !== hm ? h.hm - hm : h.hd - hd;
    if (cmp === 0) return g;
    if (cmp < 0) low = mid + 1;
    else high = mid - 1;
  }
  return null;
}

/** Length of a Hijri month, found from the calendar data. */
export function hijriMonthLength(hy: number, hm: number): number {
  for (let day = 30; day >= 29; day--) {
    if (hijriToGregorian(hy, hm, day)) return day;
  }
  return 29;
}

export const HIJRI_MONTHS = [
  'محرم',
  'صفر',
  'ربیع‌الاول',
  'ربیع‌الثانی',
  'جمادی‌الاول',
  'جمادی‌الثانی',
  'رجب',
  'شعبان',
  'رمضان',
  'شوال',
  'ذی‌القعده',
  'ذی‌الحجه',
];
