import { Bot, GrammyError } from 'grammy';
import type { Incoming, Keyboard, Messenger, Target } from '../core/types.js';
import { MessengerError } from '../core/types.js';
import { log, redact } from '../services/logger.js';

type InlineKeyboardMarkup = { inline_keyboard: { text: string; callback_data: string }[][] };

function markup(keyboard?: Keyboard): InlineKeyboardMarkup | undefined {
  if (!keyboard || keyboard.length === 0) return undefined;
  return {
    inline_keyboard: keyboard.map((row) => row.map((b) => ({ text: b.label, callback_data: b.data }))),
  };
}

function toMessengerError(error: unknown): MessengerError {
  if (error instanceof MessengerError) return error;
  const code =
    error instanceof GrammyError ? error.error_code : (error as { error_code?: number } | null)?.error_code;
  const message = error instanceof Error ? error.message : String(error);
  return new MessengerError(message, code === 403);
}

/** Telegram Bot API messenger. Bale uses the same protocol with another API root. */
export class TelegramLikeMessenger implements Messenger {
  constructor(
    readonly platform: 'telegram' | 'bale',
    private readonly api: Bot['api'],
  ) {}

  async send(target: Target, text: string, keyboard?: Keyboard): Promise<void> {
    try {
      const rm = markup(keyboard);
      await this.api.sendMessage(target.chatId, text, rm ? { reply_markup: rm } : undefined);
    } catch (error) {
      throw toMessengerError(error);
    }
  }

  async edit(target: Target, text: string, keyboard?: Keyboard): Promise<void> {
    if (!target.messageId) {
      await this.send(target, text, keyboard);
      return;
    }
    try {
      const rm = markup(keyboard);
      await this.api.editMessageText(
        target.chatId,
        Number(target.messageId),
        text,
        rm ? { reply_markup: rm } : undefined,
      );
    } catch (error) {
      const description = error instanceof GrammyError ? error.description : '';
      if (description.includes('message is not modified')) return;
      throw toMessengerError(error);
    }
  }

  async answerCallback(target: Target, text?: string): Promise<void> {
    if (!target.callbackId) return;
    await this.api.answerCallbackQuery(target.callbackId, text ? { text } : undefined).catch(() => {});
  }
}

export interface TelegramLikeOptions {
  platform: 'telegram' | 'bale';
  token: string;
  /** Bale: https://tapi.bale.ai */
  apiRoot?: string | undefined;
  commands?: { command: string; description: string }[];
  onIncoming: (messenger: Messenger, incoming: Incoming) => Promise<void>;
}

/** long-polling platform for Telegram and Bale. */
export class TelegramLikePlatform {
  readonly bot: Bot;
  readonly messenger: TelegramLikeMessenger;

  constructor(private readonly options: TelegramLikeOptions) {
    const { platform } = options;
    this.bot = new Bot(options.token, options.apiRoot ? { client: { apiRoot: options.apiRoot } } : undefined);
    this.messenger = new TelegramLikeMessenger(platform, this.bot.api);

    this.bot.on('message', async (ctx) => {
      const msg = ctx.message;
      const from = ctx.from;
      if (!msg || !from || from.is_bot || msg.chat.type !== 'private') return;
      const isText = typeof msg.text === 'string';
      await options.onIncoming(this.messenger, {
        platform,
        userId: String(from.id),
        chatId: String(msg.chat.id),
        firstName: from.first_name ?? '',
        username: from.username,
        languageCode: from.language_code,
        kind: isText ? 'text' : 'other',
        text: isText ? msg.text : undefined,
      });
    });

    this.bot.on('callback_query', async (ctx) => {
      const cq = ctx.callbackQuery;
      const from = ctx.from;
      const message = cq.message;
      if (!from || !message || message.chat.type !== 'private') return;
      await options.onIncoming(this.messenger, {
        platform,
        userId: String(from.id),
        chatId: String(message.chat.id),
        firstName: from.first_name ?? '',
        username: from.username,
        languageCode: from.language_code,
        kind: 'callback',
        data: 'data' in cq ? cq.data : undefined,
        messageId: String(message.message_id),
        callbackId: cq.id,
      });
    });

    this.bot.catch((err) => {
      const error = err.error;
      const message = redact(error instanceof Error ? error.message : String(error), options.token);
      if (error instanceof GrammyError) {
        log.warn(`${platform} API error ${error.error_code}: ${message}`);
      } else {
        log.error(`Unhandled ${platform} bot error: ${message}`);
      }
    });
  }

  /** Fetch the bot user and register the command list. */
  async init(): Promise<void> {
    await this.bot.init();
    if (this.options.commands && this.options.commands.length > 0) {
      try {
        await this.bot.api.setMyCommands(this.options.commands);
      } catch (error) {
        // Bale may not support setMyCommands; the bot still works.
        log.warn(
          `${this.options.platform}: setMyCommands failed`,
          error instanceof Error ? error.message : error,
        );
      }
    }
  }

  /** Start long polling in the background. */
  async start(): Promise<void> {
    void this.bot
      .start({
        drop_pending_updates: true,
        onStart: (me) => log.info(`${this.options.platform}: listening as @${me.username}`),
      })
      .catch((error) => {
        log.error(
          `${this.options.platform}: polling stopped`,
          redact(error instanceof Error ? error.message : String(error), this.options.token),
        );
      });
  }

  async stop(): Promise<void> {
    try {
      await this.bot.stop();
    } catch (error) {
      log.warn(`${this.options.platform}: bot.stop failed`, error);
    }
  }
}
