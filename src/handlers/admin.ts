import { randomBytes } from 'node:crypto';
import type { Deps } from '../deps.js';
import { isAdmin } from '../deps.js';
import type { Ctx, Keyboard } from '../core/types.js';
import { button } from '../core/types.js';
import { backMenu, mainMenu } from '../core/menu.js';
import { formatFa, toPersianDigits } from '../lib/digits.js';
import { log } from '../services/logger.js';

const ADMIN_ONLY = 'این دستور فقط برای ادمین بات است.';
const APP_VERSION = '0.2.0';
const MAX_BROADCAST_LENGTH = 4000;
const MAX_PENDING_PER_ADMIN = 3;
const PENDING_TTL_MS = 10 * 60_000;
const SEND_DELAY_MS = 45;

const PLATFORM_LABELS: Record<string, string> = {
  telegram: 'تلگرام',
  bale: 'بله',
  whatsapp: 'واتس‌اپ',
  instagram: 'اینستاگرام',
};

interface PendingBroadcast {
  text: string;
  adminId: string;
  createdAt: number;
}

const pending = new Map<string, PendingBroadcast>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function prunePending(now: number = Date.now()): void {
  for (const [token, item] of pending) {
    if (now - item.createdAt > PENDING_TTL_MS) pending.delete(token);
  }
}

function formatUptime(totalSeconds: number): string {
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const parts: string[] = [];
  if (days > 0) parts.push(`${toPersianDigits(days)} روز`);
  if (hours > 0) parts.push(`${toPersianDigits(hours)} ساعت`);
  parts.push(`${toPersianDigits(minutes)} دقیقه`);
  return parts.join(' و ');
}

export function statsText(deps: Deps): string {
  const s = deps.store.stats();
  const counts = deps.store.platformCounts();
  const platforms =
    counts.length === 0
      ? ''
      : `\nبه تفکیک پلتفرم: ${counts
          .map((c) => `${PLATFORM_LABELS[c.platform] ?? c.platform}: ${formatFa(c.n)}`)
          .join('، ')}`;
  const memoryMb = Math.round(process.memoryUsage().rss / (1024 * 1024));
  return [
    'آمار بات',
    '',
    `کاربران: ${formatFa(s.users)} (امروز ${formatFa(s.newToday)} کاربر جدید)${platforms}`,
    `فعال در ۲۴ ساعت گذشته: ${formatFa(s.activeToday)}`,
    `فعال در ۷ روز گذشته: ${formatFa(s.active7d)}`,
    `بلاک‌کرده‌ها: ${formatFa(s.blocked)}`,
    `یادداشت‌ها: ${formatFa(s.notes)}`,
    `یادآورهای پیش‌رو: ${formatFa(s.pendingReminders)}`,
    '',
    `مدت روشن بودن: ${formatUptime(process.uptime())}`,
    `مصرف حافظه: ${toPersianDigits(memoryMb)} مگابایت`,
    `نسخه: ${toPersianDigits(APP_VERSION)}`,
  ].join('\n');
}

function broadcastReport(sent: number, failed: number): string {
  return [
    'ارسال همگانی تمام شد.',
    `ارسال‌شده: ${formatFa(sent)}`,
    `ناموفق: ${formatFa(failed)}`,
    'بلاک‌شده‌ها کنار گذاشته شدند.',
  ].join('\n');
}

async function sendBroadcast(ctx: Ctx, deps: Deps, card: PendingBroadcast): Promise<void> {
  const keys = deps.store.allUserKeys();
  await ctx.reply(`ارسال همگانی شروع شد: ${formatFa(keys.length)} کاربر. گزارش بعد از پایان می‌آید.`);
  let sent = 0;
  let failed = 0;
  for (const key of keys) {
    try {
      await ctx.sendTo(key, card.text, mainMenu());
      sent += 1;
    } catch (error) {
      failed += 1;
      if ((error as { blocked?: boolean }).blocked === true) deps.store.setBlocked(key, true);
    }
    if (SEND_DELAY_MS > 0) await sleep(SEND_DELAY_MS);
  }
  log.info(`Broadcast by admin ${card.adminId}: sent=${sent} failed=${failed}`);
  await ctx.reply(broadcastReport(sent, failed), backMenu());
}

export async function cmdStats(ctx: Ctx, deps: Deps): Promise<void> {
  if (!isAdmin(deps, ctx.userId)) {
    await ctx.reply(ADMIN_ONLY);
    return;
  }
  await ctx.reply(statsText(deps), backMenu());
}

export async function cmdBroadcast(ctx: Ctx, deps: Deps): Promise<void> {
  if (!isAdmin(deps, ctx.userId)) {
    await ctx.reply(ADMIN_ONLY);
    return;
  }
  const text = ctx.args.trim();
  if (!text) {
    await ctx.reply('متن پیام را بعد از دستور بنویس:\n/broadcast سلام! نسخه‌ی جدید بات آماده است.');
    return;
  }
  if (text.length > MAX_BROADCAST_LENGTH) {
    await ctx.reply(`متن پیام حداکثر ${toPersianDigits(MAX_BROADCAST_LENGTH)} کاراکتر است.`);
    return;
  }
  const now = Date.now();
  prunePending(now);
  const open = [...pending.values()].filter((p) => p.adminId === ctx.userKey).length;
  if (open >= MAX_PENDING_PER_ADMIN) {
    await ctx.reply('چند پیش‌نمایش باز داری. اول آن‌ها را تأیید یا لغو کن.');
    return;
  }
  const token = randomBytes(4).toString('hex');
  pending.set(token, { text, adminId: ctx.userKey, createdAt: now });
  const count = deps.store.allUserKeys().length;
  const keyboard: Keyboard = [
    [button('تأیید و ارسال', `bc:send:${token}`), button('لغو', `bc:cancel:${token}`)],
  ];
  await ctx.reply(
    `پیش‌نمایش پیام همگانی:\n\n${text}\n\nگیرندگان: ${formatFa(count)} کاربر`,
    keyboard,
  );
}

export async function tapBroadcast(
  ctx: Ctx,
  deps: Deps,
  action: 'send' | 'cancel',
  token: string,
): Promise<void> {
  await ctx.answer();
  if (!isAdmin(deps, ctx.userId)) return;
  prunePending();
  const card = pending.get(token);
  if (!card || card.adminId !== ctx.userKey) {
    await ctx.show('این پیش‌نمایش منقضی شده است. دوباره /broadcast را بزن.', backMenu());
    return;
  }
  pending.delete(token);
  if (action === 'cancel') {
    await ctx.show('ارسال همگانی لغو شد.', mainMenu());
    return;
  }
  await ctx.show(`در حال ارسال به ${formatFa(deps.store.allUserKeys().length)} کاربر…`, backMenu());
  await sendBroadcast(ctx, deps, card);
}
