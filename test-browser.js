/* TONScope — headless browser checks: page health, all five tabs, live
   dashboard price, live STON.fi tracker rows, the address converter used
   through the real UI (zero address, both directions), username tools,
   and a Learn guide opening. */
const puppeteer = require('/home/hatch/workspace/demo-video/node_modules/puppeteer');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
function log(name, ok, extra) { results.push([name, ok]); console.log((ok ? 'PASS' : 'FAIL') + ' — ' + name + (extra ? ' :: ' + extra : '')); }

const ZERO_RAW = '0:0000000000000000000000000000000000000000000000000000000000000000';
const ZERO_FRIENDLY = 'EQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAM9c';

(async () => {
  const browser = await puppeteer.launch({
    headless: 'new', protocolTimeout: 300000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--ignore-certificate-errors',
      '--proxy-server=http://127.0.0.1:18080',
      '--autoplay-policy=no-user-gesture-required'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 430, height: 932, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + String(e).slice(0, 200)));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)); });

  await page.goto('http://127.0.0.1:8909/site/', { waitUntil: 'networkidle2', timeout: 90000 });
  await sleep(1200);
  log('page loads, helpers present', await page.evaluate(() => !!(window.TonHelpers && window.__tonscope)));
  log('no page errors on load', errors.length === 0, errors.join(' | '));

  /* ---------- all five tabs switch ---------- */
  for (const t of ['tracker', 'usernames', 'tools', 'learn', 'dashboard']) {
    await page.click('.tabbtn[data-tab="' + t + '"]');
    await sleep(250);
    const vis = await page.evaluate(tab => {
      const el = document.getElementById('tab-' + tab);
      return el && el.style.display !== 'none';
    }, t);
    log('tab switches: ' + t, vis === true);
  }

  /* ---------- dashboard: real fetched TON price ---------- */
  let dashOk = false, dashTxt = '';
  try {
    await page.waitForFunction(() => document.body.dataset.dashLoaded === '1', { timeout: 90000 });
    dashTxt = await page.evaluate(() => document.getElementById('dashPrice').textContent);
    dashOk = /^\$[\d,]+(\.\d+)?$/.test(dashTxt.trim());
  } catch (e) {
    dashTxt = await page.evaluate(() => document.getElementById('dashPrice').textContent + ' / err: ' + document.getElementById('dashError').textContent);
  }
  log('dashboard shows a real fetched TON price', dashOk, dashTxt);
  const range = await page.evaluate(() => document.getElementById('dashRange').textContent);
  log('7-day chart rendered with range label', /7-day range/.test(range), range);

  /* ---------- tracker: STON.fi rows render ---------- */
  await page.click('.tabbtn[data-tab="tracker"]');
  let rows = 0, firstRow = '';
  try {
    await page.waitForFunction(() => document.querySelectorAll('#tokenRows .tokenrow').length >= 5, { timeout: 90000 });
    rows = await page.evaluate(() => document.querySelectorAll('#tokenRows .tokenrow').length);
    firstRow = await page.evaluate(() => document.querySelector('#tokenRows .tokenrow').textContent.replace(/\s+/g, ' ').slice(0, 90));
  } catch (e) {
    firstRow = await page.evaluate(() => document.getElementById('trackerError').textContent);
  }
  log('tracker renders token rows from STON.fi', rows >= 5, rows + ' rows; first: ' + firstRow);
  const dexRows = await page.evaluate(() => document.querySelectorAll('#dexRows .tokenrow').length);
  log('DexScreener watchlist rows render', dexRows >= 1, dexRows + ' rows');

  /* ---------- tools: address converter through the UI, both directions ---------- */
  await page.click('.tabbtn[data-tab="tools"]');
  await sleep(200);
  await page.type('#addrInput', ZERO_RAW);
  await sleep(300);
  let outs = await page.evaluate(() => Array.from(document.querySelectorAll('#addrOut .val')).map(e => e.textContent));
  log('converter: raw zero → friendly EQ form', outs.includes(ZERO_FRIENDLY), outs.join(' | '));
  await page.evaluate(() => { document.getElementById('addrInput').value = ''; });
  await page.type('#addrInput', ZERO_FRIENDLY);
  await sleep(300);
  outs = await page.evaluate(() => Array.from(document.querySelectorAll('#addrOut .val')).map(e => e.textContent));
  log('converter: friendly → raw zero', outs.includes(ZERO_RAW), outs.join(' | '));
  await page.evaluate(() => { document.getElementById('addrInput').value = 'garbage'; document.getElementById('addrInput').dispatchEvent(new Event('input')); });
  await sleep(200);
  const addrErr = await page.evaluate(() => document.getElementById('addrError').textContent);
  log('converter: garbage input shows a plain error', /doesn't parse/.test(addrErr), addrErr);

  /* nano converter */
  await page.evaluate(() => { const i = document.getElementById('nanoTon'); i.value = '2.5'; i.dispatchEvent(new Event('input')); });
  const nanoVal = await page.evaluate(() => document.getElementById('nanoNano').value);
  log('nano converter: 2.5 TON → 2500000000', nanoVal === '2500000000', nanoVal);

  /* MarkdownV2 escaper */
  await page.evaluate(() => { const i = document.getElementById('mdInput'); i.value = 'Price: 5.0 TON!'; i.dispatchEvent(new Event('input')); });
  const mdVal = await page.evaluate(() => (document.querySelector('#mdOut .val') || {}).textContent || '');
  log('escaper escapes . and !', mdVal === 'Price: 5\\.0 TON\\!', mdVal);

  /* ---------- usernames: generate + analyse ---------- */
  await page.click('.tabbtn[data-tab="usernames"]');
  await sleep(200);
  await page.type('#genKeyword', 'orbit');
  await page.click('#btnGenerate');
  await sleep(300);
  const ideas = await page.evaluate(() => Array.from(document.querySelectorAll('#ideaList .idea .nm')).map(e => e.textContent));
  const allValid = ideas.length >= 5 && ideas.every(n => /^@[A-Za-z][A-Za-z0-9_]{4,31}$/.test(n));
  log('generator produces format-valid ideas', allValid, ideas.slice(0, 4).join(' '));
  await page.type('#anaInput', 'orbitpay');
  await page.click('#btnAnalyse');
  await sleep(300);
  const ana = await page.evaluate(() => document.getElementById('anaResult').textContent.replace(/\s+/g, ' ').slice(0, 120));
  log('analyser renders a score', /\d+ \/ 100/.test(ana), ana);

  /* ---------- learn: a guide opens ---------- */
  await page.click('.tabbtn[data-tab="learn"]');
  await sleep(200);
  await page.evaluate(() => { document.querySelectorAll('.guide .ghead')[0].click(); });
  await sleep(300);
  const guideVisible = await page.evaluate(() => {
    const b = document.querySelectorAll('.guide .gbody')[0];
    return b.style.display === 'block' && b.textContent.length > 200;
  });
  log('learn guide opens with real content', guideVisible === true);

  /* ---------- icons: custom SVG everywhere, zero emoji UI ---------- */
  await page.click('.tabbtn[data-tab="dashboard"]');
  await sleep(300);
  const iconStats = await page.evaluate(() => ({
    svgs: document.querySelectorAll('svg.ic').length,
    tabIcons: document.querySelectorAll('.tabbtn svg.ic').length,
    brand: !!document.querySelector('.brand-tile svg.ic'),
    headingIcons: document.querySelectorAll('.hicon svg.ic').length,
  }));
  log('icons: 40+ custom SVGs rendered', iconStats.svgs >= 40, JSON.stringify(iconStats));
  log('icons: all 5 tabs iconed + brand tile + heading tiles',
    iconStats.tabIcons === 5 && iconStats.brand && iconStats.headingIcons >= 12, JSON.stringify(iconStats));
  const emojiScan = await page.evaluate(() => {
    const re = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF\u2713\u2717]/u;
    const texts = [document.body.innerText];
    document.querySelectorAll('[placeholder]').forEach(e => texts.push(e.placeholder));
    document.querySelectorAll('[aria-label]').forEach(e => texts.push(e.getAttribute('aria-label')));
    return texts.filter(t => re.test(t)).map(t => t.slice(0, 60));
  });
  log('icons: zero emoji in DOM text/placeholders/aria', emojiScan.length === 0, emojiScan.join(' | '));
  await page.setViewport({ width: 360, height: 740, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await sleep(400);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  log('no horizontal overflow at 360px', overflow <= 0, 'overflow=' + overflow);
  await page.screenshot({ path: __dirname + '/test-screenshot-mobile.png' });
  await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
  await sleep(400);
  await page.screenshot({ path: __dirname + '/test-screenshot-desktop.png' });

  log('no page errors across the whole run', errors.length === 0, errors.join(' | '));
  await page.screenshot({ path: __dirname + '/test-dashboard.png' });

  await browser.close();
  const failed = results.filter(r => !r[1]).length;
  console.log('\n' + (results.length - failed) + '/' + results.length + ' browser checks passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('TEST CRASHED:', e); process.exit(2); });
