// Live check of the public sites. Reads only: every request that is not GET or HEAD is blocked and reported.
// out/result.md is the table, out/result.json the same for a script, out/*.png the screenshots.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const req = JSON.parse(fs.readFileSync(path.join(__dirname, 'request.json'), 'utf8'));
const OUT = 'out';
fs.mkdirSync(OUT, { recursive: true });
const WIDTHS = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844 } };

/** One browser visit with its own storage. `seed` goes to localStorage first; `mutate` breaks the page on purpose. */
async function visit(browser, { width = 'desktop', seed = {}, mutate } = {}) {
  const ctx = await browser.newContext({ viewport: WIDTHS[width], isMobile: width === 'phone', hasTouch: width === 'phone', deviceScaleFactor: 1, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const log = { errors: [], blocked: [], scripts: new Set() };
  await ctx.addInitScript((s) => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); }, seed);
  await ctx.route('**/*', async (route) => {
    const r = route.request();
    if (!['GET', 'HEAD'].includes(r.method())) { log.blocked.push(`${r.method()} ${new URL(r.url()).host}`); return route.abort().catch(() => {}); }
    if (mutate && ['script', 'stylesheet', 'document'].includes(r.resourceType())) {
      try { const res = await route.fetch(); return await route.fulfill({ response: res, body: mutate(await res.text()) }); } catch { return; } // the visit ended first
    }
    return route.continue().catch(() => {});
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => log.errors.push(`pageerror: ${e.message}`));
  // A request this check blocked itself (the visitor counter's POST) also logs ERR_FAILED: not the site's error.
  page.on('console', (m) => { if (m.type() === 'error' && !(log.blocked.length && /net::ERR_FAILED/.test(m.text()))) log.errors.push(`console: ${m.text()}`); });
  page.on('request', (r) => { if (r.resourceType() === 'script') log.scripts.add(r.url().split('/').pop()); });
  return { ctx, page, log };
}
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });

(async () => {
  const started = Date.now();
  const browser = await chromium.launch({ channel: 'chrome' });
  const rows = [];
  for (const site of req.sites) {
    const checks = require(`./sites/${site}.cjs`);
    rows.push(...(await checks({ browser, visit, overflow, shot })));
  }
  await browser.close();
  const secs = Math.round((Date.now() - started) / 1000);
  const count = (r) => rows.filter((x) => x.result === r).length;
  const cell = (s) => String(s).replace(/\|/g, '/').replace(/\s*\n\s*/g, ' ⏎ ').slice(0, 900);
  const md = [`# Live check ${new Date().toISOString()}`, '', `${count('PASS')} pass, ${count('FAIL')} fail, ${count('UNKNOWN')} unknown, ${secs} s. Note: ${req.note}`, '', '| Step | Result | Evidence |', '|---|---|---|', ...rows.map((r) => `| ${cell(r.step)} | ${r.result} | ${cell(r.evidence)} |`), ''].join('\n');
  fs.writeFileSync(`${OUT}/result.md`, md);
  fs.writeFileSync(`${OUT}/result.json`, JSON.stringify({ at: new Date().toISOString(), secs, note: req.note, rows }, null, 1));
  console.log(md);
  if (rows.some((r) => r.result !== 'PASS')) process.exitCode = 1;
})().catch((e) => { console.error(e); process.exit(2); });
