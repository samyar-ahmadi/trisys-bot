import { createHmac, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage as HttpRequest, type Server, type ServerResponse } from 'node:http';
import type { App } from '../core/app.js';
import type { Incoming, Messenger } from '../core/types.js';
import { log } from '../services/logger.js';

export interface WebhookRoute {
  /** URL path, e.g. `/whatsapp`. */
  path: string;
  verifyToken: string;
  /** Meta app secret for the X-Hub-Signature-256 check. Empty turns the check off. */
  appSecret: string;
  messenger: Messenger;
  parse: (body: unknown) => Incoming[];
}

export interface WebhookServerOptions {
  port: number;
  host: string;
  routes: WebhookRoute[];
  app: App;
}

const MAX_BODY_BYTES = 1_000_000;

function sameSecret(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function readBody(req: HttpRequest, limit: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('Body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

/** Create the HTTP server that receives Meta webhooks for WhatsApp and Instagram. */
export function startWebhookServer(options: WebhookServerOptions): Promise<Server> {
  const server = createServer((req, res) => {
    void handle(req, res, options).catch((error) => {
      log.error('Webhook request failed', error instanceof Error ? error.message : error);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port, options.host, () => {
      log.info(`Webhook server listening on http://${options.host}:${options.port}`);
      resolve(server);
    });
  });
}

async function handle(req: HttpRequest, res: ServerResponse, options: WebhookServerOptions): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const path = url.pathname.replace(/\/+$/, '') || '/';

  if (path === '/' && req.method === 'GET') {
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.end('ok');
    return;
  }

  const route = options.routes.find((r) => r.path === path);
  if (!route) {
    res.writeHead(404);
    res.end();
    return;
  }

  if (req.method === 'GET') {
    // Meta webhook verification.
    const mode = url.searchParams.get('hub.mode');
    const token = url.searchParams.get('hub.verify_token') ?? '';
    const challenge = url.searchParams.get('hub.challenge');
    if (mode === 'subscribe' && challenge !== null && sameSecret(token, route.verifyToken)) {
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.end(challenge);
      return;
    }
    res.writeHead(403);
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    res.writeHead(405);
    res.end();
    return;
  }

  const raw = await readBody(req, MAX_BODY_BYTES);

  if (route.appSecret !== '') {
    const header = req.headers['x-hub-signature-256'];
    const expected = `sha256=${createHmac('sha256', route.appSecret).update(raw).digest('hex')}`;
    if (typeof header !== 'string' || !sameSecret(header, expected)) {
      res.writeHead(401);
      res.end();
      return;
    }
  }

  let body: unknown;
  try {
    body = JSON.parse(raw.toString('utf8'));
  } catch {
    res.writeHead(400);
    res.end();
    return;
  }

  // Answer fast, then work.
  res.writeHead(200, { 'content-type': 'text/plain' });
  res.end('EVENT_RECEIVED');

  const incoming = route.parse(body);
  if (incoming.length === 0) return;
  void (async () => {
    for (const item of incoming) {
      await options.app.handle(route.messenger, item);
    }
  })().catch((error) => {
    log.error('Webhook handling failed', error instanceof Error ? error.message : error);
  });
}

