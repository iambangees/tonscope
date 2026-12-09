/* TONScope bot — @TONScopeBot
   A single-file Cloudflare Worker (no build step): paste this whole file
   into the Cloudflare dashboard editor and deploy. See BOT_SETUP.md at the
   repo root for the tap-by-tap setup, and bot/README.md for how it works.

   Secrets come from the Worker's environment — NEVER from this file:
     BOT_TOKEN       the token BotFather issued for @TONScopeBot
     SETUP_KEY       a long random string you invent; guards /setup
     WEBHOOK_SECRET  a long random string you invent; part of the webhook URL
   There is deliberately no token anywhere in this code. */

"use strict";

/* =====================================================================
   Ported helpers — copied from site/helpers.js (the TONScope website).
   The site is the source of truth; keep these copies in sync with it.
   Only the pieces the bot needs are ported: the TON address codec,
   nanoTON math, username rules + scoring, and number formatting.
   ===================================================================== */

/* ---------- base64url (pure JS) ---------- */
var B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function b64encode(bytes) {
  var out = "", i, n = bytes.length;
  for (i = 0; i < n; i += 3) {
    var a = bytes[i], b = i + 1 < n ? bytes[i + 1] : 0, c = i + 2 < n ? bytes[i + 2] : 0;
    out += B64[a >> 2] + B64[((a & 3) << 4) | (b >> 4)];
    if (i + 1 < n) out += B64[((b & 15) << 2) | (c >> 6)];
    if (i + 2 < n) out += B64[c & 63];
  }
  while (out.length % 4) out += "=";
  return out;
}
function b64decode(str) {
  var rev = {}, i;
  for (i = 0; i < 64; i++) rev[B64[i]] = i;
  rev["-"] = 62; rev["_"] = 63;
  var clean = String(str).replace(/=+$/, ""), out = [], acc = 0, bits = 0;
  for (i = 0; i < clean.length; i++) {
    var v = rev[clean[i]];
    if (v === undefined) throw new Error("invalid base64 character");
    acc = (acc << 6) | v; bits += 6;
    if (bits >= 8) { bits -= 8; out.push((acc >> bits) & 0xff); }
  }
  return new Uint8Array(out);
}
function toBase64Url(bytes) {
  return b64encode(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/* ---------- CRC16-XMODEM ---------- */
function crc16(bytes) {
  var crc = 0, i, j;
  for (i = 0; i < bytes.length; i++) {
    crc ^= (bytes[i] << 8) & 0xffff;
    for (j = 0; j < 8; j++) {
      crc = (crc & 0x8000) ? (((crc << 1) ^ 0x1021) & 0xffff) : ((crc << 1) & 0xffff);
    }
  }
  return crc;
}

/* ---------- TON addresses ----------
   friendly: base64url( tag | workchain byte | 32-byte hash | crc16 )
   tag 0x11 = bounceable, 0x51 = non-bounceable, +0x80 = testnet.
   raw: "<workchain>:<64 hex chars>". */
function hexToBytes(hex) {
  var out = new Uint8Array(hex.length / 2);
  for (var i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}
function bytesToHex(bytes) {
  var s = "";
  for (var i = 0; i < bytes.length; i++) s += ("0" + bytes[i].toString(16)).slice(-2);
  return s;
}
function parseRawAddress(str) {
  var m = /^(-?\d+):([0-9a-fA-F]{64})$/.exec(String(str).trim());
  if (!m) return null;
  return { workchain: parseInt(m[1], 10), hashHex: m[2].toLowerCase() };
}
function parseFriendlyAddress(str) {
  var s = String(str).trim();
  if (!/^[A-Za-z0-9_-]{48}$/.test(s)) return null;
  var bytes;
  try { bytes = b64decode(s); } catch (e) { return null; }
  if (bytes.length !== 36) return null;
  var payload = bytes.subarray(0, 34);
  var want = crc16(payload);
  var got = (bytes[34] << 8) | bytes[35];
  if (want !== got) return null;
  var tag = bytes[0];
  var kind = tag & 0x7f;
  if (kind !== 0x11 && kind !== 0x51) return null;
  var wcByte = bytes[1];
  if (wcByte !== 0 && wcByte !== 0xff) return null;
  return {
    workchain: wcByte === 0xff ? -1 : 0,
    hashHex: bytesToHex(bytes.subarray(2, 34)),
    bounceable: kind === 0x11,
    testnet: (tag & 0x80) !== 0
  };
}
function parseTonAddress(str) {
  if (str == null) return null;
  var s = String(str).trim();
  if (!s) return null;
  return parseRawAddress(s) || parseFriendlyAddress(s);
}
function toFriendly(addr, opts) {
  opts = opts || {};
  var bounceable = opts.bounceable !== false;
  var testnet = !!opts.testnet;
  var tag = (bounceable ? 0x11 : 0x51) + (testnet ? 0x80 : 0);
  var hash = hexToBytes(addr.hashHex);
  if (hash.length !== 32) throw new Error("hash must be 32 bytes");
  var bytes = new Uint8Array(36);
  bytes[0] = tag;
  bytes[1] = addr.workchain & 0xff;
  bytes.set(hash, 2);
  var crc = crc16(bytes.subarray(0, 34));
  bytes[34] = (crc >> 8) & 0xff;
  bytes[35] = crc & 0xff;
  return toBase64Url(bytes);
}
function toRaw(addr) {
  return addr.workchain + ":" + addr.hashHex;
}
function addressForms(str) {
  var a = parseTonAddress(str);
  if (!a) return null;
  var testnet = !!a.testnet;
  return {
    raw: toRaw(a),
    bounceable: toFriendly(a, { bounceable: true, testnet: testnet }),
    nonBounceable: toFriendly(a, { bounceable: false, testnet: testnet }),
    workchain: a.workchain,
    testnet: testnet
  };
}

/* ---------- nanoTON ---------- */
function tonToNano(str) {
  var s = String(str).trim();
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  var parts = s.split("."), whole = parts[0], frac = parts[1] || "";
  if (frac.length > 9) return null;
  frac = (frac + "000000000").slice(0, 9);
  return (BigInt(whole) * 1000000000n + BigInt(frac)).toString();
}
function nanoToTon(str) {
  var s = String(str).trim();
  if (!/^\d+$/.test(s)) return null;
  var n = BigInt(s);
  var whole = n / 1000000000n, frac = n % 1000000000n;
  if (frac === 0n) return whole.toString();
  var f = frac.toString().padStart(9, "0").replace(/0+$/, "");
  return whole.toString() + "." + f;
}

/* ---------- Telegram usernames: rules + transparent heuristic score ---------- */
function usernameChecks(name) {
  var n = String(name == null ? "" : name);
  return [
    { rule: "5–32 characters long", ok: n.length >= 5 && n.length <= 32 },
    { rule: "Starts with a letter", ok: /^[A-Za-z]/.test(n) },
    { rule: "Only letters, numbers and underscores", ok: /^[A-Za-z0-9_]+$/.test(n) }
  ];
}
function validUsername(name) {
  return usernameChecks(name).every(function (c) { return c.ok; });
}
function scoreUsername(name) {
  var n = String(name == null ? "" : name);
  var points = [], score = 0;
  function add(label, delta) { points.push({ label: label, delta: delta }); score += delta; }
  var len = n.length;
  if (len >= 5 && len <= 7) add("Short and punchy — " + len + " characters", 45);
  else if (len >= 8 && len <= 10) add("Compact — " + len + " characters", 36);
  else if (len >= 11 && len <= 14) add("Medium length — " + len + " characters", 26);
  else if (len >= 15 && len <= 20) add("On the long side — " + len + " characters", 16);
  else if (len >= 21 && len <= 32) add("Long — " + len + " characters", 8);
  else add("Outside Telegram's 5–32 length", 0);

  var letters = n.replace(/[^A-Za-z]/g, "");
  var digits = (n.match(/\d/g) || []).length;
  var unders = (n.match(/_/g) || []).length;
  if (/^[A-Za-z]+$/.test(n)) add("Letters only — clean and brandable", 25);
  else {
    if (digits) add(digits + (digits === 1 ? " digit" : " digits") + " — numbers make a name harder to say and share", -Math.min(16, digits * 4));
    if (unders) add(unders + (unders === 1 ? " underscore" : " underscores") + " — underscores read as filler", -Math.min(21, unders * 7));
    if (!digits && !unders) add("Nothing to judge on characters", 0);
  }

  if (letters.length >= 3) {
    var vowels = (letters.match(/[aeiou]/gi) || []).length;
    var ratio = vowels / letters.length;
    if (vowels === 0) add("No vowels — reads like an abbreviation", 0);
    else if (ratio >= 0.25 && ratio <= 0.6) add("Easy to pronounce out loud", 20);
    else if (ratio > 0.6) add("Very vowel-heavy — soft but a little sing-song", 10);
    else add("Few vowels — a bit of a tongue-twister", 4);
  } else {
    add("Too few letters to judge pronunciation", 0);
  }

  if (/(.)\1\1/.test(n)) add("A letter repeated 3+ times in a row", -8);
  else add("No clumsy repeated letters", 6);

  if (/[A-Za-z]$/.test(n)) add("Ends cleanly on a letter", 4);
  else add("Ends on a digit or underscore", 0);

  score = Math.max(0, Math.min(100, score));
  var verdict = score >= 80 ? "Premium feel" : score >= 60 ? "Strong" : score >= 40 ? "Decent" : "Weak";
  return { name: n, score: score, verdict: verdict, points: points, valid: validUsername(n) };
}

/* ---------- number formatting ---------- */
function parseTonDiff(str) {
  if (str == null) return null;
  var s = String(str).replace(/−/g, "-").replace(/%/g, "").replace(/\+/g, "").trim();
  var n = parseFloat(s);
  return isFinite(n) ? n : null;
}
function formatDiff(n) {
  if (n == null || !isFinite(n)) return "—";
  return (n > 0 ? "+" : "") + n.toFixed(2) + "%";
}
function formatUsd(n, maxDp) {
  if (n == null || !isFinite(n)) return "—";
  var dp = maxDp != null ? maxDp : (n >= 1 ? 2 : n >= 0.01 ? 4 : 8);
  var s = n.toFixed(dp);
  var parts = s.split(".");
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return "$" + parts.join(".");
}

/* =====================================================================
   Bot core
   ===================================================================== */
var SITE_URL = "https://iambangees.github.io/tonscope/";
var TONAPI_RATES = "https://tonapi.io/v2/rates?tokens=ton&currencies=usd";

var COMMANDS = [
  { command: "start", description: "Open TONScope and see what the bot does" },
  { command: "price", description: "Live TON price with 24h / 7d / 30d changes" },
  { command: "username", description: "Score a Telegram username — /username orbitpay" },
  { command: "convert", description: "Convert a TON address — /convert EQ…" },
  { command: "nano", description: "TON ⇄ nanoTON — /nano 2.5 or /nano 2500000000 nano" },
  { command: "help", description: "List the commands" }
];

var HELP_TEXT =
  "TONScope bot commands:\n" +
  "/price — live TON price (TonAPI)\n" +
  "/username <name> — score a Telegram username\n" +
  "/convert <address> — TON address, every form\n" +
  "/nano <amount> — TON ⇄ nanoTON (add the word nano for the other way)\n" +
  "/start — open the TONScope Mini App\n\n" +
  "Tip: type @TONScopeBot followed by a username in any chat to score it inline.";

function apiCall(env, method, payload) {
  return fetch("https://api.telegram.org/bot" + env.BOT_TOKEN + "/" + method, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload || {})
  }).then(function (r) { return r.json(); }).catch(function (e) {
    return { ok: false, description: String(e) };
  });
}
function sendMessage(env, chatId, text, extra) {
  var payload = { chat_id: chatId, text: text, disable_web_page_preview: true };
  if (extra) for (var k in extra) payload[k] = extra[k];
  return apiCall(env, "sendMessage", payload);
}

/* Live TON price from TonAPI — the same keyless feed the website uses. */
function fetchTonPrice() {
  return fetch(TONAPI_RATES, { headers: { "Accept": "application/json" } })
    .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
    .then(function (j) {
      var t = j && j.rates && j.rates.TON;
      if (!t || !t.prices || t.prices.USD == null) throw new Error("unexpected TonAPI response");
      return {
        price: t.prices.USD,
        d24: parseTonDiff(t.diff_24h && t.diff_24h.USD),
        d7: parseTonDiff(t.diff_7d && t.diff_7d.USD),
        d30: parseTonDiff(t.diff_30d && t.diff_30d.USD)
      };
    });
}
function formatPriceText(p) {
  return "💎 TON is " + formatUsd(p.price) + " right now\n" +
    "24h " + formatDiff(p.d24) + " · 7d " + formatDiff(p.d7) + " · 30d " + formatDiff(p.d30) + "\n" +
    "Live from TonAPI — the same feed the TONScope dashboard uses.";
}

/* Score text shared by /username and inline results. */
function formatScoreText(r, maxLines) {
  var lines = [];
  lines.push("@" + r.name + " — " + r.score + "/100 · " + r.verdict);
  lines.push(r.valid ? "✓ Fits Telegram's username format." : "✗ Doesn't fit Telegram's username format (5–32 chars, starts with a letter, letters/numbers/underscores only).");
  var pts = r.points.slice(0, maxLines || 6);
  for (var i = 0; i < pts.length; i++) {
    lines.push("• " + pts[i].label + " (" + (pts[i].delta > 0 ? "+" : "") + pts[i].delta + ")");
  }
  lines.push("Availability and prices are only on Fragment — the bot doesn't check them live.");
  return lines.join("\n");
}

/* ---------- message handling ---------- */
function parseCommand(text) {
  var m = /^\/([a-zA-Z]+)(?:@[A-Za-z0-9_]+)?(?:\s+([\s\S]*))?$/.exec(text.trim());
  if (!m) return null;
  return { cmd: m[1].toLowerCase(), arg: (m[2] || "").trim() };
}

function handleMessage(msg, env) {
  var chatId = msg.chat && msg.chat.id;
  if (chatId == null) return Promise.resolve();
  var text = typeof msg.text === "string" ? msg.text : null;
  if (text == null) return Promise.resolve(); // stickers/photos: stay quiet
  var parsed = parseCommand(text);

  if (!parsed) return sendMessage(env, chatId, HELP_TEXT);

  if (parsed.cmd === "start") {
    return sendMessage(env, chatId,
      "Welcome to TONScope 🔭\nExplore the Telegram & TON ecosystem: live prices, a username explorer, address tools and plain-English guides.\n\nTap the button to open the full app, or use the commands in /help right here.",
      { reply_markup: { inline_keyboard: [[{ text: "🚀 Open TONScope", web_app: { url: SITE_URL } }]] } });
  }
  if (parsed.cmd === "help") return sendMessage(env, chatId, HELP_TEXT);

  if (parsed.cmd === "price") {
    return fetchTonPrice().then(function (p) {
      return sendMessage(env, chatId, formatPriceText(p));
    }).catch(function () {
      return sendMessage(env, chatId, "TonAPI didn't answer just now, so I won't guess a price. Try /price again in a moment.");
    });
  }

  if (parsed.cmd === "username") {
    var name = parsed.arg.replace(/^@/, "").trim();
    if (!name) return sendMessage(env, chatId, "Usage: /username <name> — e.g. /username orbitpay");
    var r = scoreUsername(name);
    var extra = null;
    if (r.valid) {
      extra = { reply_markup: { inline_keyboard: [[
        { text: "Check on Fragment", url: "https://fragment.com/username/" + encodeURIComponent(name) },
        { text: "Open t.me/" + name, url: "https://t.me/" + encodeURIComponent(name) }
      ]] } };
    }
    return sendMessage(env, chatId, formatScoreText(r), extra);
  }

  if (parsed.cmd === "convert") {
    if (!parsed.arg) return sendMessage(env, chatId, "Usage: /convert <address> — paste a friendly (EQ…/UQ…) or raw (0:…) TON address.");
    var forms = addressForms(parsed.arg);
    if (!forms) {
      return sendMessage(env, chatId, "That doesn't parse as a TON address — the built-in checksum catches typos, so check the address and try again.");
    }
    var body =
      "Raw:\n<code>" + forms.raw + "</code>\n" +
      "Bounceable (EQ…):\n<code>" + forms.bounceable + "</code>\n" +
      "Non-bounceable (UQ…):\n<code>" + forms.nonBounceable + "</code>\n" +
      "Workchain " + forms.workchain + (forms.testnet ? " · testnet" : " · mainnet") +
      ". Same account underneath — only the packaging differs.";
    return sendMessage(env, chatId, body, { parse_mode: "HTML" });
  }

  if (parsed.cmd === "nano") {
    var m = /^(\d+(?:\.\d+)?)\s*(nano)?$/i.exec(parsed.arg);
    if (!m) return sendMessage(env, chatId, "Usage: /nano 2.5 (TON → nanoTON) or /nano 2500000000 nano (nanoTON → TON).");
    if (m[2]) {
      var t = nanoToTon(m[1]);
      if (t == null) return sendMessage(env, chatId, "nanoTON amounts are whole numbers — try /nano 2500000000 nano.");
      return sendMessage(env, chatId, m[1] + " nanoTON = " + t + " TON");
    }
    var n = tonToNano(m[1]);
    if (n == null) return sendMessage(env, chatId, "TON amounts can have at most 9 decimal places — try /nano 2.5.");
    return sendMessage(env, chatId, m[1] + " TON = " + n + " nanoTON");
  }

  return sendMessage(env, chatId, HELP_TEXT);
}

/* ---------- inline mode: @TONScopeBot <username> in any chat ---------- */
function handleInlineQuery(iq, env) {
  var q = (iq.query || "").trim().replace(/^@/, "");
  function answer(results, cacheTime) {
    return apiCall(env, "answerInlineQuery", {
      inline_query_id: iq.id, results: results, cache_time: cacheTime, is_personal: false
    });
  }
  if (!q || q.toLowerCase() === "price") {
    return fetchTonPrice().then(function (p) {
      return answer([{
        type: "article", id: "ton-price",
        title: "💎 TON price — " + formatUsd(p.price),
        description: "24h " + formatDiff(p.d24) + " · 7d " + formatDiff(p.d7) + " · 30d " + formatDiff(p.d30) + " (TonAPI)",
        input_message_content: { message_text: formatPriceText(p) }
      }], 60);
    }).catch(function () {
      return answer([{
        type: "article", id: "ton-price-down",
        title: "TON price unavailable right now",
        description: "TonAPI didn't answer — no number is better than a guessed one.",
        input_message_content: { message_text: "TON price is unavailable right now (TonAPI didn't answer). Check the live dashboard: " + SITE_URL }
      }], 10);
    });
  }
  var r = scoreUsername(q);
  return answer([{
    type: "article", id: "username-" + q.toLowerCase(),
    title: "@" + q + " — " + r.score + "/100 · " + r.verdict,
    description: r.valid ? "Fits Telegram's format. Scored by TONScope's visible heuristics." : "Doesn't fit Telegram's username format.",
    input_message_content: { message_text: formatScoreText(r) },
    reply_markup: r.valid ? { inline_keyboard: [[{ text: "Check on Fragment", url: "https://fragment.com/username/" + encodeURIComponent(q) }]] } : undefined
  }], 300);
}

function handleUpdate(update, env) {
  var jobs = [];
  try {
    if (update && update.message) jobs.push(handleMessage(update.message, env));
    else if (update && update.inline_query) jobs.push(handleInlineQuery(update.inline_query, env));
  } catch (e) {
    console.error("handler error:", e);
  }
  return Promise.all(jobs).catch(function (e) { console.error("update error:", e); });
}

/* ---------- setup + routing ---------- */
function textResponse(body, status) {
  return new Response(body, { status: status || 200, headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

function handleSetup(request, env) {
  var url = new URL(request.url);
  if (!env.SETUP_KEY || url.searchParams.get("key") !== env.SETUP_KEY) {
    return Promise.resolve(textResponse("Forbidden — wrong or missing setup key.", 403));
  }
  if (!env.BOT_TOKEN || !env.WEBHOOK_SECRET) {
    return Promise.resolve(textResponse("BOT_TOKEN or WEBHOOK_SECRET secret is not set on this Worker yet — add them in Cloudflare, then open this URL again.", 500));
  }
  var hookUrl = url.origin + "/webhook/" + env.WEBHOOK_SECRET;
  return apiCall(env, "setWebhook", { url: hookUrl, allowed_updates: ["message", "inline_query"] })
    .then(function (wh) {
      return apiCall(env, "setMyCommands", { commands: COMMANDS }).then(function (cmds) {
        return textResponse(
          "TONScope bot setup complete.\n" +
          "Webhook → " + hookUrl + " : " + (wh.ok ? "ok" : "FAILED (" + (wh.description || "unknown error") + ")") + "\n" +
          "Commands registered: " + (cmds.ok ? "ok" : "FAILED (" + (cmds.description || "unknown error") + ")") + "\n" +
          "Now open @TONScopeBot in Telegram and send /start.", 200);
      });
    });
}

function handleFetch(request, env) {
  var url = new URL(request.url);
  if (url.pathname === "/setup") return handleSetup(request, env);
  if (url.pathname.indexOf("/webhook/") === 0) {
    var secret = url.pathname.slice("/webhook/".length);
    if (!env.WEBHOOK_SECRET || secret !== env.WEBHOOK_SECRET) {
      return Promise.resolve(textResponse("Not found", 404));
    }
    return request.json().then(function (update) {
      return handleUpdate(update, env).then(function () { return textResponse("ok", 200); });
    }).catch(function () { return textResponse("Bad update", 400); });
  }
  if (url.pathname === "/") {
    return Promise.resolve(textResponse("TONScope bot (@TONScopeBot) is running. Open Telegram and send it /start.", 200));
  }
  return Promise.resolve(textResponse("Not found", 404));
}

var worker = { fetch: handleFetch };
/* Exposed for the Node tests in bot/test-bot.js — ignored by Cloudflare. */
worker._test = {
  handleUpdate: handleUpdate,
  handleFetch: handleFetch,
  parseCommand: parseCommand,
  formatPriceText: formatPriceText,
  formatScoreText: formatScoreText,
  addressForms: addressForms,
  tonToNano: tonToNano,
  nanoToTon: nanoToTon,
  scoreUsername: scoreUsername,
  validUsername: validUsername
};
export default worker;
