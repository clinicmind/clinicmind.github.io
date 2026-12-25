// PsyPick: nothing that is over may still be listed as upcoming, and no list page may fail to load.
// Checks the branch in previewRef when one is given, otherwise the live site. Broken on purpose: the clock set to 2027-12-01 must empty the lists' old entries too.
const fs = require('node:fs');
const path = require('node:path');
const ref = JSON.parse(fs.readFileSync(path.join(__dirname, '../request.json'), 'utf8')).previewRef;
const BASE = ref ? 'http://127.0.0.1:8080/psypick/' : 'https://clinicmind.github.io/psypick/';
const PAGES = [['#/conferences', '會議'], ['#/family/events', '親子活動'], ['#/bounty', '賞金獵人'], ['#/family', '親子首頁'], ['#/training', '培訓'], ['#/', '首頁'], ['#/all', '全部清單']];
module.exports = async ({ browser, visit, overflow }) => {
  const rows = [];
  const look = async (hash, width, day) => {
    const { ctx, page, log } = await visit(browser, { width });
    if (day) await page.clock.setFixedTime(new Date(`${day}T09:00:00`));
    await page.goto(BASE + hash, { waitUntil: 'load' });
    await page.waitForTimeout(2500);
    const r = await page.evaluate(() => {
      const n = new Date(); const today = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
      const text = document.getElementById('app').innerText;
      const dated = [...document.querySelectorAll('#app .fam-act time, #app .conf-card time, #app .fam-bounty time')].map((e) => e.textContent);
      const last = (s) => (s.match(/\d{4}-\d{2}-\d{2}/g) || []).pop();
      return { today, failed: /資料載入失敗|Failed to load/i.test(text), len: text.length, cards: dated.length, old: dated.filter((s) => last(s) && last(s) < today), folds: [...document.querySelectorAll('#app .archive-fold summary')].map((e) => e.textContent).join() };
    });
    r.over = Math.max(0, await overflow(page));
    if (!day) await page.screenshot({ path: `out/psypick${hash.replace(/[#/]+/g, '-')}-${width}.png` });
    r.errors = [...new Set(log.errors)].join('；').slice(0, 200);
    await ctx.close();
    return r;
  };
  for (const width of ['desktop', 'phone']) for (const [hash, name] of PAGES) {
    try {
      const r = await look(hash, width);
      rows.push({ step: `PsyPick ${name}（${width}${ref ? '，預覽' : ''}）`, result: !r.failed && !r.old.length && r.len > 80 && !r.over ? 'PASS' : 'FAIL', evidence: `${r.today}；${r.failed ? '**資料載入失敗**' : '載入正常'}；有日期的卡 ${r.cards} 張，過期仍列出 ${r.old.length}${r.old.length ? `（${r.old.slice(0, 3).join('、')}）` : ''}；${r.folds}；多出 ${r.over}px；錯誤 ${r.errors || 0}` });
    } catch (e) { rows.push({ step: `PsyPick ${name}（${width}）`, result: 'UNKNOWN', evidence: e.message }); }
  }
  for (const [hash, name] of PAGES.slice(0, 3)) {
    const r = await look(hash, 'desktop', '2027-12-01');
    rows.push({ step: `PsyPick ${name}：時鐘撥到 2027-12-01`, result: !r.failed && !r.old.length ? 'PASS' : 'FAIL', evidence: `有日期的卡 ${r.cards} 張，過期仍列出 ${r.old.length}` });
  }
  return rows;
};
