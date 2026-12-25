// 真瀏覽器查求助視窗：放到主站 repo 分支 claude/live-check 的 tools/live-check/sites/lamp-sheet.cjs，
// request.json 的 sites 填 ["lamp-sheet"]，previewRef 填要查的分支（上線後不填）。
const fs = require('node:fs'), path = require('node:path');
const req = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'request.json'), 'utf8'));
const U = `${req.previewRef ? 'http://127.0.0.1:8080' : 'https://clinicmind.github.io'}/lamplight/`;
module.exports = async ({ browser }) => {
  const rows = [];
  for (const f of ['town', 'research']) for (const lang of ['zh', 'en']) {
    const step = `求助視窗 ${f} ${lang}`;
    try {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
      await p.goto(`${U}${f}.html?lang=${lang}`, { waitUntil: 'load' });
      await p.focus('#helpBtn'); await p.keyboard.press('Enter');
      let behind = 0, inside = 0;
      for (let i = 0; i < 15; i++) {
        await p.keyboard.press(i < 10 ? 'Tab' : 'Shift+Tab');
        const w = await p.evaluate(() => { const a = document.activeElement; return a.closest('#sheet') ? 'in' : a === document.body ? 'body' : 'behind'; });
        if (w === 'behind') behind++; if (w === 'in') inside++;
      }
      await p.keyboard.press('Escape');
      const r = await p.evaluate(() => ({ open: /\b(open|show)\b/.test(document.getElementById('sheet').className), focus: document.activeElement.id, inert: document.querySelectorAll('body > [inert]').length }));
      await ctx.close();
      rows.push({ step, result: !behind && inside && !r.open && r.focus === 'helpBtn' && !r.inert && !errs.length ? 'PASS' : 'FAIL', evidence: `走到後面 ${behind} 次，在視窗內 ${inside} 次；Esc 後開着 ${r.open}、焦點 ${r.focus}、仍停用 ${r.inert}；錯誤 ${errs.join('；') || 0}` });
    } catch (e) { rows.push({ step, result: 'UNKNOWN', evidence: e.message.split('\n')[0] }); }
  }
  return rows;
};
