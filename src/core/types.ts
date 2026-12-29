/** Platform-neutral types shared by every messenger adapter. */

export type Platform = 'telegram' | 'bale' | 'whatsapp' | 'instagram';

/** A keyboard button. `data` is sent back to the bot when the user taps it. */
export interface Button {
  label: string;
  data: string;
}

/** Keyboard rows, top to bottom. */
export type Keyboard = Button[][];

export function button(label: string, data: string): Button {
  return { label, data };
}

/** All buttons of a keyboard in reading order. */
export function flattenKeyboard(keyboard: Keyboard): Button[] {
  return keyboard.flat();
}

/** Who receives a message and which message a button belongs to. */
export interface Target {
  userKey: string;
  chatId: string;
  messageId?: string | undefined;
  callbackId?: string | undefined;
}

/** An error from a platform API. `blocked` means the user cannot get messages any more. */
export class MessengerError extends Error {
  readonly blocked: boolean;

  constructor(message: string, blocked = false) {
    super(message);
    this.name = 'MessengerError';
    this.blocked = blocked;
  }
}

/** Sends messages on one platform. Telegram-like platforms also edit and answer buttons. */
export interface Messenger {
  readonly platform: Platform;
  send(target: Target, text: string, keyboard?: Keyboard): Promise<void>;
  edit?(target: Target, text: string, keyboard?: Keyboard): Promise<void>;
  answerCallback?(target: Target, text?: string): Promise<void>;
}

/** One incoming event, already translated from the platform format. */
export interface Incoming {
  platform: Platform;
  /** User id on the platform, as text. Telegram and Bale ids are numbers. */
  userId: string;
  chatId: string;
  firstName: string;
  username?: string | undefined;
  languageCode?: string | undefined;
  kind: 'text' | 'callback' | 'other';
  text?: string | undefined;
  /** Button data for `callback` events. */
  data?: string | undefined;
  /** The bot message that holds the pressed button. */
  messageId?: string | undefined;
  callbackId?: string | undefined;
}

/** What a handler sees. One handler works the same on every platform. */
export interface Ctx {
  platform: Platform;
  /** Platform name plus user id, e.g. `telegram:123` or `whatsapp:98912...`. */
  userKey: string;
  userId: string;
  firstName: string;
  isCallback: boolean;
  text: string;
  /** Text after a command, e.g. `1405/10/03` in `/date 1405/10/03`. */
  args: string;
  data?: string | undefined;
  /** Send a new message. */
  reply(text: string, keyboard?: Keyboard): Promise<void>;
  /** Edit the menu message on a button tap; send a new message otherwise. */
  show(text: string, keyboard?: Keyboard): Promise<void>;
  /** Stop the loading spinner of a button tap. */
  answer(text?: string): Promise<void>;
  /** Send a message to any user on any platform (admin broadcast). */
  sendTo(userKey: string, text: string, keyboard?: Keyboard): Promise<void>;
}

export function userKeyOf(platform: Platform, userId: string): string {
  return `${platform}:${userId}`;
}

export function splitUserKey(key: string): { platform: Platform; userId: string } {
  const at = key.indexOf(':');
  if (at === -1) return { platform: key as Platform, userId: '' };
  return { platform: key.slice(0, at) as Platform, userId: key.slice(at + 1) };
}
