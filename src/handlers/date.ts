import type { Deps } from '../deps.js';
import type { Ctx } from '../core/types.js';
import { backMenu } from '../core/menu.js';
import {
  gregorianToJalali,
  jalaliToGregorian,
  weekdayOfGregorian,
  type GregorianDate,
  type JalaliDate,
} from '../lib/jalali.js';
import { HIJRI_MONTHS, gregorianToHijri } from '../lib/hijri.js';
import { toPersianDigits } from '../lib/digits.js';
import {
  formatGregorianDate,
  formatJalaliDate,
  parseAbsoluteDate,
} from '../lib/time.js';

export const DATE_PROMPT = `تاریخ را بفرست تا به هر سه تقویم تبدیل شود.
شمسی: 1405/10/03
میلادی: 2026-12-24

سالِ ۱۳۰۰ تا ۱۶۰۰ شمسی است و سالِ ۱۹۰۰ تا ۲۲۰۰ میلادی.`;

const HIJRI_NOTE =
  'تاریخ قمری بر پایه‌ی تقویم ام‌القری است و ممکن است یک روز با تقویم اعلامی ایران تفاوت داشته باشد.';

/** Convert the input to all three calendars. Returns null when the date is not valid. */
export function convertDateInput(token: string): string | null {
  const parsed = parseAbsoluteDate(token);
  if (!parsed) return null;

  let jalali: JalaliDate;
  let gregorian: GregorianDate;
  if ('jy' in parsed) {
    jalali = parsed;
    gregorian = jalaliToGregorian(parsed.jy, parsed.jm, parsed.jd);
  } else {
    gregorian = parsed;
    jalali = gregorianToJalali(parsed.gy, parsed.gm, parsed.gd);
  }
  const hijri = gregorianToHijri(gregorian.gy, gregorian.gm, gregorian.gd);
  const weekday = weekdayOfGregorian(gregorian.gy, gregorian.gm, gregorian.gd);

  return [
    `روز هفته: ${weekday}`,
    `شمسی: ${formatJalaliDate(jalali.jy, jalali.jm, jalali.jd)}`,
    `میلادی: ${formatGregorianDate(gregorian)}`,
    `قمری: ${toPersianDigits(hijri.hd)} ${HIJRI_MONTHS[hijri.hm - 1]} ${toPersianDigits(hijri.hy)}`,
    '',
    HIJRI_NOTE,
  ].join('\n');
}

async function convertAndReply(ctx: Ctx, token: string): Promise<void> {
  const text = convertDateInput(token);
  if (!text) {
    await ctx.reply(
      'این تاریخ را نشناختم. نمونه‌ی درست: 1405/10/03 (شمسی) یا 2026-12-24 (میلادی).',
      backMenu(),
    );
    return;
  }
  await ctx.reply(text, backMenu());
}

export async function tapDate(ctx: Ctx, deps: Deps): Promise<void> {
  deps.sessions.set(ctx.userKey, 'date');
  await ctx.answer();
  await ctx.show(DATE_PROMPT, backMenu());
}

export async function cmdDate(ctx: Ctx, deps: Deps): Promise<void> {
  if (ctx.args) {
    const first = ctx.args.split(/\s+/)[0] ?? ctx.args;
    await convertAndReply(ctx, first);
    return;
  }
  deps.sessions.set(ctx.userKey, 'date');
  await ctx.reply(DATE_PROMPT, backMenu());
}

export async function dateText(ctx: Ctx, _deps: Deps, text: string): Promise<void> {
  const token = text.trim().split(/\s+/)[0] ?? '';
  await convertAndReply(ctx, token);
}
