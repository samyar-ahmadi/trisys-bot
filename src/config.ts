export interface WhatsAppConfig {
  token: string;
  phoneNumberId: string;
  verifyToken: string;
  appSecret: string;
  apiBase: string;
}

export interface InstagramConfig {
  token: string;
  accountId: string;
  verifyToken: string;
  appSecret: string;
  apiBase: string;
}

export interface WebhookConfig {
  port: number;
  host: string;
  whatsapp?: WhatsAppConfig;
  instagram?: InstagramConfig;
}

export interface Config {
  /** Telegram bot token from BotFather. Empty when Telegram is off. */
  botToken: string;
  /** Bale bot token from Bale's botfather. Empty when Bale is off. */
  baleToken: string;
  adminIds: string[];
  dbPath: string;
  tzOffsetMinutes: number;
  rateLimitWindowMs: number;
  rateLimitMax: number;
  /** Webhook server for Meta platforms. Null when neither is set. */
  webhook: WebhookConfig | null;
}

function intFromEnv(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
}

function trim(value: string | undefined): string {
  return value?.trim() ?? '';
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const botToken = trim(env.BOT_TOKEN);
  const baleToken = trim(env.BALE_TOKEN);

  const metaVersion = trim(env.META_GRAPH_VERSION) || 'v23.0';

  const waToken = trim(env.WHATSAPP_TOKEN);
  const waPhoneId = trim(env.WHATSAPP_PHONE_NUMBER_ID);
  let whatsapp: WhatsAppConfig | undefined;
  if (waToken || waPhoneId) {
    if (!waToken || !waPhoneId) {
      throw new Error('WhatsApp needs both WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID.');
    }
    const verifyToken = trim(env.WHATSAPP_VERIFY_TOKEN);
    const appSecret = trim(env.WHATSAPP_APP_SECRET);
    if (!verifyToken || !appSecret) {
      throw new Error('WhatsApp needs WHATSAPP_VERIFY_TOKEN and WHATSAPP_APP_SECRET for the webhook.');
    }
    whatsapp = {
      token: waToken,
      phoneNumberId: waPhoneId,
      verifyToken,
      appSecret,
      apiBase: trim(env.WHATSAPP_API_BASE) || `https://graph.facebook.com/${metaVersion}`,
    };
  }

  const igToken = trim(env.INSTAGRAM_TOKEN);
  const igAccount = trim(env.INSTAGRAM_ACCOUNT_ID);
  let instagram: InstagramConfig | undefined;
  if (igToken || igAccount) {
    if (!igToken || !igAccount) {
      throw new Error('Instagram needs both INSTAGRAM_TOKEN and INSTAGRAM_ACCOUNT_ID.');
    }
    const verifyToken = trim(env.INSTAGRAM_VERIFY_TOKEN);
    const appSecret = trim(env.INSTAGRAM_APP_SECRET);
    if (!verifyToken || !appSecret) {
      throw new Error('Instagram needs INSTAGRAM_VERIFY_TOKEN and INSTAGRAM_APP_SECRET for the webhook.');
    }
    instagram = {
      token: igToken,
      accountId: igAccount,
      verifyToken,
      appSecret,
      apiBase: trim(env.INSTAGRAM_API_BASE) || `https://graph.instagram.com/${metaVersion}`,
    };
  }

  if (!botToken && !baleToken && !whatsapp && !instagram) {
    throw new Error(
      'No platform is configured. Set BOT_TOKEN (Telegram), BALE_TOKEN (Bale), or the WhatsApp / Instagram variables in .env.',
    );
  }

  const webhook: WebhookConfig | null =
    whatsapp || instagram
      ? {
          port: intFromEnv(env.WEBHOOK_PORT, 8080),
          host: trim(env.WEBHOOK_HOST) || '127.0.0.1',
          ...(whatsapp ? { whatsapp } : {}),
          ...(instagram ? { instagram } : {}),
        }
      : null;

  const adminIds = (env.ADMIN_IDS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s !== '');

  return {
    botToken,
    baleToken,
    adminIds,
    dbPath: trim(env.DB_PATH) || './data/bot.db',
    tzOffsetMinutes: intFromEnv(env.TZ_OFFSET_MINUTES, 210),
    rateLimitWindowMs: intFromEnv(env.RATE_LIMIT_WINDOW_MS, 1000),
    rateLimitMax: Math.max(1, intFromEnv(env.RATE_LIMIT_MAX, 5)),
    webhook,
  };
}

export function loadDotEnv(path = '.env'): void {
  try {
    process.loadEnvFile(path);
  } catch {
    // No .env file: environment variables are used as they are.
  }
}
