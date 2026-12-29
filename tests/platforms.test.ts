import { describe, expect, it } from 'vitest';
import { createHmac } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { App } from '../src/core/app.js';
import { NumberedMenus } from '../src/core/numbered.js';
import { Sessions } from '../src/core/sessions.js';
import { flattenKeyboard, type Incoming, type Keyboard, type Messenger, type Platform, type Target } from '../src/core/types.js';
import { mainMenu } from '../src/core/menu.js';
import { WhatsAppMessenger, parseWhatsAppWebhook } from '../src/platforms/whatsapp.js';
import { InstagramMessenger, parseInstagramWebhook } from '../src/platforms/instagram.js';
import { startWebhookServer } from '../src/server/webhooks.js';
import { RateLimiter } from '../src/lib/rate-limit.js';
import { openDatabase } from '../src/db/database.js';
import { Store } from '../src/db/store.js';
import { RateService } from '../src/services/rates.js';
import { loadConfig, type Config } from '../src/config.js';

class FakeMessenger implements Messenger {
  readonly sent: { target: Target; text: string; keyboard?: Keyboard }[] = [];
  readonly edits: { target: Target; text: string; keyboard?: Keyboard }[] = [];
  readonly answers: string[] = [];

  constructor(readonly platform: Platform = 'telegram') {}

  async send(target: Target, text: string, keyboard?: Keyboard): Promise<void> {
    this.sent.push({ target, text, keyboard });
  }

  async edit(target: Target, text: string, keyboard?: Keyboard): Promise<void> {
    this.edits.push({ target, text, keyboard });
  }

  async answerCallback(_target: Target, text?: string): Promise<void> {
    this.answers.push(text ?? '');
  }
}

function makeApp() {
  const config = {
    botToken: '',
    baleToken: '',
    adminIds: [],
    dbPath: ':memory:',
    tzOffsetMinutes: 210,
    rateLimitWindowMs: 1000,
    rateLimitMax: 100,
    webhook: null,
  } as Config;
  const store = new Store(openDatabase(':memory:'));
  const menus = new NumberedMenus();
  const app = new App({
    config,
    store,
    sessions: new Sessions(),
    rates: new RateService(),
    limiter: new RateLimiter(1000, 100),
    menus,
  });
  return { app, store, menus };
}

function textIncoming(platform: Platform, userId: string, text: string): Incoming {
  return { platform, userId, chatId: userId, firstName: 'تست', kind: 'text', text };
}

const WA_CONFIG = {
  token: 'wa-token',
  phoneNumberId: '106540352242922',
  verifyToken: 'verify-me',
  appSecret: 'app-secret',
  apiBase: 'https://graph.test/v23.0',
};

const IG_CONFIG = {
  token: 'ig-token',
  accountId: '17841400000000000',
  verifyToken: 'verify-me',
  appSecret: 'app-secret',
  apiBase: 'https://graph.instagram.test/v23.0',
};

function fakeFetch() {
  const calls: { url: string; headers: Record<string, string>; body: any }[] = [];
  const fetchFn = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({
      url: String(url),
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: JSON.parse(String(init?.body ?? '{}')),
    });
    return new Response('{"messages":[{"id":"wamid.1"}]}', { status: 200 });
  }) as unknown as typeof fetch;
  return { calls, fetchFn };
}

describe('App', () => {
  it('answers a command on Telegram and saves the user', async () => {
    const { app, store } = makeApp();
    const messenger = new FakeMessenger('telegram');
    app.register(messenger);

    await app.handle(messenger, textIncoming('telegram', '42', '/date 1405/10/03'));

    expect(messenger.sent).toHaveLength(1);
    expect(messenger.sent[0]!.text).toContain('شمسی');
    expect(store.allUserKeys()).toEqual(['telegram:42']);
  });

  it('runs a button flow with the shared keyboard', async () => {
    const { app } = makeApp();
    const messenger = new FakeMessenger('telegram');
    app.register(messenger);

    await app.handle(messenger, {
      platform: 'telegram',
      userId: '7',
      chatId: '7',
      firstName: 'علی',
      kind: 'callback',
      data: 'kb',
      messageId: '100',
      callbackId: 'cb-1',
    });
    expect(messenger.answers).toHaveLength(1);
    expect(messenger.edits[0]!.text).toContain('درستش کنم');

    await app.handle(messenger, textIncoming('telegram', '7', 'sghl'));
    const last = messenger.sent[messenger.sent.length - 1]!;
    expect(last.text).toContain('سلام');
  });

  it('saves WhatsApp users under their phone number', async () => {
    const { app, store } = makeApp();
    const messenger = new FakeMessenger('whatsapp');
    app.register(messenger);

    await app.handle(messenger, textIncoming('whatsapp', '989121234567', 'سلام'));

    expect(store.allUserKeys()).toEqual(['whatsapp:989121234567']);
    expect(messenger.sent[0]!.keyboard).toBeDefined();
    expect(flattenKeyboard(messenger.sent[0]!.keyboard!)).toHaveLength(6);
  });

  it('turns a numbered reply into a button tap on button-less platforms', async () => {
    const { app, menus } = makeApp();
    const messenger = new FakeMessenger('whatsapp');
    app.register(messenger);
    const items = flattenKeyboard(mainMenu());
    menus.remember('whatsapp:98912', items);

    // «۱» is the first main menu item: keyboard fixer.
    await app.handle(messenger, textIncoming('whatsapp', '98912', '۱'));

    expect(messenger.answers).toHaveLength(1);
    // A numbered reply is a text message, so the prompt comes as a new message.
    expect(messenger.edits).toHaveLength(0);
    expect(messenger.sent[0]!.text).toContain('درستش کنم');
  });

  it('keeps mode text as text when a numbered menu is also open', async () => {
    const { app, menus } = makeApp();
    const messenger = new FakeMessenger('telegram');
    app.register(messenger);
    menus.remember('telegram:5', flattenKeyboard(mainMenu()));

    await app.handle(messenger, {
      platform: 'telegram',
      userId: '5',
      chatId: '5',
      firstName: 'سارا',
      kind: 'callback',
      data: 'note:add',
      messageId: '1',
      callbackId: 'cb',
    });
    await app.handle(messenger, textIncoming('telegram', '5', '1'));

    const last = messenger.sent[messenger.sent.length - 1]!;
    expect(last.text).toContain('یادداشت ذخیره شد');
  });
});

describe('WhatsApp adapter', () => {
  it('parses text, button and list replies from the webhook body', () => {
    const body = {
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              value: {
                contacts: [{ wa_id: '16505551234', profile: { name: 'Sheena' } }],
                messages: [
                  { from: '16505551234', id: 'wamid.1', type: 'text', text: { body: 'سلام' } },
                  {
                    from: '16505551234',
                    id: 'wamid.2',
                    type: 'interactive',
                    interactive: { type: 'button_reply', button_reply: { id: 'kb', title: 'اصلاح کیبورد' } },
                  },
                  {
                    from: '16505551234',
                    id: 'wamid.3',
                    type: 'interactive',
                    interactive: { type: 'list_reply', list_reply: { id: 'rates:fiat', title: 'نرخ ارز' } },
                  },
                  { from: '16505551234', id: 'wamid.4', type: 'image' },
                ],
              },
            },
          ],
        },
      ],
    };
    const events = parseWhatsAppWebhook(body);
    expect(events).toEqual([
      { platform: 'whatsapp', userId: '16505551234', chatId: '16505551234', firstName: 'Sheena', kind: 'text', text: 'سلام' },
      { platform: 'whatsapp', userId: '16505551234', chatId: '16505551234', firstName: 'Sheena', kind: 'callback', data: 'kb' },
      { platform: 'whatsapp', userId: '16505551234', chatId: '16505551234', firstName: 'Sheena', kind: 'callback', data: 'rates:fiat' },
      { platform: 'whatsapp', userId: '16505551234', chatId: '16505551234', firstName: 'Sheena', kind: 'other' },
    ]);
    expect(parseWhatsAppWebhook({ object: 'page', entry: [] })).toEqual([]);
  });

  it('sends buttons for up to 3 choices and a list for more', async () => {
    const { fetchFn, calls } = fakeFetch();
    const wa = new WhatsAppMessenger(WA_CONFIG, undefined, fetchFn);
    const target: Target = { userKey: 'whatsapp:16505551234', chatId: '16505551234' };

    await wa.send(target, 'منو', [
      [{ label: 'اصلاح کیبورد', data: 'kb' }, { label: 'تبدیل تاریخ', data: 'date' }],
    ]);
    await wa.send(target, 'یکی از گزینه‌های زیر را انتخاب کن:', mainMenu());

    expect(calls[0]!.url).toBe('https://graph.test/v23.0/106540352242922/messages');
    expect(calls[0]!.headers.authorization).toBe('Bearer wa-token');
    expect(calls[0]!.body.type).toBe('interactive');
    expect(calls[0]!.body.interactive.type).toBe('button');
    expect(calls[0]!.body.interactive.action.buttons).toHaveLength(2);
    expect(calls[0]!.body.interactive.action.buttons[0].reply).toEqual({ id: 'kb', title: 'اصلاح کیبورد' });

    expect(calls[1]!.body.type).toBe('interactive');
    expect(calls[1]!.body.interactive.type).toBe('list');
    expect(calls[1]!.body.interactive.action.sections[0].rows).toHaveLength(6);
    expect(calls[1]!.body.interactive.body.text).toContain('گزینه‌های زیر');
  });

  it('falls back to a numbered text menu for more than 10 choices', async () => {
    const { fetchFn, calls } = fakeFetch();
    const menus = new NumberedMenus();
    const wa = new WhatsAppMessenger(WA_CONFIG, menus, fetchFn);
    const target: Target = { userKey: 'whatsapp:16505551234', chatId: '16505551234' };
    const many = Array.from({ length: 12 }, (_, i) => ({ label: `گزینه ${i + 1}`, data: `d:${i + 1}` }));

    await wa.send(target, 'لیست بلند', many);

    expect(calls[0]!.body.type).toBe('text');
    expect(calls[0]!.body.text.body).toContain('۱. گزینه 1');
    expect(calls[0]!.body.text.body).toContain('۱۲. گزینه 12');
    expect(menus.resolve('whatsapp:16505551234', '3')).toBe('d:3');
  });

  it('reports a Graph API error', async () => {
    const failing = (async () =>
      new Response(JSON.stringify({ error: { code: 190, message: 'Invalid OAuth access token' } }), {
        status: 401,
      })) as unknown as typeof fetch;
    const wa = new WhatsAppMessenger(WA_CONFIG, undefined, failing);
    await expect(
      wa.send({ userKey: 'whatsapp:1', chatId: '1' }, 'سلام'),
    ).rejects.toThrow(/Graph API 401: 190 Invalid OAuth access token/);
  });
});

describe('Instagram adapter', () => {
  it('parses messages, quick replies and postbacks', () => {
    const body = {
      object: 'instagram',
      entry: [
        {
          id: '17841400000000000',
          messaging: [
            { sender: { id: '111' }, recipient: { id: '999' }, message: { mid: 'm1', text: 'سلام' } },
            {
              sender: { id: '111' },
              recipient: { id: '999' },
              message: { mid: 'm2', text: 'اصلاح کیبورد', quick_reply: { payload: 'kb' } },
            },
            { sender: { id: '111' }, recipient: { id: '999' }, message: { mid: 'm3', text: 'echo', is_echo: true } },
            { sender: { id: '111' }, recipient: { id: '999' }, postback: { title: 'منو', payload: 'menu' } },
            { sender: { id: '111' }, recipient: { id: '999' }, read: { watermark: 1 } },
          ],
        },
      ],
    };
    const events = parseInstagramWebhook(body);
    expect(events).toEqual([
      { platform: 'instagram', userId: '111', chatId: '111', firstName: '', kind: 'text', text: 'سلام' },
      { platform: 'instagram', userId: '111', chatId: '111', firstName: '', kind: 'callback', data: 'kb' },
      { platform: 'instagram', userId: '111', chatId: '111', firstName: '', kind: 'callback', data: 'menu' },
    ]);
  });

  it('sends quick replies and falls back to a numbered text', async () => {
    const { fetchFn, calls } = fakeFetch();
    const menus = new NumberedMenus();
    const ig = new InstagramMessenger(IG_CONFIG, menus, fetchFn);
    const target: Target = { userKey: 'instagram:111', chatId: '111' };

    await ig.send(target, 'یکی از گزینه‌های زیر را انتخاب کن:', mainMenu());
    expect(calls[0]!.url).toBe('https://graph.instagram.test/v23.0/17841400000000000/messages');
    expect(calls[0]!.body.recipient).toEqual({ id: '111' });
    expect(calls[0]!.body.message.quick_replies).toHaveLength(6);
    expect(calls[0]!.body.message.quick_replies[0]).toEqual({
      content_type: 'text',
      title: 'اصلاح کیبورد',
      payload: 'kb',
    });

    const many = Array.from({ length: 14 }, (_, i) => ({ label: `گزینه ${i + 1}`, data: `d:${i + 1}` }));
    await ig.send(target, 'لیست بلند', many);
    expect(calls[1]!.body.message.quick_replies).toBeUndefined();
    expect(calls[1]!.body.message.text).toContain('۱۴. گزینه 14');
    expect(menus.resolve('instagram:111', '14')).toBe('d:14');
  });
});

describe('config', () => {
  it('needs at least one platform', () => {
    expect(() => loadConfig({})).toThrow(/No platform is configured/);
  });

  it('reads Telegram and Bale tokens', () => {
    const config = loadConfig({ BOT_TOKEN: 't1', BALE_TOKEN: 'b1', ADMIN_IDS: '7495490294, 12345' });
    expect(config.botToken).toBe('t1');
    expect(config.baleToken).toBe('b1');
    expect(config.adminIds).toEqual(['7495490294', '12345']);
    expect(config.webhook).toBeNull();
  });

  it('builds the webhook config only when Meta variables are complete', () => {
    expect(() => loadConfig({ WHATSAPP_TOKEN: 'wa' })).toThrow(/WHATSAPP_PHONE_NUMBER_ID/);
    expect(() =>
      loadConfig({ WHATSAPP_TOKEN: 'wa', WHATSAPP_PHONE_NUMBER_ID: '123' }),
    ).toThrow(/WHATSAPP_VERIFY_TOKEN/);

    const config = loadConfig({
      WHATSAPP_TOKEN: 'wa',
      WHATSAPP_PHONE_NUMBER_ID: '123',
      WHATSAPP_VERIFY_TOKEN: 'verify',
      WHATSAPP_APP_SECRET: 'secret',
      WEBHOOK_PORT: '9000',
    });
    expect(config.webhook).toEqual({
      port: 9000,
      host: '127.0.0.1',
      whatsapp: {
        token: 'wa',
        phoneNumberId: '123',
        verifyToken: 'verify',
        appSecret: 'secret',
        apiBase: 'https://graph.facebook.com/v23.0',
      },
    });
  });
});

describe('webhook server', () => {
  async function withServer(fn: (baseUrl: string, messenger: FakeMessenger) => Promise<void>): Promise<void> {
    const { app } = makeApp();
    const messenger = new FakeMessenger('whatsapp');
    const server: Server = await startWebhookServer({
      port: 0,
      host: '127.0.0.1',
      app,
      routes: [
        {
          path: '/whatsapp',
          verifyToken: 'verify-me',
          appSecret: 'app-secret',
          messenger,
          parse: parseWhatsAppWebhook,
        },
      ],
    });
    try {
      const { port } = server.address() as AddressInfo;
      await fn(`http://127.0.0.1:${port}`, messenger);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }

  it('answers the Meta verification GET', async () => {
    await withServer(async (baseUrl) => {
      const ok = await fetch(
        `${baseUrl}/whatsapp?hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=abc123`,
      );
      expect(ok.status).toBe(200);
      expect(await ok.text()).toBe('abc123');

      const bad = await fetch(`${baseUrl}/whatsapp?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=abc`);
      expect(bad.status).toBe(403);
    });
  });

  it('rejects a bad signature and handles a signed message', async () => {
    await withServer(async (baseUrl, messenger) => {
      const body = JSON.stringify({
        object: 'whatsapp_business_account',
        entry: [{ changes: [{ value: { messages: [{ from: '16505551234', type: 'text', text: { body: '/menu' } }] } }] }],
      });

      const bad = await fetch(`${baseUrl}/whatsapp`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-hub-signature-256': 'sha256=00' },
        body,
      });
      expect(bad.status).toBe(401);

      const signature = `sha256=${createHmac('sha256', 'app-secret').update(body).digest('hex')}`;
      const good = await fetch(`${baseUrl}/whatsapp`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-hub-signature-256': signature },
        body,
      });
      expect(good.status).toBe(200);
      expect(await good.text()).toBe('EVENT_RECEIVED');

      for (let i = 0; i < 20 && messenger.sent.length === 0; i++) {
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      expect(messenger.sent).toHaveLength(1);
      expect(messenger.sent[0]!.keyboard).toBeDefined();
    });
  });
});
