# Scheduled Discord Webhooks

Lightweight Node.js scheduler that sends Discord webhook messages on a defined cron schedule. Managed entirely through an interactive terminal UI — no config file editing required.

**Runtime:** Node.js 18+
**Dependencies:** `node-cron`, `dotenv`, `@inquirer/*` (3 tiny packages)
**Memory at idle:** ~25–40 MB. No HTTP server, no file watchers.

---

## Quick Start

```bash
git clone <repo-url>
cd Scheduled-discord-webhooks
npm install
cp .env.example .env
npm run tui
```

First steps inside the TUI:
1. **Manage Webhooks** → Add new webhook (paste your Discord webhook URL)
2. **Manage Messages** → Add new job (choose webhook, set cron, add content)
3. **Deploy / PM2** → Start → Save config → Enable autostart

---

## TUI Guide

Launch with `npm run tui`.

```
Main Menu
├── Manage Messages     — create, edit, enable/disable, test-send scheduled jobs
├── Manage Webhooks     — add/remove Discord webhook URLs (stored in .env)
├── Deploy / PM2        — start/reload/stop the scheduler, configure autostart
└── Exit
```

### Manage Webhooks

Webhook URLs are stored in `.env` under names like `WEBHOOK_GENERAL`. The TUI reads and writes this file directly — you never need to edit it manually.

```
Manage Webhooks
├── [list of configured webhooks with masked URLs]
├── + Add new webhook   — enter a name (WEBHOOK_XXX) and the Discord URL
└── Back
```

### Manage Messages

```
Manage Messages
├── [● enabled / ○ disabled] job list
├── Select a job →
│     ├── Toggle enabled/disabled
│     ├── Edit (ID, cron, webhook, content, embeds, JSON editor, paste JSON)
│     ├── Test Send — sends immediately, ignores schedule
│     └── Delete
└── + Add new job
```

When adding or editing a message, choose how to define the message body:
- **Form** — simple prompts for text and a basic embed
- **Paste JSON** — paste a full Discord webhook JSON payload directly in the terminal (type `---` on a new line to finish)
- **Open in editor** — opens `$EDITOR` (nano/vim) with a template

The JSON format is the standard Discord webhook body — supports `embeds`, `components` (buttons), `content`, `username`, `avatar_url`.

### Deploy / PM2

```
Deploy / PM2
├── Status              — show if the scheduler is running
├── Start / Reload      — launch or hot-reload without downtime
├── Stop
├── Save PM2 config     — persist process list across reboots
├── Enable autostart    — generate the systemd/launchd startup command
├── View recent logs    — last 50 lines from logs/out.log
└── Back
```

---

## Server Deployment

### Requirements

- Node.js 18+
- PM2 installed globally: `npm install -g pm2`

### Steps

```bash
# On the server
git clone <repo-url>
cd Scheduled-discord-webhooks
npm install          # also installs the git pre-commit security hook
cp .env.example .env
nano .env            # paste your real webhook URLs

npm run tui
# → Deploy / PM2 → Start
# → Deploy / PM2 → Save PM2 config
# → Deploy / PM2 → Enable autostart
#   (copy and run the sudo command it prints)
```

### Manual PM2 commands (without TUI)

```bash
pm2 start ecosystem.config.js   # first start
pm2 reload discord-scheduler    # reload after changes to messages.json
pm2 stop discord-scheduler
pm2 logs discord-scheduler      # live log tail
pm2 save                        # persist after reboot
pm2 startup                     # generate autostart command
```

### After updating messages

Changes to `messages.json` (via TUI or manually) require a reload:

```
npm run tui → Deploy / PM2 → Start / Reload
```

or:

```bash
pm2 reload discord-scheduler
```

---

## Security

### .env is never committed

- `.env` is in `.gitignore`
- A **git pre-commit hook** (installed automatically by `npm install`) blocks any commit that includes `.env` or a real Discord webhook URL in staged files
- `.env.example` is committed — it contains only placeholder values

### What is safe to commit

- `messages.json` — contains only webhook variable names (like `WEBHOOK_GENERAL`), never the actual URLs
- All source files

---

## Cron Expression Reference

```
┌─────────── minute  (0–59)
│ ┌───────── hour    (0–23)
│ │ ┌─────── day of month (1–31)
│ │ │ ┌───── month  (1–12)
│ │ │ │ ┌─── day of week (0–7, 0 and 7 = Sunday)
│ │ │ │ │
* * * * *
```

| Expression | Meaning |
|---|---|
| `0 9 * * 1` | Every Monday at 9:00 AM |
| `0 21 * * 2,4` | Tuesday and Thursday at 9:00 PM |
| `0 18 * * *` | Every day at 6:00 PM |
| `0 12 * * 1-5` | Weekdays at noon |
| `0 9 1 * *` | First day of every month at 9:00 AM |
| `*/30 * * * *` | Every 30 minutes |

---

## messages.json Format

```json
[
  {
    "id": "my-announcement",
    "enabled": true,
    "cron": "0 21 * * 2,4",
    "webhookRef": "WEBHOOK_GENERAL",
    "message": {
      "content": "@everyone Optional plain text",
      "username": "Scheduler Bot",
      "embeds": [
        {
          "title": "Title here",
          "description": "Supports **markdown**, [links](https://example.com), <@&roleId>",
          "color": 15828239,
          "image": { "url": "https://..." },
          "footer": { "text": "Footer text" },
          "timestamp": "auto",
          "fields": [
            { "name": "Field", "value": "Value", "inline": true }
          ]
        }
      ],
      "components": [
        {
          "type": 1,
          "components": [
            {
              "type": 2,
              "style": 5,
              "label": "Button label",
              "url": "https://...",
              "emoji": { "id": "123", "name": "emoji_name", "animated": false }
            }
          ]
        }
      ]
    }
  }
]
```

| Field | Required | Description |
|---|---|---|
| `id` | yes | Unique identifier, used in CLI |
| `enabled` | yes | `true` to activate on schedule |
| `cron` | yes | 5-field cron expression |
| `webhookRef` | yes | Name of env variable holding the webhook URL |
| `message.content` | no | Plain text (supports Discord mentions) |
| `message.embeds` | no | Array of Discord embed objects |
| `message.components` | no | Buttons/action rows (style 5 = link button, no `custom_id`) |
| `embed.timestamp` | no | ISO 8601 string, or `"auto"` to insert send time |
| `embed.color` | no | Decimal integer (e.g. `15828239` = `#F1592F`) |

> **Note:** Link buttons (`style: 5`) must not have `custom_id`. The scheduler strips it automatically if present.

---

## Project Structure

```
src/
  index.js            — entry point: validates config, starts scheduler
  scheduler.js        — loads messages.json, registers cron jobs
  sender.js           — Discord HTTP POST via built-in https
  logger.js           — timestamped console logger

cli/
  tui.js              — TUI entry point (npm run tui)
  manage.js           — legacy argument-based CLI (kept as fallback)
  lib/
    env.js            — .env read/write for webhook management
    messages.js       — readMessages / writeMessages
    editor.js         — $EDITOR integration + paste mode
    menus/
      main.js         — top-level menu
      messages.js     — job list, add, edit, test send
      embeds.js       — embed + fields editor
      webhooks.js     — webhook add/delete
      deploy.js       — PM2 status, start, reload, autostart

.githooks/
  pre-commit          — blocks .env and webhook URLs from being committed

ecosystem.config.js   — PM2 process configuration
messages.json         — scheduled message definitions
.env.example          — environment variable template (safe to commit)
```
