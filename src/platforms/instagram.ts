import type { InstagramConfig } from '../config.js';
import type { Incoming, Keyboard, Messenger, Target } from '../core/types.js';
import { flattenKeyboard } from '../core/types.js';
import { NumberedMenus, numberedText } from '../core/numbered.js';
import { cut, graphPost } from './graph.js';

const MAX_QUICK_REPLIES = 13;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Turn an Instagram Messaging webhook body into neutral events. */
export function parseInstagramWebhook(body: unknown): Incoming[] {
  const out: Incoming[] = [];
  if (!isRecord(body) || body.object !== 'instagram' || !Array.isArray(body.entry)) return out;

  for (const entry of body.entry) {
    if (!isRecord(entry) || !Array.isArray(entry.messaging)) continue;
    for (const raw of entry.messaging) {
      if (!isRecord(raw) || !isRecord(raw.sender)) continue;
      const senderId = raw.sender.id;
      if (typeof senderId !== 'string' || senderId === '') continue;
      const base = { platform: 'instagram' as const, userId: senderId, chatId: senderId, firstName: '' };

      if (isRecord(raw.message)) {
        const message = raw.message;
        if (message.is_echo === true) continue;
        const quick = isRecord(message.quick_reply) ? message.quick_reply : undefined;
        if (typeof message.text === 'string') {
          if (typeof quick?.payload === 'string' && quick.payload !== '') {
            out.push({ ...base, kind: 'callback', data: quick.payload });
          } else {
            out.push({ ...base, kind: 'text', text: message.text });
          }
        } else {
          out.push({ ...base, kind: 'other' });
        }
        continue;
      }

      if (isRecord(raw.postback) && typeof raw.postback.payload === 'string') {
        out.push({ ...base, kind: 'callback', data: raw.postback.payload });
      }
    }
  }
  return out;
}

/**
 * Instagram messaging adapter.
 * Quick replies hold at most 13 choices; bigger keyboards become a numbered text menu.
 */
export class InstagramMessenger implements Messenger {
  readonly platform = 'instagram' as const;

  constructor(
    private readonly config: InstagramConfig,
    private readonly menus?: NumberedMenus,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async send(target: Target, text: string, keyboard?: Keyboard): Promise<void> {
    await graphPost(
      this.fetchFn,
      `${this.config.apiBase}/${this.config.accountId}/messages`,
      this.config.token,
      this.payload(target, text, keyboard),
    );
  }

  payload(target: Target, text: string, keyboard?: Keyboard): unknown {
    const items = keyboard ? flattenKeyboard(keyboard) : [];
    const base = { recipient: { id: target.chatId } };

    if (items.length === 0) {
      return { ...base, message: { text: cut(text, 1000) } };
    }
    if (items.length <= MAX_QUICK_REPLIES) {
      return {
        ...base,
        message: {
          text: cut(text, 1000),
          quick_replies: items.map((b) => ({
            content_type: 'text',
            title: cut(b.label, 20),
            payload: cut(b.data, 1000),
          })),
        },
      };
    }
    this.menus?.remember(target.userKey, items);
    return { ...base, message: { text: cut(numberedText(text, items), 1000) } };
  }
}
