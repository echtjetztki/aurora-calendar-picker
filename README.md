# aurora-calendar-picker

A small Telegram bot service that renders an **inline calendar + time picker** entirely inside a chat — no web forms, no popups. Designed for n8n / HITL workflows that need a human to pick a concrete date and time as part of an automation.

Inspired by [karb0f0s/CalendarPicker](https://github.com/karb0f0s/CalendarPicker) (C#, archived 2021). Rewritten in TypeScript + Telegraf with a webhook API so it's drop-in usable from automation platforms.

## How it looks in Telegram

```
📅 Juni 2026

       «  Juni 2026  »
Mo Di Mi Do Fr Sa So
                01 02
03 04 05 06 07 08 09
10 11 12 13 14 15 16
17 18 19 20 21 22 23
24 25 26 27 28 29 30
✖ Abbrechen
```

User taps `15` → keyboard morphs into a time grid:

```
📅 2026-06-15

06:00 06:30 07:00 07:30
08:00 08:30 09:00 09:30
...
22:30 23:00 23:30
« Zurück   ✖ Abbrechen
```

User taps `14:00` → done. The bot edits the message to `✅ Termin: 2026-06-15 14:00`, posts the result to your `callbackUrl`, and frees the session.

## What you get

- Pure Telegram UX — every interaction stays inside the chat, no WebView
- Date navigation across months / years
- Configurable time grid (start/end hour, 15/30/60 min slots, columns per row)
- de-DE, en-US, es-ES locale presets (PRs welcome for more)
- Stateless callbacks: every button carries the session token, so multiple pickers in the same chat don't interfere
- Session TTL with automatic sweep — no memory leaks
- Webhook trigger (`POST /trigger`) so any platform can start a picker
- Webhook result delivery — you receive the finished pick at your own callback URL
- Both polling and Telegram-webhook modes supported
- Single Docker image, no external services

## Quick start

```bash
git clone https://github.com/echtjetztki/aurora-calendar-picker.git
cd aurora-calendar-picker
cp .env.example .env
# put your TELEGRAM_BOT_TOKEN in .env
npm install
npm run dev
```

Open a chat with your bot, send `/pick`. You should see the calendar.

## Configuration

All via env vars (`.env`):

| Var | Default | Description |
|---|---|---|
| `TELEGRAM_BOT_TOKEN` | — | Required. Bot token from @BotFather. |
| `PORT` | `3000` | HTTP server port. |
| `AUTH_SECRET` | (none) | If set, POST `/trigger` requires `Authorization: Bearer <secret>`. |
| `DEFAULT_LOCALE` | `de-DE` | One of `de-DE`, `en-US`, `es-ES`. |
| `LOG_LEVEL` | `info` | pino log level. |
| `WEBHOOK_DOMAIN` | (none) | If set, the bot runs in Telegram-webhook mode at `${WEBHOOK_DOMAIN}/telegram/<secret>`. Otherwise long-polling. |

## Triggering a picker from your platform

Once the bot is reachable, anything can start a picker by POST'ing to `/trigger`:

```bash
curl -X POST https://calendar.example.com/trigger \
  -H "Authorization: Bearer $AUTH_SECRET" \
  -H "Content-Type: application/json" \
  -d '{
    "chatId": 1206679112,
    "callbackUrl": "https://n8n.example.com/webhook/aurora-pick-done",
    "meta": {
      "senderId": "1530263575471067",
      "leadId": "abc-123"
    },
    "startMonth": "2026-06"
  }'
```

Response: `{ "ok": true, "token": "a3b9k2" }`

When the human finishes picking, the bot POSTs to your `callbackUrl`:

```json
{
  "token": "a3b9k2",
  "date": "2026-06-15",
  "time": "14:00",
  "iso": "2026-06-15T14:00:00.000+02:00",
  "meta": {
    "senderId": "1530263575471067",
    "leadId": "abc-123"
  }
}
```

The `meta` you sent in the trigger comes back unchanged — that's how you correlate the result with whatever business object started the picker.

## Programmatic use (library)

If you'd rather embed this in your own Telegraf bot, import the building blocks:

```ts
import { Telegraf } from 'telegraf';
import {
  SessionStore,
  buildCalendarKeyboard,
  buildTimePickerKeyboard,
  decode,
  getLocale,
} from 'aurora-calendar-picker';

const bot = new Telegraf(process.env.TELEGRAM_BOT_TOKEN!);
const store = new SessionStore();
const locale = getLocale('de-DE');

// see src/bot.ts for the full callback_query handler
```

## Architecture

- `src/calendar.ts` — pure: generates the inline_keyboard grid for a month view
- `src/time-picker.ts` — pure: generates a time-slot grid
- `src/callback.ts` — encodes/decodes the `acp:<token>:<action>:<args>` callback_data scheme (under 64 bytes — see comments)
- `src/session.ts` — in-memory TTL store. Swap with Redis for multi-instance.
- `src/bot.ts` — wires Telegraf to the building blocks
- `src/webhook.ts` — Fastify HTTP server: `/health`, `/trigger`, and the Telegram webhook receiver
- `src/index.ts` — entry point. Decides polling vs webhook based on `WEBHOOK_DOMAIN`.

## n8n integration

Two recipes in [`docs/n8n-integration.md`](docs/n8n-integration.md):

1. **HTTP Request → POST /trigger** to start a picker; **Webhook trigger** to receive the result. Two workflows, fully decoupled.
2. Inline in a single workflow using n8n's "wait for webhook" node.

## Deployment

```bash
docker compose up -d
```

The image is multi-stage (`builder` + `runner`), runs as `node` (non-root), exposes `:3000`. Behind a reverse proxy that terminates TLS, set `WEBHOOK_DOMAIN=https://your-domain` so Telegram uses the webhook (lower latency than polling).

## Why callback_data and not WebApp?

WebApps look slicker but require a public HTTPS frontend, BotFather Mini-App registration, and a JS bundle. Callback buttons work in every Telegram client — desktop, mobile, web — with zero extra moving parts. For a date+time picker, the difference in polish isn't worth the operational tax.

## License

MIT — see [LICENSE](LICENSE).

## Acknowledgements

- The original [CalendarPicker](https://github.com/karb0f0s/CalendarPicker) (C# / Telegram.Bot.Framework, archived 2021) for the keyboard layout idea.
- [Telegraf](https://telegraf.js.org/) for the Telegram bot framework.
- [Luxon](https://moment.github.io/luxon/) for sane date math.
