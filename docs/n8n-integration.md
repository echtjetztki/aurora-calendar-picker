# n8n integration

Two patterns for wiring `aurora-calendar-picker` into an n8n workflow. Pattern A (two workflows) is what we actually run in production for the Aurora Mayer bot — it isolates the picker from the calling workflow and survives n8n restarts.

## Pattern A — start picker / receive result (recommended)

You end up with two workflows: the one that **starts** the picker and the one that **receives** the result.

### Workflow 1: trigger the picker

Add an **HTTP Request** node anywhere you'd otherwise have asked a human for a date+time:

| Field | Value |
|---|---|
| Method | POST |
| URL | `https://calendar.yourhost.tld/trigger` |
| Authentication | Header → `Authorization: Bearer {{ $env.CALENDAR_PICKER_SECRET }}` |
| Body type | JSON |
| Body | (see below) |

```json
{
  "chatId": 1206679112,
  "callbackUrl": "https://n8n.yourhost.tld/webhook/aurora-pick-done",
  "meta": {
    "senderId": "{{ $('Instagram Trigger1').item.json.senderId }}",
    "leadId": "{{ $json.lead_id }}"
  },
  "startMonth": "{{ $now.toFormat('yyyy-MM') }}"
}
```

The workflow returns immediately. The human now has a calendar in Telegram. While they're picking, your main workflow continues with whatever else needs doing (or just ends — it'll be re-triggered when the result lands).

### Workflow 2: receive the result

| Node | Config |
|---|---|
| **Webhook (Trigger)** | Path: `aurora-pick-done`, Method: POST, Response Mode: "When last node finishes" |
| → Set | Pull `meta.senderId`, `date`, `time`, `iso` from the body |
| → Whatever you actually wanted to do (send IG message, insert into Postgres, fire Pushover, etc.) |

The webhook body matches the `PickerResult` shape:

```json
{
  "token": "a3b9k2",
  "date": "2026-06-15",
  "time": "14:00",
  "iso": "2026-06-15T14:00:00.000+02:00",
  "meta": { "senderId": "...", "leadId": "..." }
}
```

`meta` is whatever you sent in the trigger, untouched. Use it to look up the lead, conversation, or whatever else needs the picked time.

### Why two workflows

- The trigger workflow finishes in ~1s regardless of how long the human takes.
- If n8n restarts or you redeploy the calling workflow while the human is picking, the picker survives — it's in the calendar-picker service, not in n8n state.
- The receive workflow can be reused by anything that needs to handle a finished pick (other bots, other channels).

## Pattern B — single workflow with Wait node

If you really want a single linear workflow:

```
[ trigger ]
   ↓
[ HTTP Request: POST /trigger ]   ← starts picker, gets back { token }
   ↓
[ Wait node — "On webhook call" ]   ← n8n gives you a one-shot webhook URL
   ↓                                  pass that URL as callbackUrl above
[ ... do something with the result ]
```

This works, but if n8n restarts mid-pick the wait is lost. Pattern A doesn't have that problem.

To use it, change the HTTP Request body to:

```json
{
  "chatId": 1206679112,
  "callbackUrl": "{{ $execution.resumeUrl }}",
  "meta": { ... }
}
```

`$execution.resumeUrl` is the URL of the downstream Wait node.

## Auth

Pick a strong `AUTH_SECRET` and set it both in the picker service's `.env` and in n8n as a credential / env var. Without it, anyone who guesses your `/trigger` URL can spam your Telegram bot.

## Reusing across many bots

One running instance of `aurora-calendar-picker` can serve many calling workflows — the picker doesn't care who triggered it, only what `chatId` to render to and where to POST the result. Run a single instance, set `AUTH_SECRET`, and point every workflow at the same `/trigger` URL.
