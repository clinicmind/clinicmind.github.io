// Screenshots of a branch before it goes live. The workflow serves the branch named in request.json (previewRef) on port 8080.
const PAGES = ['/lamplight/', '/lamplight/town.html', '/lamplight/research.html', '/psypick/privacy.html', '/psypick/', '/psypick/about.html'];
module.exports = async ({ browser, visit, overflow, shot }) => {
  const rows = [];
  for (const width of ['desktop', 'phone']) for (const p of PAGES) {
    const { ctx, page, log } = await visit(browser, { width });
    const res = await page.goto(`http://127.0.0.1:8080${p}`, { waitUntil: 'load' });
    await page.waitForTimeout(1500);
    const text = await page.evaluate(() => document.body.innerText);
    const line = text.split('\n').find((l) => l.includes('Cloudflare Web Analytics')) ?? '';
    const beacon = await page.locator('script[data-cf-beacon]').count();
    const o = await overflow(page);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.screenshot({ path: `out/preview${p.replace(/[/.]/g, '-')}-${width}.png` });
    const cookies = [...new Set((await ctx.cookies()).map((c) => c.domain))];
    const ours = cookies.filter((d) => /127\.0\.0\.1|cloudflare/.test(d)); // PsyPick's adverts set Google's own cookie, with or without the counter
    await ctx.close();
    rows.push({ step: `預覽 ${p}（${width}）`, result: res.status() === 200 && beacon === 1 && !ours.length ? 'PASS' : 'FAIL', evidence: `計數 ${beacon} 個、計數的 cookie ${ours.length} 個${cookies.length ? `（廣告的：${cookies.join('、')}）` : ''}、多出 ${Math.max(0, o)}px、錯誤 ${log.errors.join('；').slice(0, 200) || 0}；${line}` });
  }
  return rows;
};
