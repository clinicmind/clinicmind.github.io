// 暴露練習卡 and 督導提問卡 (/toolbox/). Uses the preview branch when request.json names one, otherwise the live site.
const req = require('../request.json'), LIVE = 'https://clinicmind.github.io', B = req.previewRef ? 'http://127.0.0.1:8080' : LIVE;
const errs = (log) => log.errors.join('；').slice(0, 200) || 0;
module.exports = async ({ browser, visit, overflow, shot }) => {
  const rows = [], step = async (name, fn) => { try { const [ok, e] = await fn(); rows.push({ step: name, result: ok ? 'PASS' : 'FAIL', evidence: e }); } catch (e) { rows.push({ step: name, result: 'UNKNOWN', evidence: e.message.split('\n')[0] }); } };
  const open = async (p, o = {}) => { const v = await visit(browser, { width: 'phone', ...o }); v.out = []; v.page.on('request', (r) => { const u = new URL(r.url()); if (!['blob:', 'data:'].includes(u.protocol) && !(u.origin === B && /^\/(toolbox|assets)\//.test(u.pathname)) && !/^fonts\.(googleapis|gstatic)\.com$/.test(u.host)) v.out.push(u.host + u.pathname); }); if (o.dark) await v.page.emulateMedia({ colorScheme: 'dark' }); await v.page.goto(B + p, { waitUntil: 'load' }); await v.page.waitForTimeout(900); return v; };
  const text = (page, id) => page.locator(`#${id}`).innerText();
  // Buttons whose words run past their edge, tap targets under 44px and text under 14px
  const fit = (page) => page.evaluate(() => { const s = (e) => e.offsetParent !== null; return [...document.querySelectorAll('button')].filter((b) => s(b) && (b.scrollWidth > b.clientWidth + 1 || b.offsetHeight < 44)).map((b) => b.textContent.slice(0, 12)).concat([...document.querySelectorAll('p,small,span,li,label,button')].filter((e) => s(e) && parseFloat(getComputedStyle(e).fontSize) < 14).map((e) => '小字:' + e.textContent.slice(0, 10))); });
  for (const w of ['phone', 'desktop']) await step(`暴露練習卡：填寫、讀法、紀錄、下載（${w}）`, async () => {
    const v = await open('/toolbox/exposure-card.html', { width: w }), p = v.page, first = await text(p, 'read'); await shot(p, `cards-exposure-${w}`);
    await p.click('#fresh'); const blank = await text(p, 'o-before'), gate = await p.locator('#safe input').count(); await p.click('#kind [data-v=image]'); const gate2 = await p.locator('#safe input').count();
    await p.fill('#what', '在小組會議說一個意見'); await p.fill('#fear', '我會很緊張'); const hint = await text(p, 'hints'); await p.fill('#fear', '同事會當場笑我'); await p.fill('#sign', '有人笑出聲'); const hint2 = await text(p, 'hints');
    await p.locator('#before').fill('70'); await p.click('#happen [data-v=no]'); await p.locator('#next').fill('90'); const up = await text(p, 'read'); await p.locator('#next').fill('30'); const down = await text(p, 'read');
    const small = await fit(p); const [d] = await Promise.all([p.waitForEvent('download', { timeout: 9000 }), p.click('#png')]); const size = require('node:fs').statSync(await d.path()).size; await d.saveAs(`out/cards-exposure-${w}-file.png`);
    await p.click('#vary button >> nth=0'); const log = await text(p, 'trials'); await shot(p, `cards-exposure-log-${w}`); const o = await overflow(p); await v.ctx.close();
    const ok = first.includes('80%') && blank === '未填' && gate2 === gate + 1 && hint.includes('感覺') && !hint2.trim() && up.includes('升了') && down.includes('70% 變為 30%') && size > 20000 && d.suggestedFilename() === '練習卡.png' && log.includes('第 1 次') && o <= 0 && !small.length && !v.out.length && !v.log.errors.length;
    return [ok, `未填 ${blank}；清單 ${gate} → ${gate2}；圖檔 ${d.suggestedFilename()} ${size} 位元組；多出 ${o}px；不合尺寸 ${small.join('、') || 0}；送出 ${v.out.join() || 0}；錯誤 ${errs(v.log)}`];
  });
  for (const w of ['phone', 'desktop']) await step(`督導提問卡：自己準備（${w}）`, async () => {
    const v = await open('/toolbox/supervision-cards.html', { width: w }), p = v.page; await p.click('#keep'); await p.fill('#n0', '我說得太快'); await p.fill('#ask', '下一步怎樣做？'); await p.fill('#hard', '我有點怕他'); await p.click('#want [data-v=teach]');
    const out = await text(p, 'out'), small = await fit(p), o = await overflow(p); await shot(p, `cards-sup-${w}`); await p.click('#clear'); const still = (await text(p, 'out')) === out; await p.waitForTimeout(700); await p.click('#clear'); const gone = !(await text(p, 'out')).includes('太快'); await v.ctx.close();
    return [out.startsWith('今天我最想問的是：下一步怎樣做？\n') && out.includes('：我說得太快。') && out.indexOf('較難開口') < out.indexOf('1. ') && still && gone && o <= 0 && !small.length && !v.out.length && !v.log.errors.length, `${out.replace(/\n+/g, ' / ').slice(0, 160)}；多出 ${o}px；不合尺寸 ${small.join('、') || 0}；送出 ${v.out.join() || 0}；錯誤 ${errs(v.log)}`];
  });
  await step('督導提問卡：小組抽 150 次，沒有私人題', async () => {
    const v = await open('/toolbox/supervision-cards.html#group'), p = v.page; await shot(p, 'cards-sup-group-phone');
    const r = await p.evaluate(() => { const seen = new Set(); for (let i = 0; i < 150; i++) { document.getElementById('draw').click(); seen.add(document.getElementById('from').textContent + '：' + document.getElementById('q').textContent); } return [...seen]; });
    const bad = r.filter((s) => /^督導本身|破例|想起誰|很厲害|不要問|寫進紀錄|網上工具|治療以外/.test(s) || /破例|想起誰|很厲害|不要問|網上工具|治療以外/.test(s)), o = await overflow(p), sup = await p.locator('#deck [data-v=sup]').isVisible(); await v.ctx.close(); return [r.length === 31 && !bad.length && !sup && o <= 0, `抽到 ${r.length} 條；私人題 ${bad.length}；多出 ${o}px`];
  });
  await step('深色畫面、不上傳的限制', async () => { const o = []; for (const s of ['exposure-card', 'supervision-cards']) { const v = await open(`/toolbox/${s}.html`, { dark: true }); await shot(v.page, `cards-${s}-dark`); o.push(await v.page.evaluate(() => fetch('/robots.txt').then(() => '送出了', () => '擋住'))); await v.ctx.close(); } return [o.every((x) => x === '擋住'), o.join()]; });
  await step('工具箱目錄和自助資源頁的連結', async () => { const o = []; for (const [p, s] of [['/toolbox/', 'a[href="exposure-card.html"]'], ['/toolbox/', 'a[href="supervision-cards.html#group"]'], ['/resources.html', '#pro a[href="toolbox/exposure-card.html"]'], ['/resources.html', '#pro a[href="toolbox/supervision-cards.html"]']]) { const v = await visit(browser, { width: 'phone' }); await v.page.goto(B + p, { waitUntil: 'load' }); if (p === '/toolbox/') await shot(v.page, 'cards-index-phone'); const w = await overflow(v.page); await v.page.locator(s).first().click(); await v.page.waitForLoadState('load'); o.push([v.page.url().replace(B, ''), w, await v.page.locator('h1').innerText()]); await v.ctx.close(); } return [o.every((x) => /(card|cards)\.html/.test(x[0]) && x[1] <= 0 && /卡$/.test(x[2])), o.map((x) => x.join(' ')).join('；')]; });
  return rows;
};
