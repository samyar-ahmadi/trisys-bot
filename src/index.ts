import { loadConfig, loadDotEnv } from './config.js';
import { openDatabase } from './db/database.js';
import { Store } from './db/store.js';
import { RateLimiter } from './lib/rate-limit.js';
import { RateService } from './services/rates.js';
import { ReminderScheduler } from './services/scheduler.js';
import { Sessions } from './core/sessions.js';
import { NumberedMenus } from './core/numbered.js';
import { App } from './core/app.js';
import { BOT_COMMANDS } from './handlers/commands.js';
import { TelegramLikePlatform } from './platforms/telegram.js';
import { WhatsAppMessenger, parseWhatsAppWebhook } from './platforms/whatsapp.js';
import { InstagramMessenger, parseInstagramWebhook } from './platforms/instagram.js';
import { startWebhookServer, type WebhookRoute } from './server/webhooks.js';
import { log } from './services/logger.js';
import type { Server } from 'node:http';

const BALE_API_ROOT = 'https://tapi.bale.ai';

async function main(): Promise<void> {
  loadDotEnv();
  const config = loadConfig();

  const db = openDatabase(config.dbPath);
  const store = new Store(db);
  const sessions = new Sessions();
  const limiter = new RateLimiter(config.rateLimitWindowMs, config.rateLimitMax);
  const rates = new RateService();
  const menus = new NumberedMenus();
  const app = new App({ config, store, sessions, rates, limiter, menus });

  const polling: TelegramLikePlatform[] = [];
  const enabled: string[] = [];

  const addTelegramLike = (platform: 'telegram' | 'bale', token: string, apiRoot?: string): void => {
    const bot = new TelegramLikePlatform({
      platform,
      token,
      apiRoot,
      commands: platform === 'telegram' ? BOT_COMMANDS : undefined,
      onIncoming: (messenger, incoming) => app.handle(messenger, incoming),
    });
    app.register(bot.messenger);
    polling.push(bot);
    enabled.push(platform);
  };

  if (config.botToken) addTelegramLike('telegram', config.botToken);
  if (config.baleToken) addTelegramLike('bale', config.baleToken, BALE_API_ROOT);

  const routes: WebhookRoute[] = [];
  if (config.webhook?.whatsapp) {
    const wa = config.webhook.whatsapp;
    const messenger = new WhatsAppMessenger(wa, menus);
    app.register(messenger);
    routes.push({
      path: '/whatsapp',
      verifyToken: wa.verifyToken,
      appSecret: wa.appSecret,
      messenger,
      parse: parseWhatsAppWebhook,
    });
    enabled.push('whatsapp');
  }
  if (config.webhook?.instagram) {
    const ig = config.webhook.instagram;
    const messenger = new InstagramMessenger(ig, menus);
    app.register(messenger);
    routes.push({
      path: '/instagram',
      verifyToken: ig.verifyToken,
      appSecret: ig.appSecret,
      messenger,
      parse: parseInstagramWebhook,
    });
    enabled.push('instagram');
  }

  let server: Server | null = null;
  if (config.webhook && routes.length > 0) {
    server = await startWebhookServer({
      port: config.webhook.port,
      host: config.webhook.host,
      routes,
      app,
    });
  }

  const scheduler = new ReminderScheduler({
    store,
    config,
    intervalMs: 10_000,
    send: (userKey, text, keyboard) => app.send(userKey, text, keyboard),
  });

  let stopping = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (stopping) return;
    stopping = true;
    log.info(`${signal} received, shutting down`);
    scheduler.stop();
    await Promise.all(polling.map((p) => p.stop()));
    if (server) {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
    }
    store.close();
    process.exit(0);
  };
  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));

  for (const platform of polling) {
    try {
      await platform.init();
      await platform.start();
    } catch (error) {
      log.error(
        `${platform.messenger.platform}: start failed`,
        error instanceof Error ? error.message : error,
      );
    }
  }

  scheduler.start();
  log.info(
    `Bot started (platforms: ${enabled.join(', ') || 'none'}, admins: ${config.adminIds.length}, db: ${config.dbPath}, timezone offset: ${config.tzOffsetMinutes} min)`,
  );

  // Reminders are the only work left after startup; keep the process alive.
  await new Promise<void>(() => {});
}

main().catch((error) => {
  log.error('Fatal error while starting the bot', error instanceof Error ? error.message : error);
  process.exit(1);
});
