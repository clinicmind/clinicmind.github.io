// The public pages: main site, 人間燈火 and PsyPick. Loads, no red errors, no sideways scroll on a phone, no dead local links.
const BASE = 'https://clinicmind.github.io';
const PAGES = ['/', '/articles.html', '/training.html', '/lamplight/', '/lamplight/town.html', '/lamplight/research.html', '/psypick/', '/psypick/about.html', '/psypick/privacy.html'];

module.exports = async ({ browser, visit, overflow, shot }) => {
  const rows = [];
  const links = new Set();
  for (const p of PAGES) {
    try {
      const { ctx, page, log } = await visit(browser, { width: 'phone' });
      const res = await page.goto(BASE + p, { waitUntil: 'load' });
      await page.waitForTimeout(1200);
      const o = await overflow(page);
      const title = await page.title();
      const wide = o > 0 ? await page.evaluate(() => { const w = document.documentElement.clientWidth; return [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > w + 0.5).slice(-3).map((e) => `${e.tagName}.${e.className}`.slice(0, 60)); }) : [];
      const errors = [...new Set(log.errors)];
      for (const h of await page.locator('a[href]').evaluateAll((as) => as.map((a) => a.href))) if (h.startsWith(BASE)) links.add(h.split('#')[0]);
      await shot(page, `public${p.replace(/[/.]/g, '-')}`);
      await ctx.close();
      rows.push({ step: `public ${p}（390px）`, result: res.status() === 200 && o <= 0 && !errors.length ? 'PASS' : 'FAIL', evidence: `${res.status()}「${title}」、多出 ${Math.max(0, o)}px${wide.length ? `（${wide.join('、')}）` : ''}、錯誤：${errors.join('；') || '0'}` });
    } catch (e) { rows.push({ step: `public ${p}`, result: 'UNKNOWN', evidence: e.message.split('\n')[0] }); }
  }
  const ctx = await browser.newContext();
  const dead = [];
  for (const l of links) { const r = await ctx.request.get(l).catch(() => null); if (!r || r.status() !== 200) dead.push(`${new URL(l).pathname} ${r ? r.status() : '讀不到'}`); }
  await ctx.close();
  rows.push({ step: 'public 站內連結', result: dead.length ? 'FAIL' : 'PASS', evidence: `${links.size} 條，壞 ${dead.length} 條${dead.length ? `：${dead.join('；')}` : ''}` });
  return rows;
};
