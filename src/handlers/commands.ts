import type { Deps } from '../deps.js';
import type { Ctx } from '../core/types.js';
import { MENU_TEXT, mainMenu } from '../core/menu.js';

export const BOT_COMMANDS = [
  { command: 'start', description: 'شروع و نمایش منو' },
  { command: 'menu', description: 'منوی اصلی' },
  { command: 'keyboard', description: 'اصلاح متن با کیبورد اشتباه' },
  { command: 'date', description: 'تبدیل تاریخ شمسی، میلادی و قمری' },
  { command: 'remind', description: 'ساخت یادآور' },
  { command: 'reminders', description: 'یادآورهای پیش‌رو' },
  { command: 'note', description: 'ثبت یادداشت' },
  { command: 'notes', description: 'فهرست یادداشت‌ها' },
  { command: 'find', description: 'جست‌وجو در یادداشت‌ها' },
  { command: 'rates', description: 'قیمت کریپتو و نرخ ارز' },
  { command: 'help', description: 'راهنما' },
];

export const HELP_TEXT = `دستورها و امکانات:

/menu — نمایش منوی اصلی
/keyboard — اصلاح متن تایپ‌شده با کیبورد اشتباه
/date — تبدیل تاریخ شمسی و میلادی و قمری
/remind — ساخت یادآور، مثال: /remind فردا 18:00 تماس با علی
/reminders — فهرست یادآورهای پیش‌رو
/note — ثبت یادداشت، مثال: /note ایده‌ی پروژه
/notes — فهرست یادداشت‌ها
/find — جست‌وجو در یادداشت‌ها، مثال: /find پروژه
/rates — قیمت لحظه‌ای کریپتو و نرخ ارز

یادآور تکرارشونده: کلمه‌ی «روزانه»، «هفتگی» یا «ماهانه» را بنویس؛ مثلاً /remind روزانه 08:00 ورزش`;

export function startText(firstName: string): string {
  const name = firstName ? ` ${firstName}` : '';
  return `سلام${name}!
این بات چند ابزار کوچک دارد: اصلاح کیبورد، تبدیل تاریخ، یادآور، یادداشت شخصی و قیمت ارز و کریپتو.
از منوی زیر شروع کن یا /help را بزن.`;
}

export async function cmdStart(ctx: Ctx, deps: Deps): Promise<void> {
  deps.sessions.clear(ctx.userKey);
  await ctx.reply(startText(ctx.firstName), mainMenu());
}

export async function cmdHelp(ctx: Ctx): Promise<void> {
  await ctx.reply(HELP_TEXT, mainMenu());
}

export async function cmdMenu(ctx: Ctx, deps: Deps): Promise<void> {
  deps.sessions.clear(ctx.userKey);
  await ctx.reply(MENU_TEXT, mainMenu());
}

export async function tapMenu(ctx: Ctx, deps: Deps): Promise<void> {
  deps.sessions.clear(ctx.userKey);
  await ctx.answer();
  await ctx.show(MENU_TEXT, mainMenu());
}

export async function tapHelp(ctx: Ctx, deps: Deps): Promise<void> {
  deps.sessions.clear(ctx.userKey);
  await ctx.answer();
  await ctx.show(HELP_TEXT, mainMenu());
}
