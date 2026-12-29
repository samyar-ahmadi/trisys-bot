import type { WhatsAppConfig } from '../config.js';
import type { Incoming, Keyboard, Messenger, Target } from '../core/types.js';
import { flattenKeyboard } from '../core/types.js';
import { NumberedMenus, numberedText } from '../core/numbered.js';
import { cut, graphPost } from './graph.js';

const MAX_BUTTONS = 3;
const MAX_LIST_ROWS = 10;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

interface RawMessage {
  from?: unknown;
  type?: unknown;
  text?: { body?: unknown };
  interactive?: {
    type?: unknown;
    button_reply?: { id?: unknown; title?: unknown };
    list_reply?: { id?: unknown; title?: unknown };
  };
  button?: { payload?: unknown };
}

/** Turn a WhatsApp Cloud API webhook body into neutral events. */
export function parseWhatsAppWebhook(body: unknown): Incoming[] {
  const out: Incoming[] = [];
  if (!isRecord(body) || body.object !== 'whatsapp_business_account' || !Array.isArray(body.entry)) return out;

  for (const entry of body.entry) {
    if (!isRecord(entry) || !Array.isArray(entry.changes)) continue;
    for (const change of entry.changes) {
      if (!isRecord(change) || !isRecord(change.value)) continue;
      const value = change.value;

      const names = new Map<string, string>();
      if (Array.isArray(value.contacts)) {
        for (const contact of value.contacts) {
          if (!isRecord(contact) || typeof contact.wa_id !== 'string') continue;
          const profile = isRecord(contact.profile) ? contact.profile : undefined;
          names.set(contact.wa_id, typeof profile?.name === 'string' ? profile.name : '');
        }
      }

      if (!Array.isArray(value.messages)) continue;
      for (const raw of value.messages) {
        if (!isRecord(raw)) continue;
        const m = raw as RawMessage;
        if (typeof m.from !== 'string' || m.from === '') continue;
        const base = {
          platform: 'whatsapp' as const,
          userId: m.from,
          chatId: m.from,
          firstName: names.get(m.from) ?? '',
        };

        if (m.type === 'text' && isRecord(m.text) && typeof m.text.body === 'string') {
          out.push({ ...base, kind: 'text', text: m.text.body });
          continue;
        }
        if (m.type === 'interactive' && isRecord(m.interactive)) {
          const reply = m.interactive.button_reply ?? m.interactive.list_reply;
          if (isRecord(reply) && typeof reply.id === 'string' && reply.id !== '') {
            out.push({ ...base, kind: 'callback', data: reply.id });
          } else {
            out.push({ ...base, kind: 'other' });
          }
          continue;
        }
        if (m.type === 'button' && isRecord(m.button) && typeof m.button.payload === 'string') {
          out.push({ ...base, kind: 'callback', data: m.button.payload });
          continue;
        }
        out.push({ ...base, kind: 'other' });
      }
    }
  }
  return out;
}

/**
 * WhatsApp Cloud API messenger.
 * Reply buttons hold at most 3 choices, lists at most 10 rows.
 * Bigger keyboards become a numbered text menu.
 */
export class WhatsAppMessenger implements Messenger {
  readonly platform = 'whatsapp' as const;

  constructor(
    private readonly config: WhatsAppConfig,
    private readonly menus?: NumberedMenus,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async send(target: Target, text: string, keyboard?: Keyboard): Promise<void> {
    const payload = this.payload(target, text, keyboard);
    await graphPost(
      this.fetchFn,
      `${this.config.apiBase}/${this.config.phoneNumberId}/messages`,
      this.config.token,
      payload,
    );
  }

  /** Build the request body. Exported shape is easy to check in tests. */
  payload(target: Target, text: string, keyboard?: Keyboard): unknown {
    const items = keyboard ? flattenKeyboard(keyboard) : [];
    const base = { messaging_product: 'whatsapp', recipient_type: 'individual', to: target.chatId };

    if (items.length === 0) {
      return { ...base, type: 'text', text: { body: cut(text, 4096), preview_url: false } };
    }

    if (items.length <= MAX_BUTTONS) {
      return {
        ...base,
        type: 'interactive',
        interactive: {
          type: 'button',
          body: { text: cut(text, 1024) },
          action: {
            buttons: items.map((b) => ({
              type: 'reply',
              reply: { id: cut(b.data, 256), title: cut(b.label, 20) },
            })),
          },
        },
      };
    }

    if (items.length <= MAX_LIST_ROWS) {
      return {
        ...base,
        type: 'interactive',
        interactive: {
          type: 'list',
          body: { text: cut(text, 1024) },
          action: {
            button: cut('انتخاب گزینه', 20),
            sections: [
              {
                title: cut('گزینه‌ها', 24),
                rows: items.map((b) => ({ id: cut(b.data, 200), title: cut(b.label, 24) })),
              },
            ],
          },
        },
      };
    }

    this.menus?.remember(target.userKey, items);
    return { ...base, type: 'text', text: { body: cut(numberedText(text, items), 4096), preview_url: false } };
  }
}
