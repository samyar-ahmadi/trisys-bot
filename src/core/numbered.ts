import { toLatinDigits, toPersianDigits } from '../lib/digits.js';
import type { Button } from './types.js';

/**
 * Platforms with few or no buttons (WhatsApp lists, Instagram quick replies)
 * fall back to a numbered text menu. This remembers the last menu of each user,
 * so a reply like «۲» turns back into the button data.
 */

const TTL_MS = 24 * 60 * 60 * 1000;

interface Entry {
  items: Button[];
  at: number;
}

export class NumberedMenus {
  private readonly entries = new Map<string, Entry>();

  constructor(private readonly ttlMs: number = TTL_MS) {}

  remember(userKey: string, items: Button[], now: number = Date.now()): void {
    if (items.length === 0) return;
    this.entries.set(userKey, { items: [...items], at: now });
  }

  /** Button data for a number reply, or undefined when the text is not a choice. */
  resolve(userKey: string, text: string, now: number = Date.now()): string | undefined {
    const entry = this.entries.get(userKey);
    if (!entry) return undefined;
    if (now - entry.at > this.ttlMs) {
      this.entries.delete(userKey);
      return undefined;
    }
    const clean = toLatinDigits(text.trim());
    if (!/^\d{1,2}$/.test(clean)) return undefined;
    const n = Number(clean);
    if (n < 1 || n > entry.items.length) return undefined;
    this.entries.delete(userKey);
    return entry.items[n - 1]!.data;
  }

  clear(userKey: string): void {
    this.entries.delete(userKey);
  }
}

/** Text with a numbered list of the buttons. */
export function numberedText(text: string, items: Button[]): string {
  const lines = items.map((b, i) => `${toPersianDigits(i + 1)}. ${b.label}`);
  return `${text}\n\n${lines.join('\n')}\n\nشماره‌ی گزینه را بفرست.`;
}
