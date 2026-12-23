// Screenshots of a stand-alone page in tools/live-check/pages: phone and desktop, light and dark, plus a tap on the demo button.
const path = require('node:path');
module.exports = async ({ browser, visit, overflow }) => {
  const rows = [];
  for (const width of ['phone', 'desktop']) for (const scheme of ['light', 'dark']) {
    const { ctx, page, log } = await visit(browser, { width });
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'no-preference' });
    await page.goto('file://' + path.join(__dirname, '../pages/motion-demo.html')); await page.waitForTimeout(1500);
    const o = Math.max(0, await overflow(page)); await page.screenshot({ path: `out/page-${width}-${scheme}.png`, fullPage: true });
    await page.locator('.sim').first().click(); await page.waitForTimeout(600); const t = await page.locator('.m .c').evaluate((e) => getComputedStyle(e).transform);
    if (scheme === 'light') await page.screenshot({ path: `out/page-${width}-tap.png` });
    await ctx.close(); rows.push({ step: `示範頁（${width}，${scheme}）`, result: !o && !log.errors.length && t.endsWith('-2)') ? 'PASS' : 'FAIL', evidence: `多出 ${o}px；卡片 ${t}；錯誤 ${log.errors.join('；').slice(0, 200) || 0}` });
  }
  return rows;
};
