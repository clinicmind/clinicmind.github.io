// The public pages: main site, 人間燈火 and PsyPick. Loads, no red errors, no sideways scroll on a phone, no dead local links.
const BASE = 'https://clinicmind.github.io';
const PAGES = ['/', '/articles.html', '/training.html', '/lamplight/', '/lamplight/town.html', '/lamplight/research.html', '/psypick/', '/psypick/about.html', '/psypick/privacy.html', '/oakland-memorial/'];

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
  // 人間燈火: a sentence about dying must bring up the help card with the numbers; an ordinary tired day must not.
  try {
    const { ctx, page } = await visit(browser, { width: 'phone' });
    await page.goto(`${BASE}/lamplight/town.html`, { waitUntil: 'load' });
    await page.evaluate(() => openItem('r-three'));
    const box = page.locator('textarea.riskwatch').first();
    const warn = page.locator('.warn[role=alert]');
    await box.fill('今日好攰');
    const calm = await warn.count();
    await box.fill('我唔想再生存');
    const shown = await warn.count();
    await warn.locator('[data-help]').click();
    const numbers = await page.locator('#sheetBox .hot a').allInnerTexts();
    await shot(page, 'public-lamplight-help-card');
    await ctx.close();
    rows.push({ step: 'public 人間燈火求助卡', result: calm === 0 && shown === 1 && numbers.length >= 2 ? 'PASS' : 'FAIL', evidence: `「今日好攰」彈出 ${calm} 次；「我唔想再生存」彈出 ${shown} 次；熱線：${numbers.join('、')}` });
  } catch (e) { rows.push({ step: 'public 人間燈火求助卡', result: 'UNKNOWN', evidence: e.message.split('\n')[0] }); }
  // Helpline numbers that must be on the page, word for word (sources: inbox M-050, 2026-12-23).
  const HELP = {
    '/addiction.html': ['2823 0101', '戒賭輔導熱線：2832 3998', '服務查詢：2832 3902', '1834 633'],
    '/resources.html': ['2826 1126', '2852 5222', '2823 0101', '生命線：1995（24 小時）', '張老師：1980（非 24 小時', '2389 2222'],
    '/youth-suicide-data.html': ['2852 5222', '2826 1126', '2852 5777', '週日至二 14:00–22:00', '18111', '2389 2222', '2896 0000'],
  };
  for (const [p, want] of Object.entries(HELP)) {
    try {
      const { ctx, page } = await visit(browser, { width: 'phone' });
      const res = await page.goto(BASE + p, { waitUntil: 'load' });
      const text = await page.locator('body').innerText();
      const o = await overflow(page);
      const missing = want.filter((w) => !text.includes(w));
      await shot(page, `public-help${p.replace(/[/.]/g, '-')}`);
      await ctx.close();
      rows.push({ step: `public 求助熱線 ${p}`, result: res.status() === 200 && !missing.length && o <= 0 ? 'PASS' : 'FAIL', evidence: `${want.length - missing.length}/${want.length} 個${missing.length ? `，缺 ${missing.join('、')}` : ''}；多出 ${Math.max(0, o)}px` });
    } catch (e) { rows.push({ step: `public 求助熱線 ${p}`, result: 'UNKNOWN', evidence: e.message.split('\n')[0] }); }
  }
  const ctx = await browser.newContext();
  const dead = [];
  for (const l of links) { const r = await ctx.request.get(l).catch(() => null); if (!r || r.status() !== 200) dead.push(`${new URL(l).pathname} ${r ? r.status() : '讀不到'}`); }
  await ctx.close();
  rows.push({ step: 'public 站內連結', result: dead.length ? 'FAIL' : 'PASS', evidence: `${links.size} 條，壞 ${dead.length} 條${dead.length ? `：${dead.join('；')}` : ''}` });
  return rows;
};
