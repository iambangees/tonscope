/* TONScope bot — Node tests for bot/worker.js.
   The worker is loaded into a vm with a mocked global fetch: TonAPI returns
   a fixed rates payload, and every Telegram Bot API call is recorded so the
   tests can assert on exactly what the bot would have sent. No network, no
   real token — env secrets here are dummies. */
const fs = require("fs");
const vm = require("vm");
const path = require("path");

let src = fs.readFileSync(path.join(__dirname, "worker.js"), "utf8");
if (!src.includes("export default worker;")) { console.error("worker.js export line not found"); process.exit(2); }
src = src.replace("export default worker;", "module.exports = worker;");

const ZERO_RAW = "0:0000000000000000000000000000000000000000000000000000000000000000";
const ZERO_FRIENDLY = "EQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAM9c";
const MOCK_RATES = { rates: { TON: { prices: { USD: 0.7841 }, diff_24h: { USD: "+1.68%" }, diff_7d: { USD: "−21.14%" }, diff_30d: { USD: "−32.12%" } } } };

let tonapiFails = false;
const calls = [];
function mockFetch(url, opts) {
  url = String(url);
  if (url.startsWith("https://tonapi.io/")) {
    if (tonapiFails) return Promise.resolve(new Response("upstream error", { status: 503 }));
    return Promise.resolve(new Response(JSON.stringify(MOCK_RATES), { headers: { "Content-Type": "application/json" } }));
  }
  if (url.startsWith("https://api.telegram.org/")) {
    const method = url.split("/").pop();
    const payload = opts && opts.body ? JSON.parse(opts.body) : {};
    calls.push({ method: method, payload: payload });
    return Promise.resolve(new Response(JSON.stringify({ ok: true, result: true }), { headers: { "Content-Type": "application/json" } }));
  }
  return Promise.reject(new Error("unexpected fetch: " + url));
}

const sandbox = { module: { exports: {} }, console: console, URL: URL, Response: Response, fetch: mockFetch };
sandbox.exports = sandbox.module.exports;
vm.createContext(sandbox);
vm.runInContext(src, sandbox, { filename: "worker.js" });
const worker = sandbox.module.exports;
const T = worker._test;

const env = { BOT_TOKEN: "TESTTOKEN", SETUP_KEY: "setup-secret", WEBHOOK_SECRET: "hook-secret" };

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; } else { fail++; console.log("FAIL: " + name + (extra ? " :: " + extra : "")); }
}
function reset() { calls.length = 0; }
function lastPayload(method) {
  const c = calls.filter(function (x) { return x.method === method; });
  return c.length ? c[c.length - 1].payload : null;
}
function msg(text) {
  return { update_id: 1, message: { message_id: 1, chat: { id: 42 }, from: { id: 7 }, text: text } };
}
function post(url, update) {
  return new Request(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(update) });
}

(async () => {
  /* --- helper sanity through the ported copies --- */
  const forms = T.addressForms(ZERO_RAW);
  ok("zero raw → EQ friendly (ported codec)", forms && forms.bounceable === ZERO_FRIENDLY);
  ok("zero friendly → raw round-trip", T.addressForms(ZERO_FRIENDLY).raw === ZERO_RAW);
  ok("tampered address rejected", T.addressForms(ZERO_FRIENDLY.slice(0, 20) + "B" + ZERO_FRIENDLY.slice(21)) === null);

  /* --- /start --- */
  reset();
  await T.handleUpdate(msg("/start"), env);
  let p = lastPayload("sendMessage");
  ok("/start sends a welcome", !!p && /Welcome to TONScope/.test(p.text));
  const btn = p && p.reply_markup && p.reply_markup.inline_keyboard[0][0];
  ok("/start has the Open TONScope web_app button", !!btn && !!btn.web_app && btn.web_app.url === "https://iambangees.github.io/tonscope/", JSON.stringify(btn));

  /* --- /price (mocked TonAPI) --- */
  reset();
  await T.handleUpdate(msg("/price"), env);
  p = lastPayload("sendMessage");
  ok("/price formats the mocked TonAPI response", !!p && p.text.includes("$0.7841"), p && p.text);
  ok("/price includes normalised diffs", !!p && p.text.includes("+1.68%") && p.text.includes("-21.14%") && p.text.includes("-32.12%"), p && p.text);

  tonapiFails = true;
  reset();
  await T.handleUpdate(msg("/price"), env);
  p = lastPayload("sendMessage");
  ok("/price failure is graceful, no guessed number", !!p && /didn't answer/.test(p.text) && !/\$/.test(p.text), p && p.text);
  tonapiFails = false;

  /* --- /username --- */
  reset();
  await T.handleUpdate(msg("/username orbitpay"), env);
  p = lastPayload("sendMessage");
  const expected = T.scoreUsername("orbitpay");
  ok("/username scores the name", !!p && p.text.includes("@" + "orbitpay") && p.text.includes(expected.score + "/100"), p && p.text);
  ok("/username shows breakdown lines", !!p && p.text.includes("• Compact — 8 characters (+36)") && p.text.includes("• Letters only"), p && p.text);
  const fragBtn = p && p.reply_markup && p.reply_markup.inline_keyboard[0][0];
  ok("/username carries the Fragment button", !!fragBtn && fragBtn.url === "https://fragment.com/username/orbitpay", JSON.stringify(fragBtn));

  reset();
  await T.handleUpdate(msg("/username ab"), env);
  p = lastPayload("sendMessage");
  ok("/username flags a format-invalid name", !!p && /Doesn't fit/.test(p.text), p && p.text);

  reset();
  await T.handleUpdate(msg("/username"), env);
  p = lastPayload("sendMessage");
  ok("/username without a name shows usage", !!p && /^Usage:/.test(p.text), p && p.text);

  /* --- /convert --- */
  reset();
  await T.handleUpdate(msg("/convert " + ZERO_RAW), env);
  p = lastPayload("sendMessage");
  ok("/convert zero raw → all forms", !!p && p.text.includes(ZERO_FRIENDLY) && p.text.includes(forms.nonBounceable) && p.text.includes(ZERO_RAW), p && p.text);
  ok("/convert uses HTML code blocks", !!p && p.parse_mode === "HTML" && p.text.includes("<code>"));

  reset();
  await T.handleUpdate(msg("/convert " + ZERO_FRIENDLY), env);
  p = lastPayload("sendMessage");
  ok("/convert friendly → raw", !!p && p.text.includes(ZERO_RAW), p && p.text);

  reset();
  await T.handleUpdate(msg("/convert not-an-address"), env);
  p = lastPayload("sendMessage");
  ok("/convert garbage → plain parse-failure reply", !!p && /doesn't parse as a TON address/.test(p.text), p && p.text);

  /* --- /nano --- */
  reset();
  await T.handleUpdate(msg("/nano 2.5"), env);
  p = lastPayload("sendMessage");
  ok("/nano 2.5 → 2500000000 nanoTON", !!p && p.text.includes("2500000000"), p && p.text);

  reset();
  await T.handleUpdate(msg("/nano 2500000000 nano"), env);
  p = lastPayload("sendMessage");
  ok("/nano … nano → 2.5 TON", !!p && p.text.includes("2.5 TON"), p && p.text);

  reset();
  await T.handleUpdate(msg("/nano abc"), env);
  p = lastPayload("sendMessage");
  ok("/nano garbage → usage", !!p && /^Usage:/.test(p.text), p && p.text);

  /* --- unknown text → help --- */
  reset();
  await T.handleUpdate(msg("hello there"), env);
  p = lastPayload("sendMessage");
  ok("plain text → help listing", !!p && p.text.includes("/price") && p.text.includes("/username"), p && p.text);

  /* --- inline queries --- */
  reset();
  await T.handleUpdate({ update_id: 2, inline_query: { id: "q1", from: { id: 7 }, query: "orbitpay", offset: "" } }, env);
  p = lastPayload("answerInlineQuery");
  ok("inline username → one article result", !!p && Array.isArray(p.results) && p.results.length === 1 && p.results[0].type === "article", JSON.stringify(p));
  ok("inline username article carries the score", !!p && p.results[0].title.includes("@orbitpay") && p.results[0].title.includes(expected.score + "/100"), p && p.results[0].title);
  ok("inline username cache_time is sensible", !!p && p.cache_time === 300, p && String(p.cache_time));

  reset();
  await T.handleUpdate({ update_id: 3, inline_query: { id: "q2", from: { id: 7 }, query: "", offset: "" } }, env);
  p = lastPayload("answerInlineQuery");
  ok("inline empty query → TON price article", !!p && p.results[0].title.includes("$0.7841") && p.cache_time === 60, JSON.stringify(p && p.results[0].title));

  reset();
  await T.handleUpdate({ update_id: 4, inline_query: { id: "q3", from: { id: 7 }, query: "price", offset: "" } }, env);
  p = lastPayload("answerInlineQuery");
  ok("inline 'price' → TON price article", !!p && /TON price/.test(p.results[0].title), p && p.results[0].title);

  /* --- webhook routing + secret --- */
  reset();
  let res = await worker.fetch(post("https://bot.example/webhook/wrong-secret", msg("/price")), env);
  ok("wrong webhook secret is rejected", res.status === 404, "status " + res.status);
  ok("wrong webhook secret → nothing sent", lastPayload("sendMessage") === null);

  reset();
  res = await worker.fetch(post("https://bot.example/webhook/hook-secret", msg("/price")), env);
  ok("correct webhook secret → 200", res.status === 200, "status " + res.status);
  ok("correct webhook secret → update handled", !!lastPayload("sendMessage"));

  /* --- /setup --- */
  reset();
  res = await worker.fetch(new Request("https://bot.example/setup?key=nope"), env);
  ok("/setup with wrong key → 403", res.status === 403, "status " + res.status);
  ok("/setup with wrong key → no setWebhook", lastPayload("setWebhook") === null);

  reset();
  res = await worker.fetch(new Request("https://bot.example/setup?key=setup-secret"), env);
  const setupBody = await res.text();
  ok("/setup with the right key → 200 + confirmation", res.status === 200 && /setup complete/.test(setupBody), setupBody);
  const wh = lastPayload("setWebhook");
  ok("/setup registers the webhook at the secret path", !!wh && wh.url === "https://bot.example/webhook/hook-secret", wh && wh.url);
  const cmds = lastPayload("setMyCommands");
  ok("/setup registers the command list", !!cmds && cmds.commands.some(function (c) { return c.command === "price"; }));

  /* --- health route --- */
  res = await worker.fetch(new Request("https://bot.example/"), env);
  ok("GET / → running message", res.status === 200 && /running/.test(await res.text()));

  console.log("\n" + pass + "/" + (pass + fail) + " bot checks passed");
  process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error("TEST CRASHED:", e); process.exit(2); });
