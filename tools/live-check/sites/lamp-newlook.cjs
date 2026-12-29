// 小鎮和研究區新版（2026-12-29 上線）：第一屏、按鈕、圖鑑、求助、危機字眼、鍵盤、減少動態。
const fs = require('node:fs'), path = require('node:path');
const req = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'request.json'), 'utf8'));
const B = `${req.previewRef ? 'http://127.0.0.1:8080' : 'https://clinicmind.github.io'}/lamplight`;
const lit = (n) => JSON.stringify({ lang: 'zh', lit: ['p-train', 'q-meet', 'p-liking', 'p-thanks', 'n-ching', 'r-sigh', 'q-chat', 'p-facebook', 'q-think', 'c-check'].slice(0, n), seen: {}, snd: false });
module.exports = async ({ browser, shot: snap }) => {
  const rows = [];
  const open = async (url, { w = 390, h = 664, reduced = true, seed = {} } = {}) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w < 700 ? 2 : 1, isMobile: w < 700, hasTouch: w < 700, reducedMotion: reduced ? 'reduce' : 'no-preference' });
    await ctx.addInitScript((s) => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); }, seed);
    const page = await ctx.newPage(); page.setDefaultTimeout(6000); const errs = [];
    page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/404|ERR_/.test(m.text()) && !(req.previewRef && /cloudflareinsights[.]com/.test(m.text()))) /* 預覽位址不是正式網域，計數服務會拒絕；正式網站照查 */ errs.push(m.text()); });
    await page.goto(url, { waitUntil: 'load', timeout: 25000 }); await page.evaluate(() => Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 4000))])); await page.waitForTimeout(250); return { ctx, page, errs };
  };
  const step = async (name, fn) => { try { const [ok, e] = await fn(); rows.push({ step: `新版 ${name}`, result: ok ? 'PASS' : 'FAIL', evidence: e }); } catch (x) { rows.push({ step: `新版 ${name}`, result: 'UNKNOWN', evidence: x.message.split('\n')[0] }); } };
  const shot = (p, n, full) => snap(p, `newlook-${n}`);
  const box = (p, s) => p.locator(s).first().boundingBox();
  const jobs = [
    ...['zh', 'en'].flatMap((l) => ['town', 'research'].map((f) => () => step(`求助號碼、標題求助鍵的 Tab 和 Esc、危機字眼 ${f} ${l}`, async () => {
      const { ctx, page, errs } = await open(`${B}/${f}.html?lang=${l}`);
      const sel = f === 'research' ? '#helpTitle' : '#helpBtn'; await page.focus(sel); await page.keyboard.press('Enter');
      const nums = await page.evaluate(() => [...new Set((document.getElementById('sheet').innerText.match(/[(]?[0-9]{3,4}[)]?[ -]?[0-9]{2,4}[ -]?[0-9]{0,4}/g) || []).map((x) => x.replace(/[^0-9]/g, '')))].sort()); let behind = 0;
      for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); if (await page.evaluate(() => { const a = document.activeElement; return a !== document.body && !a.closest('#sheet'); })) behind++; }
      await page.keyboard.press('Escape'); const end = await page.evaluate(() => [document.activeElement.id, document.querySelectorAll('body > [inert]').length, /\b(open|show)\b/.test(document.getElementById('sheet').className)]);
      let risk = '不適用'; if (f === 'town') { await page.evaluate(() => openItem('r-three')); const t = page.locator('textarea.riskwatch').first(); await t.fill(l === 'zh' ? '今日好攰' : 'I am so tired today'); const c = await page.locator('.warn[role=alert]').count(); await t.fill(l === 'zh' ? '我唔想再生存' : 'I want to die'); risk = `${c}→${await page.locator('.warn[role=alert]').count()}`; }
      await ctx.close(); return [nums.length >= 4 && !behind && `#${end[0]}` === sel && !end[1] && !end[2] && (f !== 'town' || risk === '0→1') && !errs.length, `號碼 ${nums.join('、')}；走到後面 ${behind}；Esc 後焦點 ${end[0]}、停用 ${end[1]}；紅框 ${risk}；錯誤 ${errs.join('；') || 0}`];
    }))),
    ...[['zh', 390, 664], ['zh', 360, 640], ['en', 390, 664], ['en', 360, 640]].map(([l, w, h]) => () => step(`小鎮第一屏 ${l} ${w}×${h}`, async () => {
      const { ctx, page, errs } = await open(`${B}/town.html?lang=${l}`, { w, h });
      const b = await box(page, '.bar'), help = await box(page, '#helpBtn'), go = await box(page, '.tonight .btn'), h1 = await box(page, '.hero h1'), over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      const kids = await page.evaluate(() => [...document.querySelectorAll('.bar .wrap > *, .bar .tools > *')].map((e) => Math.round(e.getBoundingClientRect().height)));
      const ov = await page.evaluate(() => { const r = [...document.querySelectorAll('#backLink,#home,#langBtn,#helpBtn')].map((e) => e.getBoundingClientRect()); const h = document.querySelector('#home'); return r.some((a, i) => i && a.left < r[i - 1].right - 1) || h.scrollWidth > h.clientWidth + 1; });
      await shot(page, `town-${l}-${w}`); await ctx.close();
      return [b.height <= 60 && !ov && help.x + help.width <= w && h1.y < go.y && go.y + go.height <= h && over <= 0 && !errs.length, `頂部高 ${b.height}、互相遮住 ${ov}、求助右邊 ${Math.round(help.x + help.width)}；標題 y ${Math.round(h1.y)}、按鈕底 ${Math.round(go.y + go.height)}；橫向多出 ${over}；錯誤 ${errs.join('；') || 0}`];
    })),
    ...[['zh', 390, 664], ['zh', 360, 640], ['en', 390, 664], ['en', 360, 640]].map(([l, w, h]) => () => step(`研究區第一屏 ${l} ${w}×${h}`, async () => {
      const { ctx, page, errs } = await open(`${B}/research.html?lang=${l}`, { w, h });
      const b = await box(page, '.bar'), help = await box(page, '#helpBtn'), go = await box(page, '#start'), self = await box(page, '.self'), cut = await page.evaluate(() => { const h = document.querySelector('#home'); return h.scrollWidth > h.clientWidth + 1; }), over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      await shot(page, `research-${l}-${w}`); await ctx.close();
      return [!cut && b.height <= 60 && help.x + help.width <= w && self.y < go.y && self.y + self.height <= h && over <= 0 && !errs.length, `頂部高 ${b.height}；提示 y ${Math.round(self.y)}–${Math.round(self.y + self.height)}、開始 y ${Math.round(go.y)}–${Math.round(go.y + go.height)}；多出 ${over}；錯誤 ${errs.join('；') || 0}`];
    })),
    ...['town', 'research'].flatMap((f) => [[390, 844], [768, 1024], [1440, 900]].map(([w, h]) => () => step(`${f} ${w} 按鈕高度和橫向捲動`, async () => {
      const { ctx, page, errs } = await open(`${B}/${f}.html?lang=zh`, { w, h, seed: { 'lamplight.town.v1': lit(10) } });
      const low = await page.evaluate(() => [...document.querySelectorAll('button,summary')].filter((e) => e.offsetParent && !e.closest('svg') && e.getBoundingClientRect().height < 43.5).map((e) => e.textContent.trim().slice(0, 14)));
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); await shot(page, `${f}-lit-${w}`); await ctx.close();
      return [!low.length && over <= 0 && !errs.length, `矮按鈕 ${low.join('、') || 0}；多出 ${over}；錯誤 ${errs.join('；') || 0}`];
    }))),
    () => step('小鎮：點窗、圖鑑、夜聲、求助、練習、任務、危機字眼', async () => {
      const { ctx, page, errs } = await open(`${B}/town.html?lang=zh`, { seed: { 'lamplight.town.v1': lit(10) }, reduced: false });
      const wins = await page.locator('.win').count(), on = await page.locator('.win.on').count(), hit = await box(page, '.hit');
      await page.locator('.hit').last().scrollIntoViewIfNeeded(); await page.locator('.hit').last().tap(); const s1 = await page.locator('#sheet.open').count(); await shot(page, 'town-window'); await page.keyboard.press('Escape');
      await page.locator('#lamps').tap(); await page.waitForTimeout(200); const bk = await page.locator('.bk').count(); await shot(page, 'town-book');
      await page.locator('#sndBtn').tap(); const snd = await page.locator('#sndBtn').innerText(); await page.locator('#sndBtn').tap();
      await page.locator('#home').tap(); await page.locator('#helpBtn').tap(); const hot = await page.locator('.hot').count(); await shot(page, 'town-help'); await page.keyboard.press('Escape');
      await page.locator('[data-go=pracList]').tap(); await shot(page, 'town-prac', true); await page.locator('#home').tap(); await page.locator('[data-go=questList]').tap(); await shot(page, 'town-quest', true);
      await page.locator('[data-a=q-thanks]').tap(); const t = page.locator('.riskwatch').first(); let risk = '沒有輸入格'; if (await t.count()) { await t.fill('我想死'); risk = await page.locator('.warn').count(); await t.fill('今天好開心'); risk += `→${await page.locator('.warn').count()}`; await shot(page, 'town-risk'); }
      await ctx.close(); return [wins === 55 && on === 10 && s1 === 1 && bk === 55 && hot === 6 && /開/.test(snd) && risk === '1→0' && !errs.length, `窗 ${wins}、亮 ${on}、點窗 ${s1}（可按範圍 ${Math.round(hit.width)}×${Math.round(hit.height)}）；圖鑑 ${bk}；${snd}；熱線 ${hot}；紅框 ${risk}；錯誤 ${errs.join('；') || 0}`];
    }),
    () => step('小鎮：只用鍵盤到求助和開始', async () => {
      const { ctx, page } = await open(`${B}/town.html?lang=zh`); const seq = [];
      for (let i = 0; i < 7; i++) { await page.keyboard.press('Tab'); seq.push(await page.evaluate(() => { const e = document.activeElement; return (e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 10) + (getComputedStyle(e).outlineStyle === 'none' ? '（沒有焦點框）' : ''); })); }
      await ctx.close(); return [seq.some((x) => x.includes('需要支援')) && seq.some((x) => x.startsWith('開始')) && !seq.join().includes('沒有焦點框'), seq.join(' → ')];
    }),
    () => step('研究區：求助、小鎮連結、圖書館、設計實驗室、先試一關、離開首頁後頂部', async () => {
      const { ctx, page, errs } = await open(`${B}/research.html?lang=zh`);
      await page.locator('#helpTitle').tap(); const nums = await page.locator('.lines .num').count(); await shot(page, 'research-help'); await page.locator('#closeSheet').tap();
      const href = await page.locator('.self a').getAttribute('href'); await page.locator('#libTitle').tap(); await page.waitForTimeout(200); const refs = await page.locator('.refs li').count(); await page.locator('#closeSheet').tap();
      await page.locator('#toLab').tap(); await page.waitForTimeout(200); const lab = await page.locator('.lrow').count(); await page.locator('#home').tap();
      await page.locator('.howto summary').tap(); const how = await page.locator('.how').isVisible(); await shot(page, 'research-how', true);
      await page.locator('#taste').tap(); await page.waitForTimeout(300); const tools = await page.locator('#libBtn').isVisible(); await shot(page, 'research-round'); await ctx.close();
      return [nums === 5 && href.startsWith('town.html') && refs > 90 && lab > 0 && how && tools && !errs.length, `熱線 ${nums}；連結 ${href}；研究 ${refs}；實驗室 ${lab} 項；怎樣玩 ${how}；關卡內仍有圖書館 ${tools}；錯誤 ${errs.join('；') || 0}`];
    }),
    () => step('減少動態：沒有動畫', async () => { const { ctx, page } = await open(`${B}/town.html?lang=zh`, { seed: { 'lamplight.town.v1': lit(3) } }); const n = await page.evaluate(() => [...document.querySelectorAll('*')].filter((e) => getComputedStyle(e).animationName !== 'none').length); await ctx.close(); return [n === 0, `動畫 ${n}`]; }),
  ];
  await Promise.all(Array.from({ length: 5 }, async () => { while (jobs.length) await jobs.shift()(); }));
  return rows;
};
