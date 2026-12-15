/* TONScope — Telegram & TON ecosystem hub. Static page; live numbers come
   from public, keyless APIs (TonAPI, CoinGecko, STON.fi, DexScreener) and
   are labelled with source + fetch time. Tools run entirely on-device. */
"use strict";
var H = window.TonHelpers;
var I = window.TonIcons;
if (I) I.hydrate(document);
var $ = function (id) { return document.getElementById(id); };
window.__tonscope = { helpers: H };

var ACC = "#2AABEE";
var tonUsdRate = null; // filled by the dashboard load, reused by the nano tool

/* ---------- tabs ---------- */
var TABS = ["dashboard", "tracker", "usernames", "tools", "learn"];
var currentTab = "dashboard";
var tabHistory = [];  // previously visited tabs — drives Telegram's BackButton
var onTabNav = null;  // the Mini App layer hooks this to sync the BackButton
function showTab(name, isBack) {
  if (name === currentTab) return;
  if (!isBack) tabHistory.push(currentTab);
  currentTab = name;
  document.querySelectorAll(".tabbtn").forEach(function (x) { x.classList.toggle("on", x.dataset.tab === name); });
  TABS.forEach(function (t) { $("tab-" + t).style.display = (t === name) ? "" : "none"; });
  if (onTabNav) onTabNav();
}
document.querySelectorAll(".tabbtn").forEach(function (b) {
  b.addEventListener("click", function () { showTab(b.dataset.tab, false); });
});

/* ---------- shared bits ---------- */
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function fetchJson(url) {
  return fetch(url, { headers: { "Accept": "application/json" } }).then(function (r) {
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  });
}
function hhmm(ts) {
  var d = new Date(ts);
  return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2);
}
function copyBtn(text) {
  var b = document.createElement("button");
  b.type = "button"; b.className = "ghost small";
  b.innerHTML = I.icon("copy", 15) + "Copy";
  b.addEventListener("click", function () {
    function done() {
      b.innerHTML = I.icon("check", 15) + "Copied";
      setTimeout(function () { b.innerHTML = I.icon("copy", 15) + "Copy"; }, 1400);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, done);
    else done();
  });
  return b;
}
function outRow(label, value) {
  var wrap = document.createElement("div");
  var lab = document.createElement("label"); lab.className = "lbl"; lab.textContent = label;
  var out = document.createElement("div"); out.className = "out";
  var val = document.createElement("span"); val.className = "val"; val.textContent = value;
  out.appendChild(val); out.appendChild(copyBtn(value));
  wrap.appendChild(lab); wrap.appendChild(out);
  return wrap;
}

/* ================= DASHBOARD ================= */
var DASH_TTL = 5 * 60 * 1000;
function setDiff(id, n) {
  var el = $(id);
  el.innerHTML = (n == null ? "" : I.icon(n >= 0 ? "trendUp" : "trendDown", 17)) + esc(H.formatDiff(n));
  el.className = "v " + (n == null ? "" : n >= 0 ? "up" : "down");
}
function drawChart(prices) {
  var canvas = $("dashChart");
  var dpr = window.devicePixelRatio || 1;
  var w = canvas.clientWidth || 640, h = 180;
  canvas.width = w * dpr; canvas.height = h * dpr;
  var ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);
  var cp = H.chartPoints(prices, w, h, 10);
  if (!cp) return;
  var grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "rgba(42,171,238,0.35)"); grad.addColorStop(1, "rgba(42,171,238,0)");
  ctx.beginPath();
  cp.points.forEach(function (p, i) { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
  ctx.strokeStyle = ACC; ctx.lineWidth = 2; ctx.stroke();
  ctx.lineTo(cp.points[cp.points.length - 1].x, h - 4);
  ctx.lineTo(cp.points[0].x, h - 4);
  ctx.closePath(); ctx.fillStyle = grad; ctx.fill();
  $("dashRange").textContent = "7-day range: " + H.formatUsd(cp.min) + " – " + H.formatUsd(cp.max) + " · CoinGecko";
}
function renderDashboard(d) {
  if (d.price != null) { $("dashPrice").textContent = H.formatUsd(d.price); tonUsdRate = d.price; }
  setDiff("dash24", d.d24); setDiff("dash7", d.d7); setDiff("dash30", d.d30);
  if (d.mcap != null) $("dashMcap").textContent = H.formatCompactUsd(d.mcap);
  if (d.chart) drawChart(d.chart);
  $("dashSource").textContent = "Price & changes: TonAPI · Market cap & 7-day chart: CoinGecko · Updated " + hhmm(d.at);
  $("dashError").textContent = "";
  $("btnDashRetry").style.display = "none";
  document.body.dataset.dashLoaded = "1";
}
function loadDashboard(force) {
  var now = Date.now();
  if (!force) {
    var cached = H.cacheGet(localStorage, "tonscope.dash", DASH_TTL, now);
    if (cached) { renderDashboard(cached); return; }
  }
  $("dashError").textContent = "";
  var got = { price: null, d24: null, d7: null, d30: null, mcap: null, chart: null, at: now };
  var tonapi = fetchJson("https://tonapi.io/v2/rates?tokens=ton&currencies=usd").then(function (j) {
    var r = j && j.rates && j.rates.TON;
    if (!r) throw new Error("unexpected TonAPI response");
    got.price = r.prices.USD;
    got.d24 = H.parseTonDiff(r.diff_24h && r.diff_24h.USD);
    got.d7 = H.parseTonDiff(r.diff_7d && r.diff_7d.USD);
    got.d30 = H.parseTonDiff(r.diff_30d && r.diff_30d.USD);
  });
  var cgPrice = fetchJson("https://api.coingecko.com/api/v3/simple/price?ids=the-open-network&vs_currencies=usd&include_24hr_change=true&include_market_cap=true").then(function (j) {
    var t = j && j["the-open-network"];
    if (!t) throw new Error("unexpected CoinGecko response");
    got.mcap = t.usd_market_cap;
    if (got.price == null) got.price = t.usd;
    if (got.d24 == null && t.usd_24h_change != null) got.d24 = t.usd_24h_change;
  });
  var cgChart = fetchJson("https://api.coingecko.com/api/v3/coins/the-open-network/market_chart?vs_currency=usd&days=7").then(function (j) {
    if (j && j.prices && j.prices.length > 1) got.chart = j.prices;
  });
  Promise.allSettled([tonapi, cgPrice, cgChart]).then(function () {
    if (got.price == null && got.mcap == null && !got.chart) {
      $("dashPrice").textContent = "Couldn't load";
      $("dashError").textContent = "The price APIs didn't answer just now. Nothing here is guessed — tap retry in a moment.";
      $("btnDashRetry").style.display = "";
      return;
    }
    H.cacheSet(localStorage, "tonscope.dash", got, Date.now());
    renderDashboard(got);
  });
}
$("btnDashRetry").addEventListener("click", function () { loadDashboard(true); });
$("btnDashRefresh").addEventListener("click", function () { loadDashboard(true); });
loadDashboard(false);

/* ================= TRACKER ================= */
var STON_TTL = 10 * 60 * 1000;
var stonTokens = [];
function renderTokens(filter) {
  var box = $("tokenRows");
  box.innerHTML = "";
  var f = (filter || "").trim().toLowerCase();
  var shown = 0;
  stonTokens.forEach(function (t) {
    if (shown >= 40) return;
    if (f && t.symbol.toLowerCase().indexOf(f) === -1 && t.name.toLowerCase().indexOf(f) === -1) return;
    var row = document.createElement("div");
    row.className = "tokenrow";
    var img = document.createElement("img");
    img.alt = ""; img.loading = "lazy";
    if (t.image) img.src = t.image;
    img.onerror = function () { img.style.visibility = "hidden"; };
    var mid = document.createElement("div");
    mid.innerHTML = '<div class="sym">' + esc(t.symbol) + '</div><div class="nm">' + esc(t.name) + "</div>";
    var pr = document.createElement("div");
    pr.innerHTML = '<div class="pr">' + H.formatUsd(t.price) + "</div>";
    row.appendChild(img); row.appendChild(mid); row.appendChild(pr);
    box.appendChild(row);
    shown++;
  });
  if (!shown) box.innerHTML = '<div class="empty">' + I.icon("inbox", 30) + "<span>No tokens match that search.</span></div>";
}
function loadTracker() {
  var now = Date.now();
  var cached = H.cacheGet(localStorage, "tonscope.ston", STON_TTL, now);
  if (cached && cached.length) {
    stonTokens = cached;
    renderTokens($("tokenSearch").value);
    $("trackerSource").textContent = "Source: STON.fi · Updated " + hhmm(now);
    return;
  }
  fetchJson("https://api.ston.fi/v1/assets").then(function (j) {
    stonTokens = H.topStonAssets(j, 150);
    if (!stonTokens.length) throw new Error("empty asset list");
    H.cacheSet(localStorage, "tonscope.ston", stonTokens, Date.now());
    renderTokens($("tokenSearch").value);
    $("trackerError").textContent = "";
    $("btnTrackerRetry").style.display = "none";
    $("trackerSource").textContent = "Source: STON.fi · Updated " + hhmm(Date.now());
    document.body.dataset.trackerLoaded = "1";
  }).catch(function () {
    $("tokenRows").innerHTML = "";
    $("trackerError").textContent = "STON.fi didn't answer just now — tap retry in a moment.";
    $("btnTrackerRetry").style.display = "";
  });
}
$("tokenSearch").addEventListener("input", function () { renderTokens(this.value); });
$("btnTrackerRetry").addEventListener("click", loadTracker);
loadTracker();

/* DexScreener watchlist: USD₮ on TON + Notcoin */
var WATCHLIST = [
  "EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs",
  "EQAvlWFDxGF2lXm67y4yzC17wYKD9A0guwPkMs1gOsM__NOT"
];
fetchJson("https://api.dexscreener.com/latest/dex/tokens/" + WATCHLIST.join(",")).then(function (j) {
  var box = $("dexRows");
  box.innerHTML = "";
  var any = false;
  WATCHLIST.forEach(function (addr) {
    var p = H.bestDexPair(j.pairs || [], addr);
    if (!p || !isFinite(p.priceUsd)) return;
    any = true;
    var row = document.createElement("div");
    row.className = "tokenrow";
    var img = document.createElement("img");
    img.alt = ""; img.loading = "lazy";
    if (p.image) img.src = p.image;
    img.onerror = function () { img.style.visibility = "hidden"; };
    var mid = document.createElement("div");
    mid.innerHTML = '<div class="sym">' + esc(p.symbol) + '</div><div class="nm">' + esc(p.name) + "</div>";
    var pr = document.createElement("div");
    var chg = p.change24h == null ? "—" : H.formatDiff(p.change24h);
    var cls = p.change24h == null ? "" : p.change24h >= 0 ? "up" : "down";
    pr.innerHTML = '<div class="pr">' + H.formatUsd(p.priceUsd) +
      '</div><div class="sub">24h <span class="' + cls + '">' + chg + "</span> · Vol " +
      H.formatCompactUsd(p.volume24h) + " · Liq " + H.formatCompactUsd(p.liquidityUsd) + "</div>";
    row.appendChild(img); row.appendChild(mid); row.appendChild(pr);
    box.appendChild(row);
  });
  if (!any) box.innerHTML = '<div class="empty">' + I.icon("inbox", 30) + "<span>DexScreener returned nothing usable for the watchlist just now.</span></div>";
}).catch(function () {
  $("dexRows").innerHTML = '<p class="status">DexScreener didn\'t answer just now — the watchlist will be back on the next load.</p>';
});

/* ================= USERNAME EXPLORER ================= */
function ideaRow(item) {
  var row = document.createElement("div");
  row.className = "idea";
  var nm = document.createElement("span"); nm.className = "nm"; nm.textContent = "@" + item.name;
  var chip = document.createElement("span");
  chip.className = "chip" + (item.score >= 80 ? " hot" : "");
  chip.innerHTML = (item.score >= 80 ? I.icon("star", 13) : "") + item.score + " / 100";
  var frag = document.createElement("a");
  frag.href = "https://fragment.com/username/" + encodeURIComponent(item.name);
  frag.target = "_blank"; frag.rel = "noopener"; frag.innerHTML = "Check on Fragment" + I.icon("arrowUpRight", 13);
  var tme = document.createElement("a");
  tme.href = "https://t.me/" + encodeURIComponent(item.name);
  tme.target = "_blank"; tme.rel = "noopener"; tme.innerHTML = I.icon("telegram", 14) + "Open t.me";
  var analyse = document.createElement("button");
  analyse.type = "button"; analyse.className = "ghost small"; analyse.innerHTML = I.icon("scanSearch", 15) + "Analyse";
  analyse.addEventListener("click", function () {
    $("anaInput").value = item.name;
    renderAnalysis(item.name);
    $("anaResult").scrollIntoView({ behavior: "smooth", block: "center" });
  });
  row.appendChild(nm); row.appendChild(chip); row.appendChild(frag); row.appendChild(tme); row.appendChild(analyse);
  return row;
}
function doGenerate() {
  var box = $("ideaList");
  box.innerHTML = "";
  var ideas = H.generateUsernames($("genKeyword").value, $("genStyle").value);
  if (!ideas.length) {
    box.innerHTML = '<div class="empty">' + I.icon("wand", 30) + "<span>No valid ideas from that keyword — try a word with at least 2 letters.</span></div>";
    return;
  }
  ideas.forEach(function (i) { box.appendChild(ideaRow(i)); });
}
$("btnGenerate").addEventListener("click", doGenerate);
$("genKeyword").addEventListener("keydown", function (e) { if (e.key === "Enter") doGenerate(); });

function renderAnalysis(name) {
  var box = $("anaResult");
  box.innerHTML = "";
  var r = H.scoreUsername(name);
  var head = document.createElement("div");
  head.innerHTML = '<div class="score" style="font-size:30px;font-weight:800;margin-top:12px">' + r.score +
    ' <small style="font-size:14px;color:var(--muted);font-weight:600">/ 100 — ' + esc(r.verdict) + "</small></div>" +
    '<p class="status" style="display:flex;align-items:center;gap:7px">' + (r.valid
      ? '<span class="up">' + I.icon("check", 16) + "</span>Fits Telegram's username format."
      : '<span class="down">' + I.icon("x", 16) + "</span>Doesn't fit Telegram's username format — see the format checker in Tools.") + "</p>";
  box.appendChild(head);
  var pts = document.createElement("div");
  pts.className = "pts";
  r.points.forEach(function (p) {
    var row = document.createElement("div");
    row.className = "rule";
    var lab = document.createElement("span"); lab.textContent = p.label;
    var d = document.createElement("span");
    d.className = "delta " + (p.delta > 0 ? "up" : p.delta < 0 ? "down" : "");
    d.textContent = (p.delta > 0 ? "+" : "") + p.delta;
    row.appendChild(lab); row.appendChild(d);
    pts.appendChild(row);
  });
  box.appendChild(pts);
  var links = document.createElement("div");
  links.className = "row";
  var frag = document.createElement("a");
  frag.href = "https://fragment.com/username/" + encodeURIComponent(name);
  frag.target = "_blank"; frag.rel = "noopener"; frag.innerHTML = "Check on Fragment" + I.icon("arrowUpRight", 14);
  frag.style.cssText = "color:var(--acc);font-weight:600;text-decoration:none;display:inline-flex;align-items:center;gap:5px;padding:9px 2px";
  links.appendChild(frag);
  box.appendChild(links);
}
$("btnAnalyse").addEventListener("click", function () {
  var v = $("anaInput").value.trim().replace(/^@/, "");
  if (v) renderAnalysis(v);
});
$("anaInput").addEventListener("keydown", function (e) { if (e.key === "Enter") $("btnAnalyse").click(); });

/* ================= TOOLS ================= */
/* --- address converter --- */
function renderAddress() {
  var v = $("addrInput").value;
  var out = $("addrOut");
  out.innerHTML = "";
  if (!v.trim()) { $("addrError").textContent = ""; return; }
  var forms = H.addressForms(v);
  if (!forms) {
    $("addrError").textContent = "That doesn't parse as a TON address — check for typos (the built-in checksum catches them).";
    return;
  }
  $("addrError").textContent = "";
  out.appendChild(outRow("Raw form", forms.raw));
  out.appendChild(outRow("Friendly — bounceable (EQ…)", forms.bounceable));
  out.appendChild(outRow("Friendly — non-bounceable (UQ…)", forms.nonBounceable));
  var note = document.createElement("p");
  note.className = "status";
  note.textContent = "Workchain " + forms.workchain + (forms.testnet ? " · testnet address" : " · mainnet") +
    ". Bounceable is the usual form for contracts and exchanges; non-bounceable is the usual form for personal wallets. Same account underneath — only the packaging differs.";
  out.appendChild(note);
}
$("addrInput").addEventListener("input", renderAddress);

/* --- nanoTON converter --- */
var nanoBusy = false;
function nanoFromTon() {
  if (nanoBusy) return; nanoBusy = true;
  var n = H.tonToNano($("nanoTon").value);
  $("nanoNano").value = n == null ? "" : n;
  nanoUsdLine(n == null ? null : parseFloat($("nanoTon").value));
  nanoBusy = false;
}
function nanoFromNano() {
  if (nanoBusy) return; nanoBusy = true;
  var t = H.nanoToTon($("nanoNano").value);
  $("nanoTon").value = t == null ? "" : t;
  nanoUsdLine(t == null ? null : parseFloat(t));
  nanoBusy = false;
}
function nanoUsdLine(tonAmount) {
  var el = $("nanoUsd");
  if (tonAmount == null || !isFinite(tonAmount)) { el.textContent = ""; return; }
  if (tonUsdRate == null) {
    el.textContent = "USD estimate appears once the dashboard price loads.";
    return;
  }
  el.textContent = "≈ " + H.formatUsd(tonAmount * tonUsdRate) + " at the dashboard rate (" + H.formatUsd(tonUsdRate) + " / TON, TonAPI).";
}
$("nanoTon").addEventListener("input", nanoFromTon);
$("nanoNano").addEventListener("input", nanoFromNano);

/* --- Telegram link builder --- */
function renderLinks() {
  var out = $("linkOut");
  out.innerHTML = "";
  var user = $("linkUser").value.trim().replace(/^@/, "");
  if (!user) return;
  var post = $("linkPost").value.trim();
  var base = "https://t.me/" + encodeURIComponent(user) + (post ? "/" + encodeURIComponent(post) : "");
  out.appendChild(outRow("t.me link", base));
  out.appendChild(outRow("In-app deep link (tg://)", "tg://resolve?domain=" + encodeURIComponent(user) + (post ? "&post=" + encodeURIComponent(post) : "")));
  var text = $("linkText").value;
  out.appendChild(outRow("Share link", "https://t.me/share/url?url=" + encodeURIComponent(base) + (text ? "&text=" + encodeURIComponent(text) : "")));
}
["linkUser", "linkPost", "linkText"].forEach(function (id) { $(id).addEventListener("input", renderLinks); });

/* --- MarkdownV2 escaper --- */
function renderMd() {
  var out = $("mdOut");
  out.innerHTML = "";
  var v = $("mdInput").value;
  if (!v) return;
  out.appendChild(outRow("Escaped for MarkdownV2", H.escapeMarkdownV2(v)));
}
$("mdInput").addEventListener("input", renderMd);

/* --- username format checker --- */
function renderFmt() {
  var out = $("fmtOut");
  out.innerHTML = "";
  var v = $("fmtInput").value.trim().replace(/^@/, "");
  if (!v) return;
  H.usernameChecks(v).forEach(function (c) {
    var row = document.createElement("div");
    row.className = "rule";
    var mark = document.createElement("span");
    mark.className = "mark " + (c.ok ? "up" : "down");
    mark.innerHTML = I.icon(c.ok ? "check" : "x", 14);
    var lab = document.createElement("span"); lab.textContent = c.rule;
    row.appendChild(mark); row.appendChild(lab);
    out.appendChild(row);
  });
}
$("fmtInput").addEventListener("input", renderFmt);

/* ================= LEARN ================= */
document.querySelectorAll(".guide .ghead").forEach(function (btn) {
  btn.addEventListener("click", function () {
    var body = btn.parentElement.querySelector(".gbody");
    var open = body.style.display !== "block";
    body.style.display = open ? "block" : "none";
    btn.parentElement.classList.toggle("open", open);
    btn.setAttribute("aria-expanded", open ? "true" : "false");
  });
});

/* ================= TELEGRAM MINI APP =================
   When TONScope is opened inside Telegram (via @TONScopeBot), Telegram
   injects window.Telegram.WebApp carrying signed initData. We use it only
   to match Telegram's theme, greet the user by first name, and drive the
   native BackButton. NOTE: initDataUnsafe.user is COSMETIC ONLY — without
   a backend verifying the initData signature, that identity is unverified,
   so nothing in this app ever acts on it (see "About the data"). When the
   page runs in a normal browser, Telegram is absent (or initData is empty)
   and nothing below runs — behaviour is exactly as before. */
(function initTelegram() {
  var wa = (window.Telegram && window.Telegram.WebApp) || null;
  if (!wa || !wa.initData) { window.__tonscope.tgActive = false; return; }
  window.__tonscope.tgActive = true;
  document.body.classList.add("telegram");
  document.body.dataset.tg = "1";
  try { wa.ready(); } catch (e) {}
  try { wa.expand(); } catch (e) {}

  function applyTheme() {
    var tp = wa.themeParams || {};
    var root = document.documentElement.style;
    if (tp.bg_color) root.setProperty("--bg", tp.bg_color);
    if (tp.secondary_bg_color) root.setProperty("--card", tp.secondary_bg_color);
    if (tp.text_color) root.setProperty("--text", tp.text_color);
    if (tp.hint_color) root.setProperty("--muted", tp.hint_color);
    if (tp.link_color) root.setProperty("--acc", tp.link_color);
    if (tp.button_color) root.setProperty("--acc2", tp.button_color);
    try { if (tp.bg_color && wa.setHeaderColor) wa.setHeaderColor(tp.bg_color); } catch (e) {}
    try { if (tp.bg_color && wa.setBackgroundColor) wa.setBackgroundColor(tp.bg_color); } catch (e) {}
  }
  applyTheme();
  if (wa.onEvent) wa.onEvent("themeChanged", applyTheme);

  // Greeting chip — display-only, unverified identity (see note above).
  var user = (wa.initDataUnsafe && wa.initDataUnsafe.user) || null;
  if (user && user.first_name) {
    var chip = $("tgGreeting");
    chip.innerHTML = I.icon("telegram", 16) + "<span>Hi, " + esc(user.first_name) +
      " — you're in the TONScope Mini App</span>";
    chip.style.display = "inline-flex";
  }

  // Telegram's BackButton walks back through the tabs the user visited.
  function syncBackButton() {
    if (!wa.BackButton) return;
    if (tabHistory.length) wa.BackButton.show(); else wa.BackButton.hide();
  }
  if (wa.BackButton) {
    wa.BackButton.onClick(function () {
      var prev = tabHistory.pop();
      if (prev) showTab(prev, true);
      syncBackButton();
    });
    onTabNav = syncBackButton;
    syncBackButton();
  }
})();
