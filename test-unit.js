/* TONScope — Node unit tests for the pure helpers. */
const H = require("./site/helpers.js");
let pass = 0, fail = 0;
function ok(name, cond) {
  if (cond) { pass++; } else { fail++; console.log("FAIL:", name); }
}
function eq(name, a, b) { ok(name + " (got " + JSON.stringify(a) + ")", a === b); }

/* --- crc16 known vector: CRC-16/XMODEM of "123456789" is 0x31C3 --- */
eq("crc16 check value", H.crc16(new TextEncoder().encode("123456789")), 0x31c3);

/* --- address: the zero-address vector from the live STON.fi payload --- */
const ZERO_RAW = "0:0000000000000000000000000000000000000000000000000000000000000000";
const ZERO_FRIENDLY = "EQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAM9c";
const zero = H.parseTonAddress(ZERO_RAW);
ok("zero raw parses", !!zero && zero.workchain === 0);
eq("raw → bounceable friendly", H.toFriendly(zero, { bounceable: true }), ZERO_FRIENDLY);
const zeroBack = H.parseTonAddress(ZERO_FRIENDLY);
ok("friendly parses", !!zeroBack && zeroBack.bounceable === true && zeroBack.testnet === false);
eq("friendly → raw round-trip", H.toRaw(zeroBack), ZERO_RAW);
const forms = H.addressForms(ZERO_RAW);
eq("forms.bounceable", forms.bounceable, ZERO_FRIENDLY);
ok("forms.nonBounceable starts UQ", forms.nonBounceable.startsWith("UQ"));
eq("non-bounceable round-trips", H.toRaw(H.parseTonAddress(forms.nonBounceable)), ZERO_RAW);

/* testnet + masterchain forms survive a round-trip */
const tn = H.toFriendly(zero, { bounceable: false, testnet: true });
const tnBack = H.parseTonAddress(tn);
ok("testnet form parses as testnet non-bounceable", !!tnBack && tnBack.testnet === true && tnBack.bounceable === false);
const mc = H.parseTonAddress("-1:" + "ab".repeat(32));
eq("masterchain raw round-trip", H.toRaw(H.parseTonAddress(H.toFriendly(mc, { bounceable: true }))), "-1:" + "ab".repeat(32));

/* a real mainnet address from the STON.fi payload (USD₮) */
const USDT = "EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs";
const usdt = H.parseTonAddress(USDT);
ok("USD₮ friendly parses", !!usdt);
eq("USD₮ round-trip", H.toFriendly(usdt, { bounceable: usdt.bounceable }), USDT);

/* --- CRC tamper + garbage rejection --- */
const tampered = ZERO_FRIENDLY.slice(0, 20) + (ZERO_FRIENDLY[20] === "A" ? "B" : "A") + ZERO_FRIENDLY.slice(21);
eq("CRC-tampered address rejected", H.parseTonAddress(tampered), null);
eq("short junk rejected", H.parseTonAddress("EQAAA"), null);
eq("empty rejected", H.parseTonAddress(""), null);
eq("null rejected", H.parseTonAddress(null), null);
eq("bad raw rejected", H.parseTonAddress("0:xyz"), null);
eq("addressForms invalid → null", H.addressForms("not an address"), null);

/* --- nanoTON --- */
eq("1 TON → nano", H.tonToNano("1"), "1000000000");
eq("0.5 TON → nano", H.tonToNano("0.5"), "500000000");
eq("smallest unit", H.tonToNano("0.000000001"), "1");
eq("nano → TON", H.nanoToTon("1000000000"), "1");
eq("nano → TON frac", H.nanoToTon("1234567890"), "1.23456789");
eq("nano 1 → TON", H.nanoToTon("1"), "0.000000001");
eq("nano round-trip", H.nanoToTon(H.tonToNano("42.042")), "42.042");
eq("too many decimals rejected", H.tonToNano("0.0000000001"), null);
eq("junk nano rejected", H.tonToNano("abc"), null);
eq("junk ton rejected", H.nanoToTon("1.5"), null);

/* --- MarkdownV2 escaper: every special char gets a backslash --- */
const specials = "_*[]()~`>#+-=|{}.!\\";
const escaped = H.escapeMarkdownV2(specials);
eq("escaper output length doubles", escaped.length, specials.length * 2);
ok("escaper prefixes every char", escaped.split("").every((c, i) => i % 2 === 0 ? c === "\\" : true));
eq("plain text untouched", H.escapeMarkdownV2("hello world 123"), "hello world 123");
eq("mixed text", H.escapeMarkdownV2("Price: 5.0 TON!"), "Price: 5\\.0 TON\\!");

/* --- username rules --- */
ok("valid simple name", H.validUsername("orbitpay"));
ok("too short invalid", !H.validUsername("orb"));
ok("starts with digit invalid", !H.validUsername("1orbit"));
ok("space invalid", !H.validUsername("orbit pay"));
ok("dash invalid", !H.validUsername("orbit-pay"));
ok("33 chars invalid", !H.validUsername("a".repeat(33)));
ok("underscore inside ok", H.validUsername("orbit_pay"));
eq("checks list has 3 rules", H.usernameChecks("orbitpay").length, 3);
ok("checks all pass for good name", H.usernameChecks("orbitpay").every(c => c.ok));

/* --- scoring sanity --- */
const sShort = H.scoreUsername("orbit");
const sLong = H.scoreUsername("orbitpaymentsolutions");
const sDigits = H.scoreUsername("orbit12345");
ok("short clean name scores high", sShort.score >= 80, );
ok("verdict premium for short clean", sShort.verdict === "Premium feel");
ok("long name scores lower than short", sLong.score < sShort.score);
ok("digits score lower than clean", sDigits.score < sShort.score);
ok("score is clamped 0..100", [sShort, sLong, sDigits].every(s => s.score >= 0 && s.score <= 100));
[sShort, sLong, sDigits, H.scoreUsername("x"), H.scoreUsername("aaa111___")].forEach(s => {
  const sum = s.points.reduce((a, p) => a + p.delta, 0);
  ok("points sum to score for " + JSON.stringify(s.name), Math.max(0, Math.min(100, sum)) === s.score);
});

/* --- generator: valid-format names only --- */
["orbit", "crypto", "a", "TON", "my cool shop!", "zz"].forEach(kw => {
  ["short", "brandable", "premium", "playful"].forEach(style => {
    const ideas = H.generateUsernames(kw, style);
    ok("generator output valid for " + kw + "/" + style, ideas.every(i => H.validUsername(i.name)));
    ok("generator ≤12 ideas for " + kw + "/" + style, ideas.length <= 12);
  });
});
ok("empty keyword → no ideas", H.generateUsernames("", "short").length === 0);
ok("normal keyword gives ideas", H.generateUsernames("orbit", "brandable").length >= 6);
ok("ideas sorted by score desc", (() => { const g = H.generateUsernames("orbit", "brandable"); return g.every((v, i) => i === 0 || g[i - 1].score >= v.score); })());

/* --- diff / money formatting --- */
eq("parse +diff", H.parseTonDiff("+1.45%"), 1.45);
eq("parse unicode-minus diff", H.parseTonDiff("−21.45%"), -21.45);
eq("parse junk diff", H.parseTonDiff("n/a"), null);
eq("formatDiff", H.formatDiff(-21.45), "-21.45%");
eq("formatUsd small price", H.formatUsd(0.0002426), "$0.00024260");
eq("formatUsd sub-dollar keeps 4dp", H.formatUsd(0.7823), "$0.7823");
eq("formatUsd above a dollar", H.formatUsd(12.5), "$12.50");
eq("formatCompactUsd billions", H.formatCompactUsd(2278794828), "$2.28B");

/* --- chart points --- */
const cp = H.chartPoints([[0, 1], [1, 2], [2, 1.5]], 100, 50, 5);
ok("chart points produced", !!cp && cp.points.length === 3);
ok("chart max maps near top", cp.points[1].y < cp.points[0].y);
eq("chart degenerate input", H.chartPoints([[0, 1]], 100, 50, 5), null);

/* --- STON.fi shaping --- */
const fakeSton = { asset_list: [
  { symbol: "AAA", display_name: "A", dex_usd_price: "2.5", popularity_index: 5, contract_address: "EQa", image_url: "" },
  { symbol: "BBB", display_name: "B", dex_usd_price: "1.5", popularity_index: 9, contract_address: "EQb", image_url: "" },
  { symbol: "BAD", display_name: "Bad", dex_usd_price: "9", popularity_index: 99, blacklisted: true },
  { symbol: "NOP", display_name: "No price", popularity_index: 50 }
]};
const top = H.topStonAssets(fakeSton, 10);
eq("ston: blacklisted + priceless dropped", top.length, 2);
eq("ston: sorted by popularity", top[0].symbol, "BBB");

/* --- DexScreener best pair --- */
const pairs = [
  { baseToken: { address: "EQx", symbol: "NOT", name: "Notcoin" }, priceUsd: "0.001", liquidity: { usd: 10 }, priceChange: { h24: 1 }, volume: { h24: 5 }, info: {}, url: "u1" },
  { baseToken: { address: "EQx", symbol: "NOT", name: "Notcoin" }, priceUsd: "0.002", liquidity: { usd: 99 }, priceChange: { h24: 2 }, volume: { h24: 6 }, info: {}, url: "u2" },
  { baseToken: { address: "EQy", symbol: "OTHER", name: "Other" }, priceUsd: "3", liquidity: { usd: 999 } }
];
const best = H.bestDexPair(pairs, "EQx");
eq("dex: deepest pair wins", best.priceUsd, 0.002);
eq("dex: unknown token → null", H.bestDexPair(pairs, "EQzzz"), null);

/* --- TTL cache --- */
const store = { m: {}, getItem(k) { return this.m[k] || null; }, setItem(k, v) { this.m[k] = v; } };
H.cacheSet(store, "k", { a: 1 }, 1000);
eq("cache hit within TTL", JSON.stringify(H.cacheGet(store, "k", 5000, 2000)), JSON.stringify({ a: 1 }));
eq("cache miss after TTL", H.cacheGet(store, "k", 5000, 99999), null);

/* --- icon registry: custom SVG system, zero emoji UI --- */
const I = require("./site/icons.js");
const fs = require("fs");
const iconNames = Object.keys(I.ICONS);
ok("icons: registry has 30+ icons (got " + iconNames.length + ")", iconNames.length >= 30);
ok("icons: telescope brand + telegram brand present", !!I.ICONS.telescope && !!I.ICONS.telegram);
const EMOJI = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF\u2713\u2717]/u;
ok("icons: no emoji in registry markup", !iconNames.some(n => EMOJI.test(I.ICONS[n])));
ok("icons: icon() renders svg system output", /^<svg class="ic" width="18"/.test(I.icon("chart", 18)));
eq("icons: unknown name renders empty", I.icon("nope-not-real", 18), "");
const html = fs.readFileSync(__dirname + "/site/index.html", "utf8");
const appJs = fs.readFileSync(__dirname + "/site/app.js", "utf8");
ok("icons: no emoji in index.html", !EMOJI.test(html));
ok("icons: no emoji in app.js", !EMOJI.test(appJs));
const used = new Set();
for (const m of html.matchAll(/data-icon="([A-Za-z]+)"/g)) used.add(m[1]);
for (const m of appJs.matchAll(/I\.icon\("([A-Za-z]+)"/g)) used.add(m[1]);
const missing = [...used].filter(n => !I.ICONS[n]);
ok("icons: every used icon is registered" + (missing.length ? " (missing " + missing + ")" : ""), missing.length === 0);
ok("icons: html hydrates 40+ icon slots (got " + (html.match(/data-icon=/g) || []).length + ")",
  (html.match(/data-icon=/g) || []).length >= 40);

console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
