import Fastify, { type FastifyInstance } from 'fastify';
import { DateTime } from 'luxon';
import type { Telegraf } from 'telegraf';
import pino from 'pino';
import { startPicker } from './bot.js';
import type { SessionStore } from './session.js';
import type { BotConfig } from './bot.js';

const log = pino({ name: 'aurora-calendar-picker.webhook' });

export interface WebhookConfig {
  port: number;
  bot: Telegraf;
  store: SessionStore;
  botConfig: BotConfig;
  /** Shared secret required as `Authorization: Bearer <secret>` for all POST endpoints. */
  authSecret?: string;
}

/**
 * Trigger payload posted by n8n (or any caller) to start a picker.
 */
export interface TriggerPayload {
  /** Where to render the picker. Required. */
  chatId: number;
  /** Optional intro text shown above the keyboard. */
  prompt?: string;
  /** Caller metadata that travels with the result. */
  meta?: Record<string, string>;
  /** Webhook URL to POST the result to once the user submits. */
  callbackUrl?: string;
  /** Optional starting month (YYYY-MM). Defaults to now. */
  startMonth?: string;
}

export async function buildHttp(cfg: WebhookConfig): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });

  // Auth middleware on POST routes only
  app.addHook('onRequest', async (req, reply) => {
    if (req.method !== 'POST') return;
    if (!cfg.authSecret) return;
    const auth = req.headers.authorization;
    if (auth !== `Bearer ${cfg.authSecret}`) {
      reply.code(401).send({ error: 'unauthorized' });
    }
  });

  app.get('/health', async () => ({
    status: 'ok',
    sessions: cfg.store.size(),
    uptime: process.uptime(),
  }));

  // n8n-friendly: POST /trigger with chatId and optional callbackUrl
  app.post<{ Body: TriggerPayload }>('/trigger', async (req, reply) => {
    const body = req.body;
    if (!body?.chatId) {
      reply.code(400).send({ error: 'chatId is required' });
      return;
    }

    // Build a minimal Context-like object that has the methods startPicker needs
    const chat = { id: body.chatId, type: 'private' as const };
    const fakeCtx = {
      chat,
      reply: async (text: string, extra?: unknown) => {
        // @ts-expect-error — telegraf typings are loose around extra
        return cfg.bot.telegram.sendMessage(body.chatId, text, extra);
      },
    };

    const startDate = body.startMonth
      ? DateTime.fromFormat(body.startMonth, 'yyyy-MM')
      : DateTime.now();

    try {
      // @ts-expect-error — fakeCtx implements the subset of Context we need
      const session = await startPicker(fakeCtx, cfg.botConfig, {
        meta: body.meta,
        callbackUrl: body.callbackUrl,
        startDate: startDate.isValid ? startDate : DateTime.now(),
      });
      reply.send({ ok: true, token: session?.token });
    } catch (err) {
      log.error({ err }, 'trigger failed');
      reply.code(500).send({ error: 'trigger failed' });
    }
  });

  // Telegram webhook receiver — only if WEBHOOK_DOMAIN env is set
  app.post(`/telegram/${cfg.bot.secretPathComponent()}`, async (req, reply) => {
    // @ts-expect-error — telegraf accepts an Update body directly
    await cfg.bot.handleUpdate(req.body, reply.raw);
  });

  app.setNotFoundHandler((req, reply) => {
    reply.code(404).send({ error: 'not found' });
  });

  await app.listen({ port: cfg.port, host: '0.0.0.0' });
  log.info({ port: cfg.port }, 'webhook server up');
  return app;
}
