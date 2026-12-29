import type { Deps } from '../deps.js';
import { isAdmin } from '../deps.js';
import type { RateLimiter } from '../lib/rate-limit.js';
import type { NumberedMenus } from './numbered.js';
import type { Ctx, Incoming, Keyboard, Messenger, Target } from './types.js';
import { MessengerError, splitUserKey, userKeyOf } from './types.js';
import { CB, mainMenu } from './menu.js';
import { log } from '../services/logger.js';
import * as commands from '../handlers/commands.js';
import * as keyboard from '../handlers/keyboard.js';
import * as date from '../handlers/date.js';
import * as notes from '../handlers/notes.js';
import * as reminders from '../handlers/reminders.js';
import * as rates from '../handlers/rates.js';
import * as admin from '../handlers/admin.js';

export interface AppOptions extends Deps {
  limiter: RateLimiter;
  menus: NumberedMenus;
}

const ERROR_TEXT = 'خطایی پیش آمد. لطفاً دوباره تلاش کن یا /menu را بزن.';
const UNKNOWN_TEXT = 'از منوی زیر یکی را انتخاب کن یا /help را بزن.';
const WARN_COOLDOWN_MS = 3000;

function parseCommand(text: string): { name: string; args: string } | null {
  const m = /^\/([A-Za-z_]+)(?:@[A-Za-z0-9_]+)?(?:\s+([\s\S]*))?$/.exec(text.trim());
  if (!m) return null;
  return { name: m[1]!.toLowerCase(), args: (m[2] ?? '').trim() };
}

/**
 * The platform-neutral bot. Every adapter turns its events into an `Incoming`
 * and calls `handle`; all features and all menu logic live here.
 */
export class App {
  private readonly messengers = new Map<string, Messenger>();
  private readonly lastWarn = new Map<string, number>();

  constructor(private readonly deps: AppOptions) {}

  register(messenger: Messenger): void {
    this.messengers.set(messenger.platform, messenger);
  }

  async send(userKey: string, text: string, keyboard?: Keyboard): Promise<void> {
    const { platform, userId } = splitUserKey(userKey);
    const messenger = this.messengers.get(platform);
    if (!messenger || userId === '') {
      throw new MessengerError(`No messenger is registered for ${platform}`);
    }
    await messenger.send({ userKey, chatId: userId }, text, keyboard);
  }

  async handle(messenger: Messenger, incoming: Incoming): Promise<void> {
    const { store, sessions, menus, limiter } = this.deps;
    const key = userKeyOf(incoming.platform, incoming.userId);

    store.upsertUser({
      key,
      platform: incoming.platform,
      externalId: incoming.userId,
      username: incoming.username,
      firstName: incoming.firstName,
      languageCode: incoming.languageCode,
    });

    const target: Target = {
      userKey: key,
      chatId: incoming.chatId,
      messageId: incoming.messageId,
      callbackId: incoming.callbackId,
    };
    const reply = (text: string, kb?: Keyboard): Promise<void> => messenger.send(target, text, kb);
    const show = async (text: string, kb?: Keyboard): Promise<void> => {
      if (incoming.kind === 'callback' && messenger.edit) {
        try {
          await messenger.edit(target, text, kb);
          return;
        } catch {
          // The old menu is gone or cannot be edited: send a new message.
        }
      }
      await messenger.send(target, text, kb);
    };
    const answer = async (text?: string): Promise<void> => {
      if (messenger.answerCallback) await messenger.answerCallback(target, text);
    };

    const ctx: Ctx = {
      platform: incoming.platform,
      userKey: key,
      userId: incoming.userId,
      firstName: incoming.firstName,
      isCallback: incoming.kind === 'callback',
      text: incoming.text ?? '',
      args: '',
      data: incoming.data,
      reply,
      show,
      answer,
      sendTo: (userKey, text, kb) => this.send(userKey, text, kb),
    };

    try {
      if (!isAdmin(this.deps, incoming.userId) && !limiter.check(key)) {
        if (incoming.kind === 'callback') {
          await answer('کمی آرام‌تر! چند لحظه صبر کن و بعد دوباره امتحان کن.');
          return;
        }
        const now = Date.now();
        if ((this.lastWarn.get(key) ?? 0) + WARN_COOLDOWN_MS < now) {
          this.lastWarn.set(key, now);
          await reply('کمی آرام‌تر! چند لحظه صبر کن و بعد دوباره پیام بده.').catch(() => {});
        }
        return;
      }

      let kind = incoming.kind;
      let data = incoming.data;
      const text = incoming.text ?? '';

      if (kind === 'text') {
        const parsed = parseCommand(text);
        if (parsed) {
          // A slash command always leaves the current mode.
          sessions.clear(key);
          ctx.text = text;
          ctx.args = parsed.args;
          await this.runCommand(ctx, parsed.name);
          return;
        }
        // On platforms without buttons a numbered reply picks a menu item.
        if (sessions.get(key) === undefined) {
          const resolved = menus.resolve(key, text);
          if (resolved !== undefined) {
            kind = 'callback';
            data = resolved;
            ctx.isCallback = true;
            ctx.data = data;
          }
        }
      }

      if (kind === 'callback' && data !== undefined) {
        ctx.text = text;
        await this.runCallback(ctx, data);
        return;
      }
      if (kind === 'text') {
        ctx.text = text;
        await this.runText(ctx, text);
        return;
      }
      await reply('فعلاً فقط متن را می‌فهمم. متن بفرست یا /menu را بزن.', mainMenu());
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      log.error(`Handler failed on ${incoming.platform} (${key})`, message);
      try {
        await answer();
        await reply(ERROR_TEXT);
      } catch {
        // The user may have blocked the bot or removed the chat.
      }
    }
  }

  private async runCommand(ctx: Ctx, name: string): Promise<void> {
    const deps = this.deps;
    switch (name) {
      case 'start':
        await commands.cmdStart(ctx, deps);
        return;
      case 'help':
        await commands.cmdHelp(ctx);
        return;
      case 'menu':
        await commands.cmdMenu(ctx, deps);
        return;
      case 'keyboard':
        await keyboard.cmdKeyboard(ctx, deps);
        return;
      case 'date':
        await date.cmdDate(ctx, deps);
        return;
      case 'remind':
        await reminders.cmdRemind(ctx, deps);
        return;
      case 'reminders':
        await reminders.cmdReminders(ctx, deps);
        return;
      case 'note':
        await notes.cmdNote(ctx, deps);
        return;
      case 'notes':
        await notes.cmdNotes(ctx, deps);
        return;
      case 'find':
        await notes.cmdFind(ctx, deps);
        return;
      case 'rates':
        await rates.cmdRates(ctx, deps);
        return;
      case 'stats':
        await admin.cmdStats(ctx, deps);
        return;
      case 'broadcast':
        await admin.cmdBroadcast(ctx, deps);
        return;
      default:
        await ctx.reply(UNKNOWN_TEXT, mainMenu());
    }
  }

  private async runText(ctx: Ctx, text: string): Promise<void> {
    const deps = this.deps;
    const mode = deps.sessions.get(ctx.userKey);
    if (mode === 'keyboard') {
      await keyboard.keyboardText(ctx, deps, text);
      return;
    }
    if (mode === 'date') {
      await date.dateText(ctx, deps, text);
      return;
    }
    if (mode === 'rem:add') {
      await reminders.reminderText(ctx, deps, text);
      return;
    }
    if (mode === 'note:add' || mode === 'note:search') {
      await notes.noteText(ctx, deps, mode, text);
      return;
    }
    await ctx.reply(UNKNOWN_TEXT, mainMenu());
  }

  private async runCallback(ctx: Ctx, data: string): Promise<void> {
    const deps = this.deps;
    if (data === CB.menu) return commands.tapMenu(ctx, deps);
    if (data === CB.help) return commands.tapHelp(ctx, deps);
    if (data === CB.keyboard) return keyboard.tapKeyboard(ctx, deps);
    if (data === CB.date) return date.tapDate(ctx, deps);
    if (data === CB.reminder) return reminders.tapReminderAdd(ctx, deps);
    if (data === CB.reminders) return reminders.tapReminderList(ctx, deps);
    if (data === CB.noteAdd) return notes.tapNoteAdd(ctx, deps);
    if (data === CB.noteList) return notes.tapNoteList(ctx, deps);
    if (data === CB.noteSearch) return notes.tapNoteSearch(ctx, deps);
    if (data === CB.ratesCrypto) return rates.tapRatesCrypto(ctx, deps);
    if (data === CB.ratesFiat) return rates.tapRatesFiat(ctx, deps);

    let m = /^rem:cancel:(\d+)$/.exec(data);
    if (m) return reminders.tapReminderCancel(ctx, deps, Number(m[1]));

    m = /^note:page:(\d+)$/.exec(data);
    if (m) {
      const offset = Number(m[1]);
      return notes.tapNotePage(ctx, deps, Number.isInteger(offset) && offset >= 0 ? offset : 0);
    }

    m = /^note:del:(\d+)$/.exec(data);
    if (m) return notes.tapNoteDelete(ctx, deps, Number(m[1]));

    m = /^bc:(send|cancel):([0-9a-f]+)$/.exec(data);
    if (m) return admin.tapBroadcast(ctx, deps, m[1] as 'send' | 'cancel', m[2]!);

    await ctx.answer();
  }
}
