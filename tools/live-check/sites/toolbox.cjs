// 臨床工具箱 (/toolbox/): known examples come out right, nothing leaves the page, it fits a phone, and the links from the other pages work.
const B = 'https://clinicmind.github.io';
const only = (log) => log.errors.join('；').slice(0, 200) || 0;
/** Opens a tool page and also records every request that is not the page itself, its icons or the font files. */
async function open(visit, browser, p, o = {}) {
  const v = await visit(browser, { width: 'phone', ...o }); v.out = [];
  v.page.on('request', (r) => { const u = new URL(r.url()); if (!['blob:', 'data:'].includes(u.protocol) && !(u.origin === B && /^\/(toolbox|assets)\//.test(u.pathname)) && !/^fonts\.(googleapis|gstatic)\.com$/.test(u.host)) v.out.push(u.host + u.pathname); });
  if (o.dark) await v.page.emulateMedia({ colorScheme: 'dark' });
  await v.page.goto(B + p, { waitUntil: 'load' }); await v.page.waitForTimeout(800); return v;
}
const text = (page, id) => page.locator(`#${id}`).textContent();
const tab = async (page, id) => { await page.click(`nav a[href="#${id}"]`); await page.locator(`#v-${id}`).waitFor({ state: 'visible' }); };
const examples = async ({ page }) => {
  const got = {};
  await page.selectOption('#kind', 't'); await page.fill('#score', '70'); got.T70 = await text(page, 's-convert');
  await tab(page, 'range'); await page.fill('#r-x', '88'); got.range = await text(page, 's-range');
  await tab(page, 'change'); got.phq = await text(page, 'c-verdict'); await page.click('#c-tool [data-v=own]'); got.own = await text(page, 'c-verdict');
  await tab(page, 'age'); await page.fill('#a-b', '2012-03-23'); await page.fill('#a-t', '2020-08-21'); got.age = await text(page, 'a-out');
  got.proof = (await text(page, 'proof')).match(/✓|✗/g).join('');
  const core = got.own.includes('3.16');
  const ok = got.T70.includes('百分等級為 98') && got.range.includes('79 至 97') && got.phq.startsWith('改善，超出測量誤差') && got.own.includes('3.16') && got.age.startsWith('8 歲 4 個月 28 日') && got.proof === '✓✓✓✓✓';
  return { ok, core, rest: got.phq.startsWith('改善') && got.age.startsWith('8 歲'), evidence: Object.values(got).map((s) => s.slice(0, 60)).join(' ／ ') };
};
module.exports = async ({ browser, visit, overflow, shot }) => {
  const rows = [], step = async (name, fn) => { try { const [ok, e] = await fn(); rows.push({ step: name, result: ok ? 'PASS' : 'FAIL', evidence: e }); } catch (e) { rows.push({ step: name, result: 'UNKNOWN', evidence: e.message.split('\n')[0] }); } };
  await step('分數尺：已發表例子', async () => { const v = await open(visit, browser, '/toolbox/score-ruler.html'); const r = await examples(v); await v.ctx.close(); return [r.ok && !v.out.length && !v.log.errors.length, `${r.evidence}；送出 ${v.out.join() || 0}；錯誤 ${only(v.log)}`]; });
  await step('自我測試：把可靠改變公式改壞', async () => { const v = await open(visit, browser, '/toolbox/score-ruler.html', { mutate: (s) => s.replaceAll('1 - r)', '1 - r * .5)') }); const r = await examples(v); await v.ctx.close(); return [!r.core && r.rest, `${r.core ? '沒有捉到' : '捉到'}；${r.evidence}`]; });
  await step('分數尺：四個分頁在手機和電腦不多出闊度，深色可讀', async () => {
    const o = [];
    for (const w of ['phone', 'desktop']) { const v = await open(visit, browser, '/toolbox/score-ruler.html', { width: w }); for (const t of ['convert', 'range', 'change', 'age']) { await v.page.click(`nav a[href="#${t}"]`); await v.page.waitForTimeout(150); o.push(await overflow(v.page)); await shot(v.page, `toolbox-${t}-${w}`); } await v.ctx.close(); }
    const d = await open(visit, browser, '/toolbox/score-ruler.html', { dark: true }); await shot(d.page, 'toolbox-convert-dark'); await d.ctx.close();
    return [o.every((x) => x <= 0), `多出 ${o.join()}px`];
  });
  await step('分數尺：拖動指標', async () => { const v = await open(visit, browser, '/toolbox/score-ruler.html', { width: 'desktop' }); const b = await v.page.locator('#ruler').boundingBox(); await v.page.mouse.move(b.x + b.width * .4, b.y + 12); await v.page.mouse.down(); await v.page.mouse.move(b.x + b.width * .8, b.y + 12, { steps: 5 }); await v.page.mouse.up(); const x = +(await v.page.inputValue('#score')); await v.ctx.close(); return [x > 115 && x < 145, `85 拖到 ${x}`]; });
  for (const w of ['phone', 'desktop']) await step(`家庭圖：加人、復原、下載（${w}）`, async () => {
    const v = await open(visit, browser, '/toolbox/genogram.html', { width: w }), n = () => v.page.locator('#fig [data-id]').count(), a = await n();
    await v.page.locator('#fig [data-id]').nth(2).click(); await v.page.click('#panel [data-do=younger]'); await v.page.fill('#f-label', '姨'); const b = await n(); await shot(v.page, `toolbox-genogram-${w}`);
    const badge = await v.page.locator('#fig text[fill="#FFFFFF"]').first().evaluate((e) => getComputedStyle(e).fill);
    const [d] = await Promise.all([v.page.waitForEvent('download', { timeout: 8000 }), v.page.click('#png')]); const size = require('node:fs').statSync(await d.path()).size; await d.saveAs(`out/toolbox-genogram-${w}-file.png`);
    const words = await text(v.page, 'words'); await v.page.click('#undo'); await v.page.click('#undo'); const c = await n(), o = await overflow(v.page); await v.ctx.close();
    return [b === a + 1 && c === a && size > 5000 && words.includes('姨') && badge === 'rgb(255, 255, 255)' && o <= 0 && !v.out.length && !v.log.errors.length, `${a} → ${b} → ${c} 人；圖檔 ${d.suggestedFilename()} ${size} 位元組；標記字色 ${badge}；多出 ${o}px；送出 ${v.out.join() || 0}；錯誤 ${only(v.log)}`];
  });
  await step('家庭圖：不上傳的限制有效（故意嘗試送出）', async () => { const v = await open(visit, browser, '/toolbox/genogram.html'); const r = await v.page.evaluate(() => fetch('https://clinicmind.github.io/robots.txt').then(() => '送出了', () => '擋住')); await v.ctx.close(); return [r === '擋住', r]; });
  await step('入口連結', async () => {
    const seen = []; for (const [p, sel] of [['/professionals.html', '.p-list a[href="toolbox/score-ruler.html"]'], ['/', '.footer-links a[href="toolbox/"]'], ['/resources.html', '#pro a[href="toolbox/score-ruler.html"]'], ['/articles.html', '.q-list a[href="toolbox/"]'], ['/psypick/', 'footer a[href="../toolbox/"]'], ['/psypick/about.html', 'a[href="../toolbox/"]']]) {
      const v = await visit(browser, { width: 'phone' }); await v.page.goto(B + p, { waitUntil: 'domcontentloaded' }); await v.page.waitForTimeout(1500); const l = v.page.locator(sel); const n = await l.count(), vis = n && await l.first().isVisible(); if (vis) await l.first().click({ noWaitAfter: false }); await v.page.waitForLoadState('load'); seen.push([p, vis && /\/toolbox\//.test(v.page.url())]); await v.ctx.close(); }
    return [seen.every((s) => s[1]), seen.map((s) => `${s[0]} ${s[1] ? '到' : '不到'}`).join('；')];
  });
  await step('工具箱目錄（手機）', async () => { const v = await visit(browser, { width: 'phone' }); await v.page.goto(B + '/toolbox/', { waitUntil: 'load' }); const o = await overflow(v.page); await shot(v.page, 'toolbox-index-phone'); await v.ctx.close(); return [o <= 0 && !v.log.errors.length, `多出 ${o}px；錯誤 ${only(v.log)}`]; });
  return rows;
};
