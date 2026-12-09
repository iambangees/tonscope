# TONScope

**Explore the Telegram & TON ecosystem.**

A static, keyless web hub for the Telegram/TON world — no server, no sign-up. Live numbers come from public APIs and are labelled with their source and fetch time; everything else runs entirely on the device.

## What's inside

1. **Dashboard** — TON price with 24h / 7d / 30d changes (TonAPI), market cap and a hand-drawn 7-day price chart on canvas (CoinGecko). Responses are cached for 5 minutes; if the APIs don't answer, the page says so and offers retry rather than showing stale numbers as live.
2. **Ecosystem Tracker** — the top TON-ecosystem tokens by popularity with live USD prices from STON.fi (its asset list carries prices only, so no 24h change is shown rather than guessed), a search filter over the top 150, plus a DexScreener watchlist (USD₮ on TON and Notcoin, deepest-liquidity pair each) that does carry 24h change, volume and liquidity. A collectibles directory (Fragment, Getgems, TON Diamonds) is explicitly a directory — prices live on the platforms, TONScope doesn't mirror them.
3. **Username Explorer** — a generator (keyword × Short / Brandable / Premium-style / Playful patterns → up to 12 format-valid ideas, each scored) and an analyser that scores any name 0–100 from transparent heuristics (length band, digit/underscore penalties, vowel-ratio pronounceability, repeats) with the full point breakdown shown. Every name links to Fragment and t.me, with a plain note that availability and prices are only on Fragment — there is no public API for them, so TONScope does not pretend to check live.
4. **Telegram Tools** — all pure client-side:
   - **TON address converter** — friendly ⇄ raw with the real codec: base64url(tag + workchain + 32-byte hash + CRC16-XMODEM), bounceable (0x11) / non-bounceable (0x51), testnet flag (+0x80), CRC verified on parse so typos are caught.
   - **nanoTON converter** — TON ⇄ nanoTON with BigInt precision, plus a USD estimate from the dashboard's TonAPI rate.
   - **Telegram link builder** — t.me links (with optional post ID), tg://resolve deep links, and t.me/share/url share links with prefilled text.
   - **MarkdownV2 escaper** — escapes all 19 reserved characters for bot messages.
   - **Username format checker** — Telegram's rules (5–32 chars, starts with a letter, letters/numbers/underscores) checked one by one.
5. **Learning Hub** — five short original guides: *What is TON?*, *Fragment usernames, explained*, *Telegram Gifts & collectibles*, *Mini Apps 101*, and *Wallet safety: seeds, scams and staying safe*. No invented statistics or prices.
6. **Telegram Mini App** — opened inside Telegram (via @TONScopeBot), the same site detects Telegram's WebApp context and adapts: it applies Telegram's own theme colours as CSS variables, sets the header/background colour, shows a first-name greeting chip, drives Telegram's native BackButton from the tab history, and hides the "More from Bangees" footer. The identity Telegram passes is used for the greeting **only** — it is display-only and unverified (there is no backend to verify the signature against), and nothing acts on it. In a normal browser, none of this runs and behaviour is unchanged.
7. **Telegram bot (@TONScopeBot)** — a single-file Cloudflare Worker in `bot/` (no build step, paste-to-deploy): `/start` with an **Open TONScope** web_app button, `/price` (TonAPI), `/username` (score + Fragment button), `/convert` (address codec), `/nano`, and inline mode (`@TONScopeBot <name>` in any chat scores it; empty query = TON price). Secrets (`BOT_TOKEN`, `SETUP_KEY`, `WEBHOOK_SECRET`) live only in Cloudflare's env — no token exists in this repo. Setup is tap-by-tap in [`BOT_SETUP.md`](BOT_SETUP.md); internals in [`bot/README.md`](bot/README.md).

## Tech

- Static site in `site/` (no build step): `index.html`, `app.js`, `helpers.js` (pure address codec / nano math / escaper / username rules+scoring+generation / API-response shaping / TTL cache, also exported for Node tests), `sw.js` (network-first, cache `tonscope-v2`), `manifest.webmanifest`, PIL-generated icons/banner.
- Data sources, all keyless and CORS-open (verified 2026-12-09): TonAPI `/v2/rates`, CoinGecko `/simple/price` + `/market_chart`, STON.fi `/v1/assets` (41,750 assets; ~375 carry a real price — the tracker filters to those, drops blacklisted/deprecated, sorts by `popularity_index`), DexScreener `/latest/dex/tokens/<addrs>`.
- Note: TonAPI returns its diff strings with a Unicode minus (−); `parseTonDiff` normalises it. STON.fi's payload lists the native coin under the symbol GRAM; the UI shows API-provided symbols as-is.

## Tests

- `node test-unit.js` — 119 assertions over the pure helpers: CRC16 check value (0x31C3), the zero-address vector from the live STON.fi payload (raw `0:000…0` ⇄ `EQAAA…AM9c`), round-trips (bounceable, non-bounceable, testnet, masterchain, the real USD₮ address), CRC-tamper rejection, nanoTON conversions, the MarkdownV2 escaper over all specials, username rules/scoring (points always sum to the score), generator output validity across keywords/styles, STON.fi/DexScreener response shaping, TTL cache.
- `node test-browser.js` — headless Chromium (puppeteer + local CONNECT proxy from `~/workspace/demo-video`, page served on :8909): zero console errors, all 5 tabs switch, the dashboard shows a **real fetched TON price** ($0.7803 at test time) with the 7-day chart range label, the tracker renders 40 STON.fi rows + 2 DexScreener watchlist rows, the converter converts the zero address both ways through the real UI and rejects garbage with a plain error, nano conversion, escaper output, generator/analyser, and a Learn guide opening. 20/20 passed.
- `node test-telegram.js` — the Mini App layer: pass 1 intercepts the telegram-web-app.js request and answers it with a stub WebApp (fake theme params, a user named Ada) — Mini App mode activates, theme variables/header colour are applied, the greeting chip shows, the footer hides, and the BackButton walks tab history back to the dashboard; pass 2 with no stub confirms an ordinary browser visit is completely unchanged. 17/17 passed.
- `node bot/test-bot.js` — the bot Worker under a mocked `fetch` (fixed TonAPI payload, Bot API calls recorded, dummy secrets): `/start` button, `/price` formatting + graceful failure, `/username`, `/convert` (zero address both ways, garbage rejected), `/nano`, inline articles, webhook-secret rejection, and the `/setup` flow. 36/36 passed.

Run locally: `python3 -m http.server` inside `tonscope/` and open `/site/`.
