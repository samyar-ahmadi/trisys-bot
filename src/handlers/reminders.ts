import type { Deps } from '../deps.js';
import type { Button, Ctx, Keyboard } from '../core/types.js';
import { button } from '../core/types.js';
import { CB, backMenu, remindersMenu } from '../core/menu.js';
import { toPersianDigits } from '../lib/digits.js';
import {
  RECURRENCE_LABELS,
  formatDateTime,
  parseReminderInput,
  type ReminderInput,
} from '../lib/time.js';
import type { ReminderRow } from '../db/store.js';

const PROMPT_ADD = `یادآور را این‌طور بنویس:

1405/10/05 09:30 جلسه با تیم
فردا 18:00 تماس با علی
روزانه 08:00 ورزش
هفتگی شنبه‌ها 10:00 جلسه — بدون تاریخ، امروز یا فردا حساب می‌شود.

تاریخ شمسی مثل 1405/10/05 و میلادی مثل 2026-12-26 است. کلمه‌ی «روزانه»، «هفتگی» یا «ماهانه» یادآور را تکرار می‌کند.

نمونه با دستور: /remind فردا 18:00 تماس با علی`;

const MAX_REMINDER_LENGTH = 1000;

async function createReminder(ctx: Ctx, deps: Deps, input: string): Promise<boolean> {
  const parsed = parseReminderInput(input, {
    offsetMinutes: deps.config.tzOffsetMinutes,
    nowMs: Date.now(),
  });
  if (!parsed.ok) {
    await ctx.reply(parsed.error, backMenu());
    return false;
  }
  const value: ReminderInput = parsed.value;
  const reminder = deps.store.addReminder(ctx.userKey, value.message, value.dueMs, value.recurrence);
  deps.sessions.clear(ctx.userKey);
  await ctx.reply(
    [
      `یادآور ثبت شد (شماره ${toPersianDigits(reminder.id)}).`,
      `زمان: ${formatDateTime(reminder.due_at, deps.config.tzOffsetMinutes)}`,
      `تکرار: ${RECURRENCE_LABELS[reminder.recurrence]}`,
      `متن: ${reminder.message}`,
    ].join('\n'),
    remindersMenu(),
  );
  return true;
}

export function renderReminders(reminders: ReminderRow[], offsetMinutes: number): string {
  const lines = reminders.map((r, i) => {
    const repeat = r.recurrence === 'none' ? '' : ` (${RECURRENCE_LABELS[r.recurrence]})`;
    return `${toPersianDigits(i + 1)}. ${formatDateTime(r.due_at, offsetMinutes)}${repeat}\n${r.message}`;
  });
  return `یادآورهای پیش‌رو:\n\n${lines.join('\n\n')}`;
}

function remindersKeyboard(reminders: ReminderRow[]): Keyboard {
  const rows: Keyboard = [];
  let row: Button[] = [];
  reminders.forEach((r, i) => {
    row.push(button(`لغو ${toPersianDigits(i + 1)}`, `rem:cancel:${r.id}`));
    if (i % 2 === 1) {
      rows.push(row);
      row = [];
    }
  });
  if (row.length > 0) rows.push(row);
  rows.push([button('یادآور جدید', CB.reminder)]);
  rows.push([button('بازگشت به منو', CB.menu)]);
  return rows;
}

async function showList(ctx: Ctx, deps: Deps): Promise<void> {
  const list = deps.store.upcomingReminders(ctx.userKey, Date.now(), 10);
  if (list.length === 0) {
    await ctx.show('یادآور پیش‌رویی نداری. با دکمه‌ی «یادآور جدید» یکی بساز.', remindersMenu());
    return;
  }
  await ctx.show(renderReminders(list, deps.config.tzOffsetMinutes), remindersKeyboard(list));
}

export async function tapReminderAdd(ctx: Ctx, deps: Deps): Promise<void> {
  deps.sessions.set(ctx.userKey, 'rem:add');
  await ctx.answer();
  await ctx.show(PROMPT_ADD, backMenu());
}

export async function tapReminderList(ctx: Ctx, deps: Deps): Promise<void> {
  deps.sessions.clear(ctx.userKey);
  await ctx.answer();
  await showList(ctx, deps);
}

export async function tapReminderCancel(ctx: Ctx, deps: Deps, reminderId: number): Promise<void> {
  await ctx.answer();
  const removed = deps.store.cancelReminder(ctx.userKey, reminderId);
  await ctx.show(
    removed ? 'یادآور لغو شد.' : 'این یادآور پیدا نشد؛ شاید قبلاً لغو یا ارسال شده است.',
    remindersMenu(),
  );
}

export async function cmdRemind(ctx: Ctx, deps: Deps): Promise<void> {
  if (!ctx.args) {
    deps.sessions.set(ctx.userKey, 'rem:add');
    await ctx.reply(PROMPT_ADD, backMenu());
    return;
  }
  await createReminder(ctx, deps, ctx.args);
}

export async function cmdReminders(ctx: Ctx, deps: Deps): Promise<void> {
  await showList(ctx, deps);
}

export async function reminderText(ctx: Ctx, deps: Deps, text: string): Promise<void> {
  const input = text.trim();
  if (input.length > MAX_REMINDER_LENGTH) {
    await ctx.reply(`متن یادآور حداکثر ${toPersianDigits(MAX_REMINDER_LENGTH)} کاراکتر است.`, backMenu());
    return;
  }
  await createReminder(ctx, deps, input);
}
