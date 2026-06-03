import { DateTime } from 'luxon';
import pino from 'pino';
import { Markup, Telegraf } from 'telegraf';
import type { Context } from 'telegraf';
import { buildCalendarKeyboard } from './calendar.js';
import { decode, generateToken } from './callback.js';
import { getLocale } from './locales.js';
import type { SessionStore } from './session.js';
import { buildTimePickerKeyboard } from './time-picker.js';
import type { PickerLocale, PickerResult, PickerSession, TimePickerConfig } from './types.js';

const log = pino({ name: 'aurora-calendar-picker', level: process.env.LOG_LEVEL ?? 'info' });

export interface BotConfig {
  token: string;
  store: SessionStore;
  defaultLocale?: string;
  timeConfig?: Partial<TimePickerConfig>;
  /** Called when the user finishes picking. Default: just log. */
  onResult?: (result: PickerResult, session: PickerSession) => Promise<void> | void;
}

export function buildBot(cfg: BotConfig): Telegraf {
  const bot = new Telegraf(cfg.token);

  bot.command('start', async (ctx) => {
    await ctx.reply(
      '👋 Aurora Calendar Picker.\n\n' +
        'Use /pick to open a date+time picker.\n\n' +
        'For n8n / webhook integration see the README on GitHub.',
    );
  });

  bot.command('pick', async (ctx) => {
    await startPicker(ctx, cfg);
  });

  bot.on('callback_query', async (ctx) => {
    if (!('data' in ctx.callbackQuery)) {
      await ctx.answerCbQuery();
      return;
    }
    const action = decode(ctx.callbackQuery.data);
    if (action.kind === 'unknown') {
      await ctx.answerCbQuery('Unknown action');
      return;
    }
    if (action.kind === 'noop') {
      await ctx.answerCbQuery();
      return;
    }

    const session = cfg.store.get(action.token);
    if (!session) {
      await ctx.answerCbQuery('Session expired — please /pick again', { show_alert: true });
      await ctx.editMessageText('⏱️ Session expired. Use /pick to start over.').catch(() => {});
      return;
    }

    const locale = getLocale(cfg.defaultLocale);

    switch (action.kind) {
      case 'nav':
        session.viewYear = action.year;
        session.viewMonth = action.month;
        cfg.store.put(session);
        await renderCalendar(ctx, session, locale);
        await ctx.answerCbQuery();
        return;

      case 'day':
        session.selectedDate = action.date;
        session.stage = 'time';
        cfg.store.put(session);
        await renderTime(ctx, session, locale, cfg.timeConfig);
        await ctx.answerCbQuery();
        return;

      case 'back':
        session.stage = 'calendar';
        session.selectedDate = undefined;
        cfg.store.put(session);
        await renderCalendar(ctx, session, locale);
        await ctx.answerCbQuery();
        return;

      case 'time': {
        if (!session.selectedDate) {
          await ctx.answerCbQuery('Pick a date first');
          return;
        }
        const result: PickerResult = {
          token: session.token,
          date: session.selectedDate,
          time: action.time,
          iso: DateTime.fromISO(`${session.selectedDate}T${action.time}`).toISO() ?? '',
          meta: session.meta,
        };

        await ctx.editMessageText(
          `✅ Termin: ${session.selectedDate} ${action.time}`,
        ).catch(() => {});
        await ctx.answerCbQuery('Saved');

        try {
          if (cfg.onResult) await cfg.onResult(result, session);
          if (session.callbackUrl) await postResult(session.callbackUrl, result);
        } catch (err) {
          log.error({ err, token: session.token }, 'onResult failed');
        }
        cfg.store.delete(session.token);
        return;
      }

      case 'cancel':
        cfg.store.delete(session.token);
        await ctx.editMessageText('🚫 Abgebrochen.').catch(() => {});
        await ctx.answerCbQuery();
        return;
    }
  });

  bot.catch((err) => {
    log.error({ err }, 'Bot error');
  });

  return bot;
}

export async function startPicker(
  ctx: Context,
  cfg: BotConfig,
  opts: {
    meta?: Record<string, string>;
    callbackUrl?: string;
    startDate?: DateTime;
  } = {},
): Promise<PickerSession | null> {
  if (!ctx.chat) return null;
  const start = opts.startDate ?? DateTime.now();
  const token = generateToken();
  const locale = getLocale(cfg.defaultLocale);

  const session: PickerSession = {
    token,
    chatId: ctx.chat.id,
    messageId: 0,
    stage: 'calendar',
    viewYear: start.year,
    viewMonth: start.month,
    meta: opts.meta,
    callbackUrl: opts.callbackUrl,
    createdAt: Date.now(),
  };

  const { rows, headerText } = buildCalendarKeyboard({
    token,
    year: session.viewYear,
    month: session.viewMonth,
    locale,
  });

  const sent = await ctx.reply(`📅 ${headerText}\n\nWähle ein Datum:`, Markup.inlineKeyboard(rows));
  session.messageId = sent.message_id;
  cfg.store.put(session);
  return session;
}

async function renderCalendar(ctx: Context, session: PickerSession, locale: PickerLocale): Promise<void> {
  const { rows, headerText } = buildCalendarKeyboard({
    token: session.token,
    year: session.viewYear,
    month: session.viewMonth,
    locale,
  });
  await ctx.editMessageText(`📅 ${headerText}\n\nWähle ein Datum:`, {
    reply_markup: { inline_keyboard: rows },
  });
}

async function renderTime(
  ctx: Context,
  session: PickerSession,
  locale: PickerLocale,
  config?: Partial<TimePickerConfig>,
): Promise<void> {
  if (!session.selectedDate) return;
  const { rows, headerText } = buildTimePickerKeyboard({
    token: session.token,
    locale,
    selectedDate: session.selectedDate,
    config,
  });
  await ctx.editMessageText(`${headerText}\n\nWähle eine Uhrzeit:`, {
    reply_markup: { inline_keyboard: rows },
  });
}

async function postResult(url: string, result: PickerResult): Promise<void> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(result),
  });
  if (!res.ok) {
    throw new Error(`Webhook POST ${url} returned ${res.status}`);
  }
}
