# TONScope bot — @TONScopeBot

The Telegram face of TONScope. One half is the **Mini App**: the existing website (`site/`) detects when it is opened inside Telegram and adapts (theme, greeting, native BackButton). The other half is this **bot**: a single-file Cloudflare Worker that answers commands and inline queries in chat.

**Setup is a separate, tap-by-tap guide: [`BOT_SETUP.md`](../BOT_SETUP.md) at the repo root.** This file explains how the code works.

## The Worker (`worker.js`)

- No build step, no dependencies — paste the whole file into the Cloudflare dashboard editor and deploy.
- Routing:
  - `POST /webhook/<WEBHOOK_SECRET>` — Telegram updates arrive here. The path itself is the credential: any other path gets a 404 and the update is ignored.
  - `GET /setup?key=<SETUP_KEY>` — one-time registration: points the webhook at this Worker and registers the command list with `setMyCommands`. Re-running it is harmless.
  - `GET /` — a plain "is it alive" line.
- Handlers never throw at Telegram: a failed upstream call becomes an honest reply ("TonAPI didn't answer just now, so I won't guess a price") instead of a wrong number or silence.

## Commands

| Command | What it does |
|---|---|
| `/start` | Welcome message + an **Open TONScope** button that launches the Mini App |
| `/price` | Live TON price with 24h / 7d / 30d changes, from the same keyless TonAPI feed as the website dashboard |
| `/username <name>` | Telegram format check + the website's transparent 0–100 heuristic score with its point breakdown, plus **Check on Fragment** / t.me buttons. Availability and prices are *not* checked — they only exist on Fragment |
| `/convert <address>` | Any TON address (friendly or raw) converted to raw + bounceable + non-bounceable forms, CRC-verified so typos are caught |
| `/nano <amount>` | TON ⇄ nanoTON. Bare number = TON; add the word `nano` for the other direction |
| `/help` (or any other text) | The command list |

**Inline mode:** in any chat, type `@TONScopeBot <username>` to get a score card you can drop into the conversation; an empty query (or the word `price`) offers the live TON price instead. Inline results are cached by Telegram (60s for price, 300s for scores).

## Secrets

All configuration is Worker environment secrets — **there is no token in this code, and there never may be**:

| Secret | What it is |
|---|---|
| `BOT_TOKEN` | The token BotFather issued for @TONScopeBot. Lives only in Cloudflare's secret store |
| `SETUP_KEY` | A long random string you invent; guards the `/setup` route |
| `WEBHOOK_SECRET` | A long random string you invent; forms the webhook path `/webhook/<WEBHOOK_SECRET>` |

## Code notes

- The address codec, nanoTON math, username rules/scoring and number formatting are **ported copies from `site/helpers.js`** (marked as such at the top of `worker.js`). The site is the source of truth — if a helper changes there, port the change here too.
- Prices come from TonAPI `/v2/rates`, keyless, exactly like the site. TonAPI writes negative diffs with a Unicode minus (−); `parseTonDiff` normalises it, same as on the site.

## Tests

```
node bot/test-bot.js
```

36 checks, no network and no real token: the Worker is loaded into a `vm` with a mocked `fetch` (fixed TonAPI payload; every Bot API call recorded). They cover `/start`'s web_app button, `/price` formatting and its graceful failure, `/username` scoring + Fragment button + invalid names, `/convert` on the zero address both ways + garbage rejection, `/nano` both directions, inline articles for a username / empty query / "price", webhook-secret rejection, and the `/setup` flow (wrong key → 403; right key → webhook + commands registered).
