/* TONScope — pure helpers: TON address codec, nanoTON math, MarkdownV2
   escaping, Telegram username rules/scoring/generation, number formatting,
   API-response parsing and tiny TTL cache. No DOM, no network.
   Exported for Node unit tests and used by app.js. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.TonHelpers = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /* ================= base64url (pure JS, browser + Node) ================= */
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

  /* ================= CRC16-XMODEM ================= */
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

  /* ================= TON addresses =================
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

  /* Accepts friendly or raw; returns {workchain, hashHex, bounceable?, testnet?} or null. */
  function parseTonAddress(str) {
    if (str == null) return null;
    var s = String(str).trim();
    if (!s) return null;
    return parseRawAddress(s) || parseFriendlyAddress(s);
  }

  function toFriendly(addr, opts) {
    opts = opts || {};
    var bounceable = opts.bounceable !== false;      // default bounceable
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

  /* All display forms for any valid input, keeping its network (main/test). */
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

  /* ================= nanoTON ================= */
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

  /* ================= Telegram MarkdownV2 ================= */
  var MDV2_SPECIALS = "_*[]()~`>#+-=|{}.!\\";
  function escapeMarkdownV2(text) {
    var out = "", i, ch;
    var s = String(text == null ? "" : text);
    for (i = 0; i < s.length; i++) {
      ch = s[i];
      if (MDV2_SPECIALS.indexOf(ch) !== -1) out += "\\";
      out += ch;
    }
    return out;
  }

  /* ================= Telegram usernames ================= */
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

  /* Transparent heuristic score, 0–100. Points always sum to the score. */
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

  function sanitizeKeyword(kw) {
    return String(kw == null ? "" : kw).toLowerCase().replace(/[^a-z0-9]/g, "");
  }
  function dropVowels(w) {
    if (w.length <= 3) return w;
    return w[0] + w.slice(1).replace(/[aeiou]/g, "");
  }

  var STYLE_PATTERNS = {
    short: [
      function (k) { return k; },
      function (k) { return k + "hq"; },
      function (k) { return k + "x"; },
      function (k) { return k + "io"; },
      function (k) { return k + "go"; },
      function (k) { return k + "now"; },
      function (k) { return dropVowels(k); },
      function (k) { return k.slice(0, 6) + "hq"; },
      function (k) { return "get" + k; },
      function (k) { return k + "up"; },
      function (k) { return dropVowels(k) + "hq"; },
      function (k) { return k.slice(0, 5) + "z"; }
    ],
    brandable: [
      function (k) { return k + "ly"; },
      function (k) { return k + "ify"; },
      function (k) { return k + "hub"; },
      function (k) { return k + "labs"; },
      function (k) { return k + "ora"; },
      function (k) { return k + "wave"; },
      function (k) { return k + "mint"; },
      function (k) { return "get" + k; },
      function (k) { return "try" + k; },
      function (k) { return k + "app"; },
      function (k) { return k + "base"; },
      function (k) { return k + "verse"; }
    ],
    premium: [
      function (k) { return k; },
      function (k) { return dropVowels(k); },
      function (k) { return k.replace(/(.)\1+/g, "$1"); },
      function (k) { return k + "o"; },
      function (k) { return "the" + k; },
      function (k) { return k.replace(/[aeiou]([^aeiou])$/, "$1"); },
      function (k) { return k + "n"; },
      function (k) { return k.slice(0, 4) + k.slice(-2); },
      function (k) { return k + "a"; },
      function (k) { return dropVowels(k) + "o"; },
      function (k) { return k.replace(/s$/, ""); },
      function (k) { return k + "hq"; }
    ],
    playful: [
      function (k) { return k + "zz"; },
      function (k) { return k + "pop"; },
      function (k) { return k + "fun"; },
      function (k) { return k + "time"; },
      function (k) { return "its" + k; },
      function (k) { return k + k.slice(0, 2); },
      function (k) { return k + "moji"; },
      function (k) { return k + "party"; },
      function (k) { return k + "y"; },
      function (k) { return "hey" + k; },
      function (k) { return k + "club"; },
      function (k) { return k + "daily"; }
    ]
  };

  function generateUsernames(keyword, style) {
    var k = sanitizeKeyword(keyword);
    if (k.length < 2) return [];
    var patterns = STYLE_PATTERNS[style] || STYLE_PATTERNS.brandable;
    var seen = {}, out = [];
    patterns.forEach(function (fn) {
      var name = fn(k);
      if (!name || seen[name]) return;
      seen[name] = true;
      if (!validUsername(name)) return;
      out.push({ name: name, score: scoreUsername(name).score });
    });
    out.sort(function (a, b) { return b.score - a.score; });
    return out.slice(0, 12);
  }

  /* ================= number / API formatting ================= */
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
  function formatCompactUsd(n) {
    if (n == null || !isFinite(n)) return "—";
    if (n >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
    if (n >= 1e6) return "$" + (n / 1e6).toFixed(2) + "M";
    if (n >= 1e3) return "$" + (n / 1e3).toFixed(2) + "K";
    return formatUsd(n);
  }

  /* CoinGecko market_chart prices [[ts, price], ...] → canvas points. */
  function chartPoints(prices, w, h, pad) {
    if (!prices || prices.length < 2) return null;
    var min = Infinity, max = -Infinity, i;
    for (i = 0; i < prices.length; i++) { if (prices[i][1] < min) min = prices[i][1]; if (prices[i][1] > max) max = prices[i][1]; }
    if (max === min) max = min + 1;
    var iw = w - pad * 2, ih = h - pad * 2;
    return {
      min: min, max: max,
      points: prices.map(function (p, idx) {
        return { x: pad + (idx / (prices.length - 1)) * iw, y: pad + (1 - (p[1] - min) / (max - min)) * ih };
      })
    };
  }

  /* STON.fi asset_list → clean top tokens (only ones with a real USD price). */
  function topStonAssets(json, limit) {
    var list = (json && json.asset_list) || [];
    var clean = [];
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      if (a.blacklisted || a.deprecated) continue;
      var price = parseFloat(a.dex_usd_price || a.third_party_usd_price || 0);
      if (!isFinite(price) || price <= 0 || !a.symbol) continue;
      clean.push({
        symbol: a.symbol,
        name: a.display_name || a.symbol,
        price: price,
        image: a.image_url || "",
        address: a.contract_address || "",
        popularity: a.popularity_index || 0
      });
    }
    clean.sort(function (x, y) { return y.popularity - x.popularity; });
    return clean.slice(0, limit || 150);
  }

  /* DexScreener pairs → best (deepest-liquidity) pair per base token address. */
  function bestDexPair(pairs, tokenAddress) {
    if (!pairs || !tokenAddress) return null;
    var best = null;
    for (var i = 0; i < pairs.length; i++) {
      var p = pairs[i];
      if (!p.baseToken || p.baseToken.address !== tokenAddress) continue;
      var liq = (p.liquidity && p.liquidity.usd) || 0;
      if (!best || liq > ((best.liquidity && best.liquidity.usd) || 0)) best = p;
    }
    if (!best) return null;
    return {
      symbol: best.baseToken.symbol,
      name: best.baseToken.name,
      priceUsd: parseFloat(best.priceUsd),
      change24h: best.priceChange ? best.priceChange.h24 : null,
      volume24h: best.volume ? best.volume.h24 : null,
      liquidityUsd: best.liquidity ? best.liquidity.usd : null,
      image: (best.info && best.info.imageUrl) || "",
      url: best.url || ""
    };
  }

  /* ================= tiny TTL cache (storage injected for testability) ================= */
  function cacheSet(storage, key, value, now) {
    try { storage.setItem(key, JSON.stringify({ t: now, v: value })); } catch (e) {}
  }
  function cacheGet(storage, key, maxAgeMs, now) {
    try {
      var raw = storage.getItem(key);
      if (!raw) return null;
      var obj = JSON.parse(raw);
      if (!obj || typeof obj.t !== "number") return null;
      if (now - obj.t > maxAgeMs) return null;
      return obj.v;
    } catch (e) { return null; }
  }

  return {
    crc16: crc16,
    parseTonAddress: parseTonAddress,
    parseRawAddress: parseRawAddress,
    parseFriendlyAddress: parseFriendlyAddress,
    toFriendly: toFriendly,
    toRaw: toRaw,
    addressForms: addressForms,
    tonToNano: tonToNano,
    nanoToTon: nanoToTon,
    escapeMarkdownV2: escapeMarkdownV2,
    MDV2_SPECIALS: MDV2_SPECIALS,
    usernameChecks: usernameChecks,
    validUsername: validUsername,
    scoreUsername: scoreUsername,
    generateUsernames: generateUsernames,
    sanitizeKeyword: sanitizeKeyword,
    parseTonDiff: parseTonDiff,
    formatDiff: formatDiff,
    formatUsd: formatUsd,
    formatCompactUsd: formatCompactUsd,
    chartPoints: chartPoints,
    topStonAssets: topStonAssets,
    bestDexPair: bestDexPair,
    cacheSet: cacheSet,
    cacheGet: cacheGet
  };
});
