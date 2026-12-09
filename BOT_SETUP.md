# TONScope bot + Mini App — setup guide

Everything below is done by you, Abubakar, in Telegram and Cloudflare — about 15 minutes, all free. The bot is **@TONScopeBot** (already created in BotFather). The code is already written: the Mini App layer ships with the website, and the bot is `bot/worker.js` in this repo.

> **The one rule that matters:** your bot token goes **only** into Cloudflare's secret box in Step 3. Never into chat, never into code, never into GitHub, never in a screenshot. If a token was ever shared anywhere — anywhere at all — rotate it (see the last section) and use the fresh one.

---

## Step 1 — Register the Mini App in BotFather

The Mini App is what makes TONScope open *inside* Telegram from the bot.

1. Open **@BotFather** in Telegram and send `/newapp`.
2. It asks which bot the app belongs to — pick **@TONScopeBot**.
3. **Title:** `TONScope`
4. **Short description:** `Explore the Telegram & TON ecosystem — live prices, username tools and guides.`
5. **Photo:** it asks for an image — the site's banner works: open https://iambangees.github.io/tonscope/banner.png in your browser, save it, and send that.
6. **Web App URL:** `https://iambangees.github.io/tonscope/`
7. **Short name:** `tonscope` (if Telegram says it's taken, try `tonscopeapp`).

Done — your app now lives at **t.me/TONScopeBot/tonscope**.

*Optional but nice:* in BotFather send `/setmenubutton`, pick @TONScopeBot, and set the button text to `Open TONScope` with the same Web App URL. The bot's chat then gets a permanent "open the app" button next to the message box.

## Step 2 — Create the Cloudflare Worker

The bot's brain needs one small always-on home. Cloudflare Workers' free plan is plenty.

1. Go to **dash.cloudflare.com** and sign up / log in (free).
2. In the left menu: **Workers & Pages** → **Create** → **Create Worker**.
3. Name it `tonscope-bot` → **Deploy** (this creates a placeholder worker).
4. Click **Edit code**. Select everything in the editor and delete it.
5. Open the bot code: **github.com/iambangees/tonscope/blob/main/bot/worker.js** → click **Raw** → select all → copy. Paste it into the Cloudflare editor.
6. Click **Save and deploy** (top right).

Your worker's address will look like `tonscope-bot.<your-name>.workers.dev` — you'll need it in Step 4.

## Step 3 — Add the three secrets

Still in the Cloudflare dashboard, open your worker → **Settings** → **Variables and Secrets** → **Add** for each of these. Choose type **Secret** for all three:

| Name | Value |
|---|---|
| `BOT_TOKEN` | The token BotFather gave you when you created @TONScopeBot — paste it here and nowhere else |
| `SETUP_KEY` | A long random string you invent (24+ characters — mash the keyboard) |
| `WEBHOOK_SECRET` | A *different* long random string you invent |

Write `SETUP_KEY` and `WEBHOOK_SECRET` down somewhere private — you'll type the setup key once in Step 4. If the dashboard offers **Deploy** after saving the variables, click it.

## Step 4 — Connect Telegram to the Worker (one link, once)

Open this address in your browser, replacing the two parts in brackets:

```
https://tonscope-bot.<your-name>.workers.dev/setup?key=<your SETUP_KEY>
```

It should answer:

```
TONScope bot setup complete.
Webhook → https://…/webhook/… : ok
Commands registered: ok
```

That one visit tells Telegram "send @TONScopeBot's messages to this Worker" and registers the command menu. You never need to open it again (unless you change `WEBHOOK_SECRET`).

## Step 5 — Test it

In Telegram, open **@TONScopeBot**:

1. `/start` → welcome message with an **🚀 Open TONScope** button. Tap it — TONScope opens inside Telegram, themed to match, with a greeting chip at the top.
2. `/price` → the live TON price.
3. `/username orbitpay` → a score with its breakdown and a Fragment button.
4. `/convert EQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAM9c` → the same address in raw and UQ forms.
5. In **any** chat, type `@TONScopeBot orbitpay` and wait a moment — a score card appears that you can send inline.

If something doesn't answer: check the worker is deployed (Step 2), the three secrets are saved (Step 3), and Step 4's page said "ok" twice.

---

## If a token was ever shared — rotate it

A bot token is a password for the bot. If it was ever pasted into a chat, a screenshot, a file — anywhere outside BotFather and Cloudflare — treat it as public and replace it:

1. BotFather → send `/mybots` → pick **@TONScopeBot** → **API Token** → **Revoke current token**. BotFather shows a **new** token.
2. Cloudflare → your worker → **Settings** → **Variables and Secrets** → edit `BOT_TOKEN` → paste the **new** token → save/deploy.
3. That's all — the webhook address doesn't contain the token, so Step 4 does **not** need repeating. Send `/start` to confirm the bot still answers.
