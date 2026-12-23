// The visitor counter on 人間燈火 and PsyPick: one per page, it loads and tries to report (the report is blocked here, so
// a check is never counted as a visit), it sets no cookie, and the page says so in both languages. Also the copyright page.
const BASE = 'https://clinicmind.github.io';
const ZH = '本網站用 Cloudflare Web Analytics 統計匿名瀏覽次數，不使用 cookie，也不會記下你的答案或你寫的內容。';
const EN = 'We count visits anonymously with Cloudflare Web Analytics. It uses no cookies and never sees your answers or anything you write.';
const PSY = '本站使用 Cloudflare Web Analytics 統計匿名的瀏覽次數';
const PAGES = [['/lamplight/', ZH, EN], ['/lamplight/town.html', ZH, EN], ['/lamplight/research.html', ZH, EN], ['/psypick/privacy.html', PSY], ['/psypick/', null], ['/psypick/about.html', null]];
module.exports = async ({ browser, visit, overflow, shot }) => {
  const one = async ([p, zh, en]) => {
    try {
      const { ctx, page, log } = await visit(browser, { width: 'phone' });
      let script = 0;
      page.on('response', (r) => { if (r.url().includes('static.cloudflareinsights.com/beacon')) script = r.status(); });
      await page.goto(BASE + p, { waitUntil: 'load' });
      await page.waitForTimeout(1500);
      const text = () => page.evaluate(() => document.body.textContent);
      const n = await page.locator('script[data-cf-beacon]').count();
      const zhOk = !zh || (await text()).includes(zh);
      let enOk = true;
      if (en) { await page.locator('#langBtn').click(); await page.waitForTimeout(400); enOk = (await text()).includes(en); }
      const o = await overflow(page);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await shot(page, `counter${p.replace(/[/.]/g, '-')}`);
      await page.goto('about:blank').catch(() => {}); // leaving the page is when the counter reports
      await new Promise((r) => setTimeout(r, 300));
      const cookies = (await ctx.cookies()).filter((c) => /clinicmind|cloudflare/.test(c.domain)).length;
      const sent = log.blocked.filter((b) => /cloudflareinsights|clinicmind/.test(b)).length;
      await ctx.close();
      return { step: `計數 ${p}`, result: n === 1 && script === 200 && zhOk && enOk && !cookies && o <= 0 && !log.errors.length ? 'PASS' : 'FAIL', evidence: `計數 ${n} 個，載入 ${script}，嘗試回報 ${sent} 次（已擋），cookie ${cookies} 個，字句：中文${zh ? (zhOk ? '有' : '沒有') : '不適用'}、英文${en ? (enOk ? '有' : '沒有') : '不適用'}，多出 ${Math.max(0, o)}px，錯誤 ${log.errors.join('；').slice(0, 200) || 0}` };
    } catch (e) { return { step: `計數 ${p}`, result: 'UNKNOWN', evidence: e.message.split('\n')[0] }; }
  };
  const rows = await Promise.all(PAGES.map(one));
  const { ctx, page, log } = await visit(browser, { width: 'phone' });
  const r = await page.goto(`${BASE}/copyright.html`, { waitUntil: 'load' });
  const robots = await (await ctx.request.get(`${BASE}/robots.txt`)).text();
  rows.push({ step: '版權頁和 AI 爬蟲設定', result: r.status() === 200 && /GPTBot|Google-Extended|ClaudeBot|CCBot/.test(robots) && !log.errors.length ? 'PASS' : 'FAIL', evidence: `${r.status()}「${await page.title()}」，robots.txt 有 AI 爬蟲規則：${/GPTBot|Google-Extended|ClaudeBot|CCBot/.test(robots)}` });
  await ctx.close();
  return rows;
};
