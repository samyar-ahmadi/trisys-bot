import type { Deps } from '../deps.js';
import type { Ctx } from '../core/types.js';
import { backMenu } from '../core/menu.js';
import { convert } from '../lib/keyboard-core/index.js';
import { toPersianDigits } from '../lib/digits.js';

export const KEYBOARD_PROMPT = `متن را بفرست تا درستش کنم.
اگر متن را با کیبورد انگلیسی به‌جای فارسی تایپ کرده‌ای، مثل sghl، به «سلام» تبدیل می‌شود. برعکسش هم کار می‌کند.`;

export async function convertAndReply(ctx: Ctx, input: string): Promise<void> {
  if (input.length > 4000) {
    await ctx.reply(`متن طولانی است؛ حداکثر ${toPersianDigits(4000)} کاراکتر بفرست.`, backMenu());
    return;
  }
  const result = convert(input, 'auto');
  if (!result.changed) {
    await ctx.reply('متنی برای تبدیل پیدا نشد. یک متن دیگر بفرست یا /menu را بزن.', backMenu());
    return;
  }
  const direction =
    result.direction === 'en-to-fa'
      ? 'انگلیسی به فارسی'
      : result.direction === 'fa-to-en'
        ? 'فارسی به انگلیسی'
        : '';
  await ctx.reply(`نتیجه (${direction}):\n\n${result.text}`, backMenu());
}

export async function tapKeyboard(ctx: Ctx, deps: Deps): Promise<void> {
  deps.sessions.set(ctx.userKey, 'keyboard');
  await ctx.answer();
  await ctx.show(KEYBOARD_PROMPT, backMenu());
}

export async function cmdKeyboard(ctx: Ctx, deps: Deps): Promise<void> {
  if (ctx.args) {
    await convertAndReply(ctx, ctx.args);
    return;
  }
  deps.sessions.set(ctx.userKey, 'keyboard');
  await ctx.reply(KEYBOARD_PROMPT, backMenu());
}

export async function keyboardText(ctx: Ctx, _deps: Deps, text: string): Promise<void> {
  await convertAndReply(ctx, text);
}
