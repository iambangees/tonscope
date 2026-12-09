/* TONScope — Telegram Mini App layer checks.
   Pass 1: the real telegram-web-app.js request is intercepted and answered
   with a stub WebApp (fake theme params + a user named Ada), and the page
   must switch into Mini App mode: theme variables applied, greeting chip
   shown, footer hidden, BackButton driving tab history.
   Pass 2: no stub — an ordinary browser visit must behave exactly as the
   site always has (no Telegram mode, footer visible, tabs working). */
const puppeteer = require('/home/hatch/workspace/demo-video/node_modules/puppeteer');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
function log(name, ok, extra) { results.push([name, ok]); console.log((ok ? 'PASS' : 'FAIL') + ' — ' + name + (extra ? ' :: ' + extra : '')); }

const STUB_JS = `
window.__tgStub = { readyCalled: false, expandCalled: false, headerColor: null, bgColor: null, events: {} };
window.Telegram = { WebApp: {
  initData: "query_id=AAE&user=%7B%22id%22%3A7%2C%22first_name%22%3A%22Ada%22%7D&auth_date=1&hash=abc",
  initDataUnsafe: { user: { id: 7, first_name: "Ada", username: "ada" } },
  themeParams: { bg_color: "#10222e", secondary_bg_color: "#1c2f3f", text_color: "#f5f9ff", hint_color: "#8aa0b4", link_color: "#5ac8fa", button_color: "#2481cc", button_text_color: "#ffffff" },
  colorScheme: "dark", version: "7.0", platform: "android",
  ready: function () { window.__tgStub.readyCalled = true; },
  expand: function () { window.__tgStub.expandCalled = true; },
  setHeaderColor: function (c) { window.__tgStub.headerColor = c; },
  setBackgroundColor: function (c) { window.__tgStub.bgColor = c; },
  onEvent: function (ev, cb) { window.__tgStub.events[ev] = cb; },
  BackButton: {
    isVisible: false,
    show: function () { this.isVisible = true; },
    hide: function () { this.isVisible = false; },
    onClick: function (cb) { window.__tgStub.backCb = cb; }
  }
} };`;

async function launch() {
  return puppeteer.launch({
    headless: 'new', protocolTimeout: 300000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--ignore-certificate-errors',
      '--proxy-server=http://127.0.0.1:18080',
      '--autoplay-policy=no-user-gesture-required'],
  });
}

(async () => {
  /* ================= PASS 1: stubbed Telegram ================= */
  let browser = await launch();
  let page = await browser.newPage();
  await page.setViewport({ width: 430, height: 932, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + String(e).slice(0, 200)));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)); });
  await page.setRequestInterception(true);
  page.on('request', req => {
    if (req.url() === 'https://telegram.org/js/telegram-web-app.js') {
      req.respond({ status: 200, contentType: 'application/javascript', body: STUB_JS });
    } else {
      req.continue();
    }
  });
  await page.goto('http://127.0.0.1:8909/site/', { waitUntil: 'networkidle2', timeout: 90000 });
  await sleep(1200);

  const s = await page.evaluate(() => ({
    tgActive: window.__tonscope && window.__tonscope.tgActive,
    bodyTg: document.body.dataset.tg,
    ready: window.__tgStub.readyCalled,
    expand: window.__tgStub.expandCalled,
    headerColor: window.__tgStub.headerColor,
    bg: getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(),
    card: getComputedStyle(document.documentElement).getPropertyValue('--card').trim(),
    acc2: getComputedStyle(document.documentElement).getPropertyValue('--acc2').trim(),
    greetDisplay: getComputedStyle(document.getElementById('tgGreeting')).display,
    greetText: document.getElementById('tgGreeting').textContent,
    footerDisplay: getComputedStyle(document.querySelector('footer')).display,
    backVisible: window.Telegram.WebApp.BackButton.isVisible
  }));
  log('pass1: Mini App mode activates with initData present', s.tgActive === true && s.bodyTg === '1', JSON.stringify(s.tgActive));
  log('pass1: ready() + expand() called', s.ready === true && s.expand === true);
  log('pass1: theme params applied as CSS variables', s.bg === '#10222e' && s.card === '#1c2f3f' && s.acc2 === '#2481cc', s.bg + ' / ' + s.card + ' / ' + s.acc2);
  log('pass1: header colour set from theme', s.headerColor === '#10222e', String(s.headerColor));
  log('pass1: greeting chip shows the first name', s.greetDisplay === 'block' && /Ada/.test(s.greetText), s.greetText);
  log('pass1: family footer hidden inside Telegram', s.footerDisplay === 'none', s.footerDisplay);
  log('pass1: BackButton starts hidden (no history)', s.backVisible === false);

  /* tab navigation + BackButton history: dashboard → tools → learn → back → back */
  await page.click('.tabbtn[data-tab="tools"]');
  await sleep(250);
  await page.click('.tabbtn[data-tab="learn"]');
  await sleep(250);
  let nav = await page.evaluate(() => ({
    learn: document.getElementById('tab-learn').style.display !== 'none',
    backVisible: window.Telegram.WebApp.BackButton.isVisible
  }));
  log('pass1: tabs still switch in Mini App mode', nav.learn === true);
  log('pass1: BackButton appears once there is history', nav.backVisible === true);
  await page.evaluate(() => window.__tgStub.backCb());
  await sleep(250);
  nav = await page.evaluate(() => ({
    tools: document.getElementById('tab-tools').style.display !== 'none',
    backVisible: window.Telegram.WebApp.BackButton.isVisible
  }));
  log('pass1: BackButton returns to the previous tab (tools)', nav.tools === true && nav.backVisible === true);
  await page.evaluate(() => window.__tgStub.backCb());
  await sleep(250);
  nav = await page.evaluate(() => ({
    dash: document.getElementById('tab-dashboard').style.display !== 'none',
    backVisible: window.Telegram.WebApp.BackButton.isVisible
  }));
  log('pass1: BackButton ends at dashboard and hides', nav.dash === true && nav.backVisible === false);
  log('pass1: no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();

  /* ================= PASS 2: ordinary browser ================= */
  browser = await launch();
  page = await browser.newPage();
  await page.setViewport({ width: 430, height: 932, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e).slice(0, 200)));
  await page.goto('http://127.0.0.1:8909/site/', { waitUntil: 'networkidle2', timeout: 90000 });
  await sleep(1200);
  const s2 = await page.evaluate(() => ({
    tgActive: window.__tonscope && window.__tonscope.tgActive,
    bodyTg: document.body.dataset.tg || '',
    bg: getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(),
    greetDisplay: getComputedStyle(document.getElementById('tgGreeting')).display,
    footerDisplay: getComputedStyle(document.querySelector('footer')).display
  }));
  log('pass2: no Telegram → Mini App mode stays off', s2.tgActive === false && s2.bodyTg === '', JSON.stringify(s2.tgActive));
  log('pass2: default theme untouched', s2.bg === '#0e1621', s2.bg);
  log('pass2: greeting chip hidden, footer visible', s2.greetDisplay === 'none' && s2.footerDisplay !== 'none', s2.greetDisplay + ' / ' + s2.footerDisplay);
  await page.click('.tabbtn[data-tab="tools"]');
  await sleep(250);
  const toolsVisible = await page.evaluate(() => document.getElementById('tab-tools').style.display !== 'none');
  log('pass2: tabs work as before', toolsVisible === true);
  log('pass2: no page errors', pageErrors.length === 0, pageErrors.join(' | '));
  await browser.close();

  const failed = results.filter(r => !r[1]).length;
  console.log('\n' + (results.length - failed) + '/' + results.length + ' telegram checks passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('TEST CRASHED:', e); process.exit(2); });
