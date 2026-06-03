import 'dotenv/config';
import pino from 'pino';
import { buildBot } from './bot.js';
import { SessionStore } from './session.js';
import { buildHttp } from './webhook.js';

const log = pino({ name: 'aurora-calendar-picker.main' });

// Re-export public API for npm consumers
export * from './callback.js';
export * from './calendar.js';
export * from './time-picker.js';
export * from './session.js';
export * from './bot.js';
export * from './webhook.js';
export * from './types.js';
export * from './locales.js';

async function main(): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error('TELEGRAM_BOT_TOKEN env var is required');

  const port = Number(process.env.PORT ?? 3000);
  const authSecret = process.env.AUTH_SECRET;
  const defaultLocale = process.env.DEFAULT_LOCALE ?? 'de-DE';

  const store = new SessionStore(30);

  const botConfig = {
    token,
    store,
    defaultLocale,
    onResult: async (result: import('./types.js').PickerResult) => {
      log.info({ result }, 'picker result');
    },
  };

  const bot = buildBot(botConfig);

  const useWebhook = !!process.env.WEBHOOK_DOMAIN;
  if (useWebhook) {
    const domain = process.env.WEBHOOK_DOMAIN!;
    await buildHttp({ port, bot, store, botConfig, authSecret });
    await bot.telegram.setWebhook(`${domain}/telegram/${bot.secretPathComponent()}`);
    log.info({ domain }, 'Telegram webhook registered');
  } else {
    await buildHttp({ port, bot, store, botConfig, authSecret });
    await bot.telegram.deleteWebhook().catch(() => undefined);
    await bot.launch();
    log.info('bot polling (no WEBHOOK_DOMAIN set)');
  }

  // Graceful shutdown
  const stop = async (sig: string) => {
    log.info({ sig }, 'shutting down');
    bot.stop(sig);
    store.dispose();
    process.exit(0);
  };
  process.once('SIGINT', () => stop('SIGINT'));
  process.once('SIGTERM', () => stop('SIGTERM'));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    log.error({ err }, 'fatal');
    process.exit(1);
  });
}
